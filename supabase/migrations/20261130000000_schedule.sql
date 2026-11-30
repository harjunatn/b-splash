-- B-Splash tahap 1: sesi dibuat otomatis dari slot mingguan.
--
-- Isi: tanggal "hari ini" versi WIB, satu slot tetap per murid, sinkronisasi
-- sesi dan booking, fungsi admin untuk memindahkan slot murid, dan jadwal
-- harian lewat pg_cron.

-- ---------------------------------------------------------------------------
-- Tanggal hari ini di zona waktu B-Splash
-- ---------------------------------------------------------------------------
-- Server database memakai UTC. Tanpa ini, antara pukul 00.00 dan 07.00 WIB
-- "hari ini" masih dihitung sebagai kemarin.

create function private.today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Jakarta')::date;
$$;

alter table public.enrollments
  alter column start_date set default ((now() at time zone 'Asia/Jakarta')::date);

-- ---------------------------------------------------------------------------
-- Satu slot tetap per murid
-- ---------------------------------------------------------------------------
-- Paketnya 4 pertemuan per bulan, seminggu sekali. Kalau nanti ada paket dua
-- kali seminggu, index ini yang dilepas.

create unique index enrollments_one_open_per_student
  on public.enrollments (student_id) where end_date is null;

-- Aturan pendaftaran slot, sekarang memakai tanggal WIB.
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
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sinkronisasi jadwal
-- ---------------------------------------------------------------------------
-- Membuat sesi dari slot aktif, membuat booking dari pendaftaran, dan
-- menghapus booking mendatang yang pendaftarannya sudah tidak berlaku.
-- Aman dijalankan berulang.
--
-- Aturan yang ditegakkan di sini:
--   * Sesi dibuat sampai 6 minggu ke depan.
--   * Minggu kelima libur: tanggal 29 ke atas tidak dibuatkan sesi, sehingga
--     tiap slot punya tepat 4 pertemuan per bulan.
--   * Sesi yang sudah ada tidak diubah atau dihapus, termasuk kalau slotnya
--     dinonaktifkan. Pembatalan sesi punya alurnya sendiri.

