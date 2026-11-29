-- B-Splash: skema awal.
--
-- Isi: enum, tabel, aturan pendaftaran slot, profil otomatis saat login pertama,
-- undangan, dan Row Level Security per peran. Fungsi untuk sesi, absensi, dan
-- reschedule menyusul di migration tahap berikutnya.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Enum
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('admin', 'coach', 'parent');
create type public.gender as enum ('male', 'female');
create type public.session_status as enum ('scheduled', 'cancelled');
create type public.booking_kind as enum ('regular', 'makeup');
create type public.booking_status as enum (
  'booked',    -- terjadwal, menempati kursi
  'pending',   -- kursi ditahan, menunggu approval reschedule
  'attended',  -- hadir
  'missed',    -- tidak hadir, hangus
  'moved',     -- sudah dipindah ke sesi lain
  'cancelled'  -- sesi dibatalkan B-Splash, ada hak ganti jadwal
);
create type public.check_in_method as enum ('qr', 'manual');
create type public.reschedule_status as enum (
  'pending', 'approved', 'rejected', 'expired', 'withdrawn'
);
create type public.payment_status as enum ('paid', 'unpaid');

-- ---------------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------------

-- Satu baris per akun login. `role` kosong berarti akun belum menerima undangan.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Coach bisa dibuat admin sebelum orangnya punya akun, jadi `profile_id` boleh kosong.
create table public.coaches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gender public.gender not null,
  profile_id uuid unique references public.profiles (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- `qr_token` adalah isi QR absensi: acak, bukan ID, dan bisa dibuat ulang.
create table public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gender public.gender not null,
  qr_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Wali murid. Satu anak boleh punya lebih dari satu wali.
create table public.guardians (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, student_id)
);
create index guardians_student_id_idx on public.guardians (student_id);

-- Undangan sekali pakai. Admin mengirim link-nya lewat WA.
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  role public.user_role not null,
  coach_id uuid references public.coaches (id) on delete cascade,
  recipient_name text,
  recipient_phone text,
  expires_at timestamptz not null default (now() + interval '14 days'),
  claimed_by uuid references public.profiles (id) on delete set null,
  claimed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint invites_coach_only_for_coach_role
    check ((role = 'coach') = (coach_id is not null))
);

-- Anak yang akan terhubung saat undangan orang tua diterima.
create table public.invite_students (
  invite_id uuid not null references public.invites (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  primary key (invite_id, student_id)
);
create index invite_students_student_id_idx on public.invite_students (student_id);

-- Pola jadwal mingguan. `day_of_week`: 0 = Minggu ... 6 = Sabtu.
create table public.slots (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete restrict,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  duration_min smallint not null default 60 check (duration_min > 0),
  capacity smallint not null default 5 check (capacity > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (coach_id, day_of_week, start_time)
);

-- Anak terdaftar di slot tetap. `end_date` kosong berarti masih berjalan.
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  slot_id uuid not null references public.slots (id) on delete restrict,
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create unique index enrollments_one_open_per_slot
  on public.enrollments (student_id, slot_id) where end_date is null;
create index enrollments_slot_id_idx on public.enrollments (slot_id);

-- Pertemuan nyata per tanggal. Kapasitas dan durasi disalin dari slot supaya
-- perubahan slot tidak mengubah riwayat.
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid references public.slots (id) on delete set null,
  coach_id uuid not null references public.coaches (id) on delete restrict,
  session_date date not null,
  start_time time not null,
  duration_min smallint not null default 60 check (duration_min > 0),
  capacity smallint not null default 5 check (capacity > 0),
  status public.session_status not null default 'scheduled',
  cancel_reason text,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (slot_id, session_date)
);
create index sessions_date_idx on public.sessions (session_date);
create index sessions_coach_date_idx on public.sessions (coach_id, session_date);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  kind public.booking_kind not null default 'regular',
  status public.booking_status not null default 'booked',
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles (id) on delete set null,
  check_in_method public.check_in_method,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id)
);
create index bookings_student_id_idx on public.bookings (student_id);

create table public.reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  from_booking_id uuid not null references public.bookings (id) on delete cascade,
  to_session_id uuid not null references public.sessions (id) on delete cascade,
  -- Kursi yang ditahan di sesi tujuan. Dihapus kalau ditolak atau dibatalkan.
  to_booking_id uuid references public.bookings (id) on delete set null,
  status public.reschedule_status not null default 'pending',
  requested_by uuid references public.profiles (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create unique index reschedule_one_pending_per_booking
  on public.reschedule_requests (from_booking_id) where status = 'pending';
create index reschedule_to_session_idx on public.reschedule_requests (to_session_id);

-- `period` selalu tanggal 1 pada bulan yang dibayar.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  status public.payment_status not null default 'unpaid',
  paid_at timestamptz,
  marked_by uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, period)
);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger bookings_set_updated_at before update on public.bookings
  for each row execute function private.set_updated_at();
