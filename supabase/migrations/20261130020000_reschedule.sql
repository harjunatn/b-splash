-- B-Splash tahap 3: reschedule dan pembatalan sesi.
--
-- Alur reschedule:
--   1. Orang tua mengajukan pindah dari satu booking ke sesi lain. Kursi di sesi
--      tujuan langsung ditahan (booking berstatus `pending`).
--   2. Admin menyetujui (booking asal jadi `moved`, kursi yang ditahan jadi
--      `booked`) atau menolak (kursi dilepas, booking asal tidak berubah).
--   3. Orang tua boleh membatalkan pengajuan selama masih menunggu.
--
-- Aturan pengajuan:
--   * Paling lambat H-1: sesi asal harus besok atau setelahnya.
--   * Sesi tujuan: mulai besok sampai 14 hari setelah sesi asal, coach segender
--     dengan anak, dan masih ada kursi.
--   * Booking dari sesi yang dibatalkan B-Splash boleh diganti tanpa batas H-1,
--     satu kali.

-- ---------------------------------------------------------------------------
-- Jumlah kursi terisi di satu sesi
-- ---------------------------------------------------------------------------

create function private.seats_taken(p_session_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.bookings b
  where b.session_id = p_session_id
    and b.status in ('booked', 'pending', 'attended');
$$;

-- ---------------------------------------------------------------------------
-- Pendaftaran slot juga memperhitungkan anak pengganti
-- ---------------------------------------------------------------------------
-- Slot bisa tampak belum penuh (misalnya 4 murid tetap) padahal salah satu
-- sesinya sudah berisi 5 anak karena ada anak pengganti. Murid tetap baru
-- ditolak supaya sesi itu tidak menjadi 6 anak.

create or replace function private.enforce_enrollment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_student_gender public.gender;
  v_coach_gender public.gender;
  v_capacity smallint;
  v_enrolled integer;
begin
  select s.gender into v_student_gender
  from public.students s
  where s.id = new.student_id;

  -- Baris slot dikunci supaya dua pendaftaran bersamaan tidak sama-sama lolos.
  select c.gender, sl.capacity into v_coach_gender, v_capacity
  from public.slots sl
  join public.coaches c on c.id = sl.coach_id
  where sl.id = new.slot_id
  for update of sl;

  if v_student_gender is distinct from v_coach_gender then
    raise exception 'gender_mismatch'
      using hint = 'Gender coach harus sama dengan gender murid.';
  end if;

  if new.end_date is null or new.end_date >= v_today then
    select count(*) into v_enrolled
    from public.enrollments e
    where e.slot_id = new.slot_id
      and e.student_id <> new.student_id
      and (e.end_date is null or e.end_date >= v_today);

    if v_enrolled >= v_capacity then
      raise exception 'slot_full'
        using hint = 'Slot ini sudah mencapai kapasitas.';
    end if;

    if exists (
      select 1
      from public.sessions se
      where se.slot_id = new.slot_id
        and se.status = 'scheduled'
        and se.session_date >= greatest(new.start_date, v_today)
        and (new.end_date is null or se.session_date <= new.end_date)
        and (
          select count(*)
          from public.bookings b
          where b.session_id = se.id
            and b.student_id <> new.student_id
            and b.status in ('booked', 'pending', 'attended')
        ) >= se.capacity
    ) then
      raise exception 'session_full_makeup'
        using hint = 'Ada sesi mendatang di slot ini yang sudah penuh karena anak pengganti.';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pilihan sesi pengganti
-- ---------------------------------------------------------------------------
-- Orang tua tidak boleh membaca booking anak lain, jadi sisa kursi dihitung di
-- sini dan hanya angkanya yang dikembalikan.

create function public.reschedule_options(p_booking_id uuid)
returns table (
  session_id uuid,
  session_date date,
  start_time time,
  coach_name text,
  seats_left integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := private.today();
  v_student_id uuid;
  v_gender public.gender;
  v_from_date date;
begin
  select b.student_id, st.gender, se.session_date
  into v_student_id, v_gender, v_from_date
  from public.bookings b
  join public.students st on st.id = b.student_id
  join public.sessions se on se.id = b.session_id
  where b.id = p_booking_id;

  if not found then
    raise exception 'booking_not_found';
  end if;
  if not (private.is_admin() or private.is_guardian_of(v_student_id)) then
    raise exception 'not_allowed';
  end if;

  return query
    select
      se.id,
      se.session_date,
      se.start_time,
      c.name,
      (se.capacity - private.seats_taken(se.id))::integer
    from public.sessions se
    join public.coaches c on c.id = se.coach_id
    where se.status = 'scheduled'
      and c.gender = v_gender
      and se.session_date > v_today
      and se.session_date <= v_from_date + 14
      and se.capacity - private.seats_taken(se.id) > 0
      and not exists (
        select 1
        from public.bookings x
        where x.session_id = se.id and x.student_id = v_student_id
      )
    order by se.session_date, se.start_time, c.name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mengajukan reschedule
-- ---------------------------------------------------------------------------

create function public.request_reschedule(
  p_booking_id uuid,
  p_target_session_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_booking public.bookings%rowtype;
  v_from public.sessions%rowtype;
  v_target public.sessions%rowtype;
  v_student_gender public.gender;
  v_coach_gender public.gender;
  v_hold_id uuid;
  v_request_id uuid;
begin
  select * into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then
    raise exception 'booking_not_found';
  end if;
  if not (private.is_admin() or private.is_guardian_of(v_booking.student_id)) then
    raise exception 'not_allowed';
  end if;

  select * into v_from from public.sessions se where se.id = v_booking.session_id;

  if v_booking.status = 'booked' then
    -- H-1: pada hari sesi atau sesudahnya sudah terlambat.
    if v_from.session_date <= v_today then
      raise exception 'too_late';
    end if;
  elsif v_booking.status = 'cancelled' then
    if exists (
      select 1 from public.reschedule_requests r
      where r.from_booking_id = p_booking_id and r.status = 'approved'
    ) then
      raise exception 'already_rescheduled';
    end if;
  else
    raise exception 'not_reschedulable';
  end if;

  if exists (
    select 1 from public.reschedule_requests r
    where r.from_booking_id = p_booking_id and r.status = 'pending'
  ) then
    raise exception 'request_exists';
  end if;

  -- Baris sesi tujuan dikunci: dua pengajuan untuk kursi terakhir diproses
  -- bergantian, sehingga hanya satu yang mendapatkannya.
  select * into v_target
  from public.sessions se
  where se.id = p_target_session_id
  for update;

  if not found then
    raise exception 'target_not_found';
  end if;
  if v_target.status <> 'scheduled'
    or v_target.id = v_from.id
    or v_target.session_date <= v_today
    or v_target.session_date > v_from.session_date + 14 then
    raise exception 'target_not_available';
  end if;

  select st.gender into v_student_gender
  from public.students st where st.id = v_booking.student_id;
  select c.gender into v_coach_gender
  from public.coaches c where c.id = v_target.coach_id;
  if v_coach_gender is distinct from v_student_gender then
    raise exception 'gender_mismatch';
  end if;

  if exists (
    select 1 from public.bookings x
    where x.session_id = v_target.id and x.student_id = v_booking.student_id
  ) then
    raise exception 'already_in_session';
  end if;

  if private.seats_taken(v_target.id) >= v_target.capacity then
    raise exception 'session_full';
  end if;

  insert into public.bookings (session_id, student_id, kind, status)
  values (v_target.id, v_booking.student_id, 'makeup', 'pending')
  returning id into v_hold_id;

  insert into public.reschedule_requests (
    from_booking_id, to_session_id, to_booking_id, status, requested_by
  )
  values (p_booking_id, v_target.id, v_hold_id, 'pending', (select auth.uid()))
  returning id into v_request_id;

  return v_request_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Keputusan admin
-- ---------------------------------------------------------------------------

create function public.decide_reschedule(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_request public.reschedule_requests%rowtype;
  v_from_status public.booking_status;
  v_from_date date;
  v_target public.sessions%rowtype;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not private.is_admin() then
    raise exception 'not_allowed';
  end if;

  select * into v_request
  from public.reschedule_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'request_not_found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'request_not_pending';
  end if;

  select b.status, se.session_date into v_from_status, v_from_date
  from public.bookings b
  join public.sessions se on se.id = b.session_id
  where b.id = v_request.from_booking_id
  for update of b;

  if p_approve then
    -- Booking asal bisa berubah selama pengajuan menunggu, misalnya anaknya
    -- ternyata tetap datang dan sudah diabsen.
    if v_from_status not in ('booked', 'cancelled') then
      raise exception 'from_booking_changed';
    end if;

    select * into v_target
    from public.sessions se
    where se.id = v_request.to_session_id
    for update;
    if v_target.status <> 'scheduled' or v_target.session_date < v_today then
      raise exception 'target_passed';
    end if;

    update public.bookings b
    set status = 'booked'
    where b.id = v_request.to_booking_id and b.status = 'pending';
    if not found then
      raise exception 'hold_missing';
    end if;

    update public.bookings b
    set status = 'moved'
    where b.id = v_request.from_booking_id and b.status = 'booked';

    update public.reschedule_requests r
    set status = 'approved',
        decided_by = (select auth.uid()),
        decided_at = now(),
        note = v_note
    where r.id = p_request_id;
  else
    delete from public.bookings b
    where b.id = v_request.to_booking_id and b.status = 'pending';

    -- Kalau sesi asal sudah lewat selama pengajuan menunggu, pertemuan itu hangus.
    if v_from_status = 'booked' and v_from_date < v_today then
      update public.bookings b
      set status = 'missed'
      where b.id = v_request.from_booking_id;
    end if;

    update public.reschedule_requests r
    set status = 'rejected',
        decided_by = (select auth.uid()),
        decided_at = now(),
        note = v_note
    where r.id = p_request_id;
  end if;
end;
$$;

-- Orang tua (atau admin) membatalkan pengajuan yang masih menunggu.
create function public.withdraw_reschedule(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.reschedule_requests%rowtype;
  v_student_id uuid;
begin
  select * into v_request
  from public.reschedule_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'request_not_found';
  end if;

  select b.student_id into v_student_id
  from public.bookings b
  where b.id = v_request.from_booking_id;

  if not (private.is_admin() or private.is_guardian_of(v_student_id)) then
    raise exception 'not_allowed';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'request_not_pending';
  end if;

  delete from public.bookings b
  where b.id = v_request.to_booking_id and b.status = 'pending';

  update public.reschedule_requests r
  set status = 'withdrawn', decided_at = now()
  where r.id = p_request_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pembatalan sesi oleh B-Splash
-- ---------------------------------------------------------------------------
-- Anak yang terjadwal di sesi itu mendapat hak ganti jadwal (booking jadi
-- `cancelled`). Pengajuan reschedule yang menuju sesi itu ditolak otomatis.
-- Mengembalikan jumlah anak yang terdampak.

create function public.cancel_session(p_session_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_session public.sessions%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_holds uuid[];
  v_affected integer;
begin
  if not private.is_admin() then
    raise exception 'not_allowed';
  end if;
  if v_reason is null then
    raise exception 'reason_required';
  end if;

  select * into v_session
  from public.sessions se
  where se.id = p_session_id
  for update;

  if not found then
    raise exception 'session_not_found';
  end if;
  if v_session.status = 'cancelled' then
    raise exception 'session_already_cancelled';
  end if;
  if v_session.session_date < v_today then
    raise exception 'session_passed';
  end if;

  update public.sessions se
  set status = 'cancelled',
      cancel_reason = v_reason,
      cancelled_at = now(),
      cancelled_by = (select auth.uid())
  where se.id = p_session_id;

  select array_agg(r.to_booking_id) into v_holds
  from public.reschedule_requests r
  where r.to_session_id = p_session_id and r.status = 'pending';

  update public.reschedule_requests r
  set status = 'rejected',
      decided_at = now(),
      note = 'Sesi tujuan dibatalkan.'
  where r.to_session_id = p_session_id and r.status = 'pending';

  delete from public.bookings b
  where b.id = any (coalesce(v_holds, '{}'::uuid[])) and b.status = 'pending';

  update public.bookings b
  set status = 'cancelled'
  where b.session_id = p_session_id and b.status = 'booked';
  get diagnostics v_affected = row_count;

  return v_affected;
end;
$$;

-- ---------------------------------------------------------------------------
-- Penutupan malam hari: sekarang juga mengedaluwarsakan pengajuan
-- ---------------------------------------------------------------------------

create or replace function private.close_past_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_holds uuid[];
  v_closed integer;
begin
  -- Pengajuan yang belum diputuskan sampai sesi tujuannya lewat: kedaluwarsa,
  -- dan kursi yang ditahan dilepas.
  select array_agg(r.to_booking_id) into v_holds
  from public.reschedule_requests r
  join public.sessions se on se.id = r.to_session_id
  where r.status = 'pending' and se.session_date < v_today;

  update public.reschedule_requests r
  set status = 'expired', decided_at = now()
  from public.sessions se
  where se.id = r.to_session_id
    and r.status = 'pending'
    and se.session_date < v_today;

  delete from public.bookings b
  where b.id = any (coalesce(v_holds, '{}'::uuid[])) and b.status = 'pending';

  -- Anak yang masih "terjadwal" di sesi yang sudah lewat dianggap tidak hadir.
  -- Booking yang pengajuannya masih menunggu dilewati dulu.
  update public.bookings b
  set status = 'missed'
  from public.sessions se
  where se.id = b.session_id
    and se.session_date < v_today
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

-- ---------------------------------------------------------------------------
-- Scan QR: kursi yang masih menunggu approval punya pesannya sendiri
-- ---------------------------------------------------------------------------

create or replace function public.check_in(p_qr_token text, p_session_id uuid)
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

  if found and v_booking.status = 'pending' then
    return query select 'pending_approval'::text, v_student.name, v_booking.id, null::time, null::text;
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
-- Hak akses
-- ---------------------------------------------------------------------------

revoke all on function public.reschedule_options(uuid) from public;
revoke all on function public.request_reschedule(uuid, uuid) from public;
revoke all on function public.decide_reschedule(uuid, boolean, text) from public;
revoke all on function public.withdraw_reschedule(uuid) from public;
revoke all on function public.cancel_session(uuid, text) from public;
grant execute on function public.reschedule_options(uuid) to authenticated;
grant execute on function public.request_reschedule(uuid, uuid) to authenticated;
grant execute on function public.decide_reschedule(uuid, boolean, text) to authenticated;
grant execute on function public.withdraw_reschedule(uuid) to authenticated;
grant execute on function public.cancel_session(uuid, text) to authenticated;

revoke all on all functions in schema private from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_guardian_of(uuid) to authenticated;
