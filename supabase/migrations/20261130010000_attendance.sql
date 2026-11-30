-- B-Splash tahap 2: absensi.
--
-- Isi: absen lewat QR, absen manual, pembatalan absen, QR baru untuk murid,
-- rekap kehadiran, dan penutupan sesi yang sudah lewat tiap malam.
--
-- Siapa boleh apa:
--   * Coach dan admin boleh mengabsen di sesi mana pun pada hari sesi itu,
--     supaya coach pengganti tidak terhalang.
--   * Hanya admin yang boleh mengoreksi absensi sesi yang sudah lewat.
--   * Tidak ada yang boleh mengabsen sesi yang belum terjadi.

-- ---------------------------------------------------------------------------
-- Absen lewat QR
-- ---------------------------------------------------------------------------
-- Hasil yang wajar terjadi di lapangan dikembalikan sebagai `result`, bukan
-- exception, supaya layar scan bisa menampilkan hijau, kuning, atau merah:
--   checked_in          anak terdaftar di sesi ini dan sekarang tercatat hadir
--   already_checked_in  anak sudah tercatat hadir sebelumnya
--   not_in_session      QR dikenal, tapi anak tidak terdaftar di sesi ini;
--                       other_* berisi sesinya di tanggal yang sama kalau ada
--   unknown_qr          QR tidak dikenal
--   session_not_today   sesi ini bukan hari ini
--   session_cancelled   sesi dibatalkan