create trigger payments_set_updated_at before update on public.payments
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profil dibuat otomatis saat akun baru terdaftar
-- ---------------------------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Aturan pendaftaran slot: gender coach sama dengan murid, dan slot tidak penuh
-- ---------------------------------------------------------------------------

create function private.enforce_enrollment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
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

  if new.end_date is null or new.end_date >= current_date then
    select count(*) into v_enrolled
    from public.enrollments e
    where e.slot_id = new.slot_id
      and e.student_id <> new.student_id
      and (e.end_date is null or e.end_date >= current_date);

    if v_enrolled >= v_capacity then
      raise exception 'slot_full'
        using hint = 'Slot ini sudah mencapai kapasitas.';
    end if;
  end if;

  return new;
end;
$$;

create trigger enrollments_enforce_rules
  before insert or update of student_id, slot_id, end_date on public.enrollments
  for each row execute function private.enforce_enrollment_rules();

-- ---------------------------------------------------------------------------
-- Fungsi bantu untuk Row Level Security
-- ---------------------------------------------------------------------------

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin', 'coach')
  );
$$;

create function private.is_guardian_of(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.guardians g
    where g.profile_id = (select auth.uid()) and g.student_id = p_student_id
  );
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_guardian_of(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Undangan
-- ---------------------------------------------------------------------------

-- Dipakai halaman undangan sebelum login. Tidak mengembalikan baris kalau token
-- tidak dikenal, dan hanya menampilkan nama selama undangan masih berlaku.
create function public.invite_preview(p_token text)
returns table (
  status text,
  role public.user_role,
  recipient_name text,
  coach_name text,
  student_names text[],
  claimed_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with inv as (
    select
      i.*,
      case
        when i.claimed_by is not null then 'claimed'
        when i.expires_at < now() then 'expired'
        else 'valid'
      end as state
    from public.invites i
    where i.token = p_token
  )
  select
    inv.state,
    inv.role,
    case when inv.state = 'valid' then inv.recipient_name end,
    case when inv.state = 'valid' then (
      select c.name from public.coaches c where c.id = inv.coach_id
    ) end,
    case when inv.state = 'valid' then coalesce((
      select array_agg(s.name order by s.name)
      from public.invite_students x
      join public.students s on s.id = x.student_id
      where x.invite_id = inv.id
    ), '{}'::text[]) else '{}'::text[] end,
    coalesce(inv.claimed_by = (select auth.uid()), false)
  from inv;
$$;

-- Menerima undangan untuk akun yang sedang login: mengisi peran, lalu
-- menghubungkan akun ke data coach atau ke anak-anaknya.
create function public.claim_invite(p_token text)
returns public.user_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.invites%rowtype;
  v_current_role public.user_role;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_invite
  from public.invites i
  where i.token = p_token
  for update;

  if not found then
    raise exception 'invite_not_found';
  end if;

  if v_invite.claimed_by is not null then
    if v_invite.claimed_by = v_uid then
      return v_invite.role;
    end if;
    raise exception 'invite_already_claimed';
  end if;

  if v_invite.expires_at < now() then
    raise exception 'invite_expired';
  end if;

  select p.role into v_current_role
  from public.profiles p
  where p.id = v_uid
  for update;

  if not found then
    raise exception 'profile_missing';
  end if;

  if v_current_role is not null and v_current_role <> v_invite.role then
    raise exception 'role_conflict'
      using hint = 'Akun ini sudah punya peran lain.';
  end if;

  if v_invite.role = 'coach' then
    update public.coaches c
    set profile_id = v_uid
    where c.id = v_invite.coach_id
      and (c.profile_id is null or c.profile_id = v_uid);

    if not found then
      raise exception 'coach_already_linked';
    end if;
  elsif v_invite.role = 'parent' then
    insert into public.guardians (profile_id, student_id)
    select v_uid, x.student_id
    from public.invite_students x
    where x.invite_id = v_invite.id
    on conflict do nothing;
  end if;

  update public.profiles p set role = v_invite.role where p.id = v_uid;

  update public.invites i
  set claimed_by = v_uid, claimed_at = now()
  where i.id = v_invite.id;

  return v_invite.role;
end;
$$;

revoke all on function public.invite_preview(text) from public;
revoke all on function public.claim_invite(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.claim_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Hak akses tabel
-- ---------------------------------------------------------------------------
-- Hak dasar diberikan eksplisit supaya tidak bergantung pada default project.
-- Batas sebenarnya ada di policy RLS di bawah.

revoke all on all tables in schema public from anon, authenticated;

grant select on table public.profiles to authenticated;
-- Peran tidak bisa diubah sendiri: hanya nama dan nomor HP.
grant update (full_name, phone) on table public.profiles to authenticated;

grant select, insert, update, delete on table
  public.coaches,
  public.students,
  public.guardians,
  public.invites,
  public.invite_students,
  public.slots,
  public.enrollments,
  public.sessions,
  public.bookings,
  public.reschedule_requests,
  public.payments
to authenticated;

grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.coaches enable row level security;
alter table public.students enable row level security;
alter table public.guardians enable row level security;
alter table public.invites enable row level security;
alter table public.invite_students enable row level security;
alter table public.slots enable row level security;
alter table public.enrollments enable row level security;
alter table public.sessions enable row level security;
alter table public.bookings enable row level security;
alter table public.reschedule_requests enable row level security;
alter table public.payments enable row level security;

-- profiles
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- coaches, slots, sessions: jadwal boleh dibaca semua yang login, diubah admin.
create policy coaches_select_all on public.coaches
  for select to authenticated using (true);
create policy coaches_admin_insert on public.coaches
  for insert to authenticated with check ((select private.is_admin()));
create policy coaches_admin_update on public.coaches
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy coaches_admin_delete on public.coaches
  for delete to authenticated using ((select private.is_admin()));

create policy slots_select_all on public.slots
  for select to authenticated using (true);
create policy slots_admin_insert on public.slots
  for insert to authenticated with check ((select private.is_admin()));
create policy slots_admin_update on public.slots
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy slots_admin_delete on public.slots
  for delete to authenticated using ((select private.is_admin()));

create policy sessions_select_all on public.sessions
  for select to authenticated using (true);
create policy sessions_admin_insert on public.sessions
  for insert to authenticated with check ((select private.is_admin()));
create policy sessions_admin_update on public.sessions
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy sessions_admin_delete on public.sessions
  for delete to authenticated using ((select private.is_admin()));

-- students: admin dan coach melihat semua, orang tua hanya anaknya.
create policy students_select_staff_or_guardian on public.students
  for select to authenticated
  using ((select private.is_staff()) or private.is_guardian_of(id));
create policy students_admin_insert on public.students
  for insert to authenticated with check ((select private.is_admin()));
create policy students_admin_update on public.students
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy students_admin_delete on public.students
  for delete to authenticated using ((select private.is_admin()));

-- guardians
create policy guardians_select_own_or_admin on public.guardians
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_admin()));
create policy guardians_admin_insert on public.guardians
  for insert to authenticated with check ((select private.is_admin()));
create policy guardians_admin_delete on public.guardians
  for delete to authenticated using ((select private.is_admin()));

-- invites: hanya admin. Penerima memakai invite_preview dan claim_invite.
create policy invites_admin_select on public.invites
  for select to authenticated using ((select private.is_admin()));
create policy invites_admin_insert on public.invites
  for insert to authenticated with check ((select private.is_admin()));
create policy invites_admin_update on public.invites
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy invites_admin_delete on public.invites
  for delete to authenticated using ((select private.is_admin()));

create policy invite_students_admin_select on public.invite_students
  for select to authenticated using ((select private.is_admin()));
create policy invite_students_admin_insert on public.invite_students
  for insert to authenticated with check ((select private.is_admin()));
create policy invite_students_admin_delete on public.invite_students
  for delete to authenticated using ((select private.is_admin()));

-- enrollments
create policy enrollments_select_staff_or_guardian on public.enrollments
  for select to authenticated
  using ((select private.is_staff()) or private.is_guardian_of(student_id));
create policy enrollments_admin_insert on public.enrollments
  for insert to authenticated with check ((select private.is_admin()));
create policy enrollments_admin_update on public.enrollments
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy enrollments_admin_delete on public.enrollments
  for delete to authenticated using ((select private.is_admin()));

-- bookings: dibaca staf atau wali. Perubahan oleh orang tua dan coach nanti
-- lewat fungsi database, bukan tulis langsung.
create policy bookings_select_staff_or_guardian on public.bookings
  for select to authenticated
  using ((select private.is_staff()) or private.is_guardian_of(student_id));
create policy bookings_admin_insert on public.bookings
  for insert to authenticated with check ((select private.is_admin()));
create policy bookings_admin_update on public.bookings
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy bookings_admin_delete on public.bookings
  for delete to authenticated using ((select private.is_admin()));

-- reschedule_requests
create policy reschedule_select_admin_or_guardian on public.reschedule_requests
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1 from public.bookings b
      where b.id = from_booking_id and private.is_guardian_of(b.student_id)
    )
  );
create policy reschedule_admin_insert on public.reschedule_requests
  for insert to authenticated with check ((select private.is_admin()));
create policy reschedule_admin_update on public.reschedule_requests
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy reschedule_admin_delete on public.reschedule_requests
  for delete to authenticated using ((select private.is_admin()));

-- payments
create policy payments_select_admin_or_guardian on public.payments
  for select to authenticated
  using ((select private.is_admin()) or private.is_guardian_of(student_id));
create policy payments_admin_insert on public.payments
  for insert to authenticated with check ((select private.is_admin()));
create policy payments_admin_update on public.payments
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy payments_admin_delete on public.payments
  for delete to authenticated using ((select private.is_admin()));