create function private.sync_schedule(
  p_from date default null,
  p_until date default null
)
returns table (
  sessions_created integer,
  bookings_created integer,
  bookings_removed integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from date := coalesce(p_from, private.today());
  v_until date := coalesce(p_until, private.today() + 42);
  v_sessions integer;
  v_added integer;
  v_removed integer;
begin
  -- Dua sinkronisasi bersamaan dijalankan bergantian.
  perform pg_advisory_xact_lock(hashtext('bsplash.sync_schedule'));

  insert into public.sessions (
    slot_id, coach_id, session_date, start_time, duration_min, capacity
  )
  select sl.id, sl.coach_id, d.dt::date, sl.start_time, sl.duration_min, sl.capacity
  from public.slots sl
  join public.coaches c on c.id = sl.coach_id and c.active
  cross join generate_series(
    v_from::timestamp, v_until::timestamp, interval '1 day'
  ) as d(dt)
  where sl.active
    and extract(dow from d.dt) = sl.day_of_week
    and extract(day from d.dt) <= 28
  on conflict (slot_id, session_date) do nothing;
  get diagnostics v_sessions = row_count;

  insert into public.bookings (session_id, student_id, kind, status)
  select se.id, e.student_id, 'regular', 'booked'
  from public.sessions se
  join public.enrollments e
    on e.slot_id = se.slot_id
    and e.start_date <= se.session_date
    and (e.end_date is null or e.end_date >= se.session_date)
  join public.students st on st.id = e.student_id and st.active
  where se.session_date between v_from and v_until
    and se.status = 'scheduled'
  on conflict (session_id, student_id) do nothing;
  get diagnostics v_added = row_count;

  -- Hanya booking reguler yang masih "terjadwal" dan belum dipakai untuk
  -- pengajuan reschedule yang boleh dihapus otomatis.
  delete from public.bookings b
  using public.sessions se
  where b.session_id = se.id
    and se.slot_id is not null
    and se.session_date >= v_from
    and b.kind = 'regular'
    and b.status = 'booked'
    and not exists (
      select 1
      from public.enrollments e
      join public.students st on st.id = e.student_id and st.active
      where e.student_id = b.student_id
        and e.slot_id = se.slot_id
        and e.start_date <= se.session_date
        and (e.end_date is null or e.end_date >= se.session_date)
    )
    and not exists (
      select 1
      from public.reschedule_requests r
      where r.from_booking_id = b.id and r.status = 'pending'
    );
  get diagnostics v_removed = row_count;

  return query select v_sessions, v_added, v_removed;
end;
$$;

-- Jadwal ikut diperbarui tiap kali pendaftaran, slot, atau status murid berubah,
-- lewat jalur apa pun perubahan itu dilakukan.
create function private.sync_schedule_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_schedule();
  return null;
end;
$$;

create trigger enrollments_sync_schedule
  after insert or update or delete on public.enrollments
  for each statement execute function private.sync_schedule_trigger();

create trigger slots_sync_schedule
  after insert or update on public.slots
  for each statement execute function private.sync_schedule_trigger();

create trigger students_sync_schedule
  after update of active on public.students
  for each statement execute function private.sync_schedule_trigger();

create trigger coaches_sync_schedule
  after update of active on public.coaches
  for each statement execute function private.sync_schedule_trigger();

-- ---------------------------------------------------------------------------
-- Fungsi untuk admin
-- ---------------------------------------------------------------------------

-- Tombol "Perbarui jadwal" di halaman admin.
create function public.refresh_schedule()
returns table (
  sessions_created integer,
  bookings_created integer,
  bookings_removed integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed';
  end if;
  return query select * from private.sync_schedule();
end;
$$;

-- Mengatur slot tetap murid dalam satu transaksi: pendaftaran lama ditutup per
-- kemarin, pendaftaran baru berlaku mulai hari ini. `p_slot_id` kosong berarti
-- murid dikeluarkan dari slot tetapnya. Kalau slot tujuan penuh atau gender
-- coach tidak cocok, semuanya batal dan pendaftaran lama tetap berlaku.
create function public.set_student_slot(p_student_id uuid, p_slot_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
begin
  if not private.is_admin() then
    raise exception 'not_allowed';
  end if;

  if p_slot_id is not null and exists (
    select 1 from public.enrollments e
    where e.student_id = p_student_id
      and e.slot_id = p_slot_id
      and e.end_date is null
  ) then
    return;
  end if;

  -- Pendaftaran yang baru mulai hari ini (atau belum mulai) dihapus saja,
  -- karena tanggal akhirnya tidak boleh mendahului tanggal mulai.
  delete from public.enrollments e
  where e.student_id = p_student_id
    and e.end_date is null
    and e.start_date >= v_today;

  update public.enrollments e
  set end_date = v_today - 1
  where e.student_id = p_student_id
    and e.end_date is null;

  if p_slot_id is not null then
    insert into public.enrollments (student_id, slot_id, start_date)
    values (p_student_id, p_slot_id, v_today);
  end if;
end;
$$;

revoke all on function public.refresh_schedule() from public;
revoke all on function public.set_student_slot(uuid, uuid) from public;
grant execute on function public.refresh_schedule() to authenticated;
grant execute on function public.set_student_slot(uuid, uuid) to authenticated;

revoke all on all functions in schema private from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_guardian_of(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Jadwal harian
-- ---------------------------------------------------------------------------
-- Tiap hari pukul 00.05 WIB (17.05 UTC) jendela 6 minggu digeser sehari.

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'bsplash-sync-schedule',
  '5 17 * * *',
  $$select private.sync_schedule()$$
);

-- Isi jadwal untuk slot dan pendaftaran yang sudah ada.
select private.sync_schedule();
