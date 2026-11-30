-- B-Splash: dua koreksi aturan (30 November 2026).
--
--   1. Coach bebas dipilih. Aturan "gender coach harus sama dengan gender
--      murid" dihapus dari pendaftaran slot dan dari reschedule. Kolom gender
--      tetap ada sebagai informasi, supaya orang tua bisa memilih.
--   2. Satu sesi berlangsung satu jam dan selalu mulai tepat di jam:
--      09.00–10.00, 10.00–11.00, tidak ada yang mulai di tengah jam.

-- ---------------------------------------------------------------------------
-- 1. Coach bebas dipilih
-- ---------------------------------------------------------------------------

-- Pendaftaran slot: tinggal aturan kapasitas.
create or replace function private.enforce_enrollment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_capacity smallint;
  v_enrolled integer;
begin
  -- Baris slot dikunci supaya dua pendaftaran bersamaan tidak sama-sama lolos.
  select sl.capacity into v_capacity
  from public.slots sl
  where sl.id = new.slot_id
  for update;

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

-- Pilihan sesi pengganti: semua coach, dan gender coach ikut dikembalikan
-- supaya orang tua bisa memilih. Kolom hasilnya berubah, jadi fungsi dibuat ulang.
drop function public.reschedule_options(uuid);

create function public.reschedule_options(p_booking_id uuid)
returns table (
  session_id uuid,
  session_date date,
  start_time time,
  coach_name text,
  coach_gender public.gender,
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
  v_from_date date;
begin
  select b.student_id, se.session_date
  into v_student_id, v_from_date
  from public.bookings b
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
      c.gender,
      (se.capacity - private.seats_taken(se.id))::integer
    from public.sessions se
    join public.coaches c on c.id = se.coach_id
    where se.status = 'scheduled'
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

revoke all on function public.reschedule_options(uuid) from public;
grant execute on function public.reschedule_options(uuid) to authenticated;

-- Mengajukan reschedule: tanpa pengecekan gender.
create or replace function public.request_reschedule(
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
-- 2. Satu sesi satu jam, mulai tepat di jam
-- ---------------------------------------------------------------------------

-- Data yang sudah ada dibulatkan ke jam di bawahnya (09.30 menjadi 09.00).
-- Kalau seorang coach sudah punya slot di jam hasil pembulatan pada hari yang
-- sama, baris ini gagal dan harus dibereskan dulu dengan tangan.
update public.sessions
set start_time = date_trunc('hour', start_time)::time,
    duration_min = 60
where extract(minute from start_time) <> 0
   or extract(second from start_time) <> 0
   or duration_min <> 60;

update public.slots
set start_time = date_trunc('hour', start_time)::time,
    duration_min = 60
where extract(minute from start_time) <> 0
   or extract(second from start_time) <> 0
   or duration_min <> 60;

alter table public.slots
  add constraint slots_one_hour_on_the_hour check (
    extract(minute from start_time) = 0
    and extract(second from start_time) = 0
    and duration_min = 60
  );

alter table public.sessions
  add constraint sessions_one_hour_on_the_hour check (
    extract(minute from start_time) = 0
    and extract(second from start_time) = 0
    and duration_min = 60
  );