create function public.check_in(p_qr_token text, p_session_id uuid)
returns table (
  result text,
  student_name text,
  booking_id uuid,
  other_start_time time,
  other_coach_name text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := private.today();
  v_is_admin boolean := private.is_admin();
  v_session public.sessions%rowtype;
  v_student public.students%rowtype;
  v_booking public.bookings%rowtype;
begin
  if not private.is_staff() then
    raise exception 'not_allowed';
  end if;

  select * into v_session from public.sessions se where se.id = p_session_id;
  if not found then
    raise exception 'session_not_found';
  end if;

  if v_session.status = 'cancelled' then
    return query select 'session_cancelled'::text, null::text, null::uuid, null::time, null::text;
    return;
  end if;

  if v_session.session_date > v_today
    or (v_session.session_date < v_today and not v_is_admin) then
    return query select 'session_not_today'::text, null::text, null::uuid, null::time, null::text;
    return;
  end if;

  select * into v_student from public.students st where st.qr_token = p_qr_token;
  if not found then
    return query select 'unknown_qr'::text, null::text, null::uuid, null::time, null::text;
    return;
  end if;

  select * into v_booking
  from public.bookings b
  where b.session_id = p_session_id and b.student_id = v_student.id
  for update;

  if found and v_booking.status = 'attended' then
    return query select 'already_checked_in'::text, v_student.name, v_booking.id, null::time, null::text;
    return;
  end if;

  if found and v_booking.status in ('booked', 'missed') then
    update public.bookings b
    set status = 'attended',
        checked_in_at = now(),
        checked_in_by = (select auth.uid()),
        check_in_method = 'qr'
    where b.id = v_booking.id;

    return query select 'checked_in'::text, v_student.name, v_booking.id, null::time, null::text;
    return;
  end if;

  return query
    select 'not_in_session'::text, v_student.name, null::uuid, o.start_time, o.coach_name
    from (select 1) as one
    left join lateral (
      select se.start_time, c.name as coach_name
      from public.bookings b
      join public.sessions se on se.id = b.session_id
      join public.coaches c on c.id = se.coach_id
      where b.student_id = v_student.id
        and se.session_date = v_session.session_date
        and se.id <> p_session_id
        and se.status = 'scheduled'
        and b.status in ('booked', 'attended')
      order by se.start_time
      limit 1
    ) as o on true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Absen manual dan pembatalannya
-- ---------------------------------------------------------------------------

create function public.check_in_manual(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_is_admin boolean := private.is_admin();
  v_status public.booking_status;
  v_date date;
  v_session_status public.session_status;
begin
  if not private.is_staff() then
    raise exception 'not_allowed';
  end if;

  select b.status, se.session_date, se.status
  into v_status, v_date, v_session_status
  from public.bookings b
  join public.sessions se on se.id = b.session_id
  where b.id = p_booking_id
  for update of b;

  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_session_status = 'cancelled' then
    raise exception 'session_cancelled';
  end if;
  if v_date > v_today or (v_date < v_today and not v_is_admin) then
    raise exception 'session_not_today';
  end if;

  -- Ketukan ganda tidak dianggap error.
  if v_status = 'attended' then
    return;
  end if;
  if v_status not in ('booked', 'missed') then
    raise exception 'invalid_status';
  end if;

  update public.bookings b
  set status = 'attended',
      checked_in_at = now(),
      checked_in_by = (select auth.uid()),
      check_in_method = 'manual'
  where b.id = p_booking_id;
end;
$$;

-- Membatalkan absen yang salah ketuk. Sesi hari ini kembali ke "terjadwal";
-- sesi yang sudah lewat (hanya admin) kembali ke "tidak hadir".
create function public.undo_check_in(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_is_admin boolean := private.is_admin();
  v_status public.booking_status;
  v_date date;
begin
  if not private.is_staff() then
    raise exception 'not_allowed';
  end if;

  select b.status, se.session_date
  into v_status, v_date
  from public.bookings b
  join public.sessions se on se.id = b.session_id
  where b.id = p_booking_id
  for update of b;

  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_date < v_today and not v_is_admin then
    raise exception 'session_not_today';
  end if;
  if v_status <> 'attended' then
    return;
  end if;

  update public.bookings b
  set status = (case when v_date < v_today then 'missed' else 'booked' end)::public.booking_status,
      checked_in_at = null,
      checked_in_by = null,
      check_in_method = null
  where b.id = p_booking_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- QR baru untuk murid (misalnya kartu hilang)
-- ---------------------------------------------------------------------------

create function public.regenerate_qr_token(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed';
  end if;

  update public.students st
  set qr_token = replace(gen_random_uuid()::text, '-', '')
  where st.id = p_student_id;

  if not found then
    raise exception 'student_not_found';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rekap kehadiran
-- ---------------------------------------------------------------------------
-- Berjalan dengan hak pemanggil, jadi RLS tetap berlaku: admin mendapat semua
-- murid, orang tua hanya anaknya.

create function public.attendance_recap(p_from date, p_to date)
returns table (
  student_id uuid,
  student_name text,
  attended integer,
  missed integer,
  unmarked integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    st.id,
    st.name,
    (count(*) filter (where b.status = 'attended'))::integer,
    (count(*) filter (where b.status = 'missed'))::integer,
    (count(*) filter (where b.status in ('booked', 'pending')))::integer
  from public.students st
  join public.bookings b on b.student_id = st.id
  join public.sessions se on se.id = b.session_id
  where se.session_date between p_from and p_to
    and se.status = 'scheduled'
  group by st.id, st.name
  order by st.name;
$$;

-- ---------------------------------------------------------------------------
-- Menutup sesi yang sudah lewat
-- ---------------------------------------------------------------------------
-- Anak yang masih "terjadwal" di sesi kemarin atau sebelumnya dianggap tidak
-- hadir (pertemuan hangus). Booking yang sedang diajukan reschedule dilewati.

create function private.close_past_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_closed integer;
begin
  update public.bookings b
  set status = 'missed'
  from public.sessions se
  where se.id = b.session_id
    and se.session_date < private.today()
    and se.status = 'scheduled'
    and b.status = 'booked'
    and not exists (
      select 1
      from public.reschedule_requests r
      where r.from_booking_id = b.id and r.status = 'pending'
    );
  get diagnostics v_closed = row_count;
  return v_closed;
end;
$$;

-- Tiap hari pukul 00.10 WIB (17.10 UTC), setelah jadwal diperbarui.
select cron.schedule(
  'bsplash-close-sessions',
  '10 17 * * *',
  $$select private.close_past_sessions()$$
);

-- ---------------------------------------------------------------------------
-- Hak akses
-- ---------------------------------------------------------------------------

revoke all on function public.check_in(text, uuid) from public;
revoke all on function public.check_in_manual(uuid) from public;
revoke all on function public.undo_check_in(uuid) from public;
revoke all on function public.regenerate_qr_token(uuid) from public;
revoke all on function public.attendance_recap(date, date) from public;
grant execute on function public.check_in(text, uuid) to authenticated;
grant execute on function public.check_in_manual(uuid) to authenticated;
grant execute on function public.undo_check_in(uuid) to authenticated;
grant execute on function public.regenerate_qr_token(uuid) to authenticated;
grant execute on function public.attendance_recap(date, date) to authenticated;

revoke all on all functions in schema private from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_guardian_of(uuid) to authenticated;
