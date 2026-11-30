-- B-Splash: info event (banner) dan pendaftaran murid baru.
--
--   1. Event: admin memasang info seperti lomba renang. Orang tua dan coach
--      melihatnya sebagai banner sampai tanggal "tampil sampai" lewat.
--   2. Pendaftaran murid baru: pengganti Google Form. Pendaftar login dulu,
--      mengisi data anak, lalu admin menyetujui, menghubungkan ke murid yang
--      sudah ada, atau menolak. Data murid baru dibuat saat disetujui.

-- ---------------------------------------------------------------------------
-- 1. Event
-- ---------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  starts_on date,
  ends_on date,
  -- Banner tampil sampai tanggal ini (WIB), lalu hilang sendiri.
  show_until date not null,
  link_url text,
  link_label text,
  -- Nama file di bucket `event-images`. Ukurannya disimpan supaya halaman
  -- sudah menyediakan tempat sebelum gambarnya selesai dimuat.
  image_path text,
  image_width integer,
  image_height integer,
  published boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_title_length check (char_length(btrim(title)) between 2 and 80),
  constraint events_body_length check (char_length(body) <= 2000),
  constraint events_dates_in_order check (
    ends_on is null or (starts_on is not null and ends_on >= starts_on)
  ),
  -- Hanya https, supaya link tidak bisa berisi skema seperti javascript:.
  constraint events_link_https check (
    link_url is null or link_url ~ '^https://[^[:space:]]+$'
  ),
  constraint events_link_label_length check (
    link_label is null or char_length(link_label) between 1 and 30
  ),
  constraint events_image_complete check (
    (image_path is null and image_width is null and image_height is null)
    or (
      image_path ~ '^[0-9a-f-]{36}\.jpg$'
      and image_width between 1 and 5000
      and image_height between 1 and 5000
    )
  )
);
create index events_visible_idx on public.events (show_until) where published;

create trigger events_set_updated_at before update on public.events
  for each row execute function private.set_updated_at();

grant select, insert, update, delete on table public.events to authenticated;
grant all on table public.events to service_role;

alter table public.events enable row level security;

-- Semua yang login melihat event yang sedang tampil. Admin melihat semuanya.
create policy events_select_visible_or_admin on public.events
  for select to authenticated
  using (
    (published and show_until >= (select private.today()))
    or (select private.is_admin())
  );
create policy events_admin_insert on public.events
  for insert to authenticated with check ((select private.is_admin()));
create policy events_admin_update on public.events
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy events_admin_delete on public.events
  for delete to authenticated using ((select private.is_admin()));

-- Gambar event. Bucket publik: gambarnya dibuka lewat alamat yang tidak bisa
-- ditebak, sedangkan unggah, ganti, dan hapus hanya untuk admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy event_images_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'event-images' and (select private.is_admin()));
create policy event_images_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'event-images' and (select private.is_admin()));
create policy event_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'event-images' and (select private.is_admin()))
  with check (bucket_id = 'event-images' and (select private.is_admin()));
create policy event_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'event-images' and (select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 2. Pendaftaran murid baru
-- ---------------------------------------------------------------------------

create type public.registration_status as enum (
  'pending',    -- menunggu keputusan admin
  'approved',   -- disetujui, atau dihubungkan ke murid yang sudah ada
  'rejected',
  'withdrawn'   -- dibatalkan pendaftarnya sendiri
);

-- Satu baris per anak yang didaftarkan. Data murid baru dibuat saat disetujui,
-- jadi pendaftaran iseng tidak mengotori daftar murid.
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  parent_name text not null,
  parent_phone text not null,
  child_name text not null,
  child_gender public.gender not null,
  -- Jadwal yang diinginkan pendaftar. Keputusan akhirnya di tangan admin.
  preferred_slot_id uuid references public.slots (id) on delete set null,
  note text,
  status public.registration_status not null default 'pending',
  -- Murid hasil persetujuan: baru dibuat, atau murid lama yang dihubungkan.
  student_id uuid references public.students (id) on delete set null,
  linked_existing boolean not null default false,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create index registrations_profile_id_idx on public.registrations (profile_id);
create index registrations_pending_idx
  on public.registrations (created_at) where status = 'pending';

-- Pendaftaran hanya ditulis lewat fungsi di bawah. Admin boleh menghapus baris.
grant select, delete on table public.registrations to authenticated;
grant all on table public.registrations to service_role;

alter table public.registrations enable row level security;

create policy registrations_select_own_or_admin on public.registrations
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_admin()));
create policy registrations_admin_delete on public.registrations
  for delete to authenticated using ((select private.is_admin()));

-- Slot yang bisa dipilih pendaftar beserta sisa kursinya. Pendaftar belum
-- boleh membaca tabel pendaftaran slot, jadi hitungannya dilakukan di sini.
create function public.slot_availability()
returns table (
  slot_id uuid,
  day_of_week smallint,
  start_time time,
  coach_name text,
  coach_gender public.gender,
  seats_left integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    sl.id,
    sl.day_of_week,
    sl.start_time,
    c.name,
    c.gender,
    greatest(
      sl.capacity - (
        select count(*)
        from public.enrollments e
        where e.slot_id = sl.id
          and (e.end_date is null or e.end_date >= private.today())
      ),
      0
    )::integer
  from public.slots sl
  join public.coaches c on c.id = sl.coach_id
  where sl.active
    and c.active
    and (select auth.uid()) is not null
  order by (sl.day_of_week + 6) % 7, sl.start_time, c.name;
$$;

-- Mengajukan pendaftaran untuk satu anak. Dipakai akun yang belum punya peran
-- dan orang tua yang mau mendaftarkan anak lain.
create function public.submit_registration(
  p_parent_name text,
  p_parent_phone text,
  p_child_name text,
  p_child_gender public.gender,
  p_preferred_slot_id uuid default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.user_role;
  v_parent_name text := btrim(coalesce(p_parent_name, ''));
  v_child_name text := btrim(coalesce(p_child_name, ''));
  v_phone text := regexp_replace(coalesce(p_parent_phone, ''), '[^0-9]', '', 'g');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- Baris profil dikunci supaya dua pengajuan bersamaan dari akun yang sama
  -- tidak sama-sama lolos dari batas di bawah.
  select p.role into v_role
  from public.profiles p
  where p.id = v_uid
  for update;

  if not found then
    raise exception 'profile_missing';
  end if;

  if v_role is not null and v_role <> 'parent' then
    raise exception 'role_conflict'
      using hint = 'Akun admin dan coach tidak bisa mendaftarkan murid.';
  end if;

  -- Nomor disimpan dalam format internasional supaya bisa dipakai di wa.me.
  if v_phone like '0%' then
    v_phone := '62' || substr(v_phone, 2);
  end if;

  if char_length(v_parent_name) not between 2 and 80
    or char_length(v_child_name) not between 2 and 80
    or p_child_gender is null
    or v_phone !~ '^[1-9][0-9]{8,14}$'
    or char_length(coalesce(v_note, '')) > 300
  then
    raise exception 'invalid_input';
  end if;

  if p_preferred_slot_id is not null and not exists (
    select 1
    from public.slots sl
    join public.coaches c on c.id = sl.coach_id
    where sl.id = p_preferred_slot_id and sl.active and c.active
  ) then
    raise exception 'slot_not_available';
  end if;

  if exists (
    select 1 from public.registrations r
    where r.profile_id = v_uid
      and r.status = 'pending'
      and lower(r.child_name) = lower(v_child_name)
  ) then
    raise exception 'duplicate_registration';
  end if;

  if (
    select count(*) from public.registrations r
    where r.profile_id = v_uid and r.status = 'pending'
  ) >= 5 then
    raise exception 'too_many_pending';
  end if;

  insert into public.registrations (
    profile_id, parent_name, parent_phone, child_name, child_gender,
    preferred_slot_id, note
  )
  values (
    v_uid, v_parent_name, v_phone, v_child_name, p_child_gender,
    p_preferred_slot_id, v_note
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Pendaftar membatalkan pendaftarannya selama belum diputuskan.
create function public.withdraw_registration(p_registration_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  update public.registrations r
  set status = 'withdrawn', decided_at = now()
  where r.id = p_registration_id
    and r.profile_id = v_uid
    and r.status = 'pending';

  if not found then
    raise exception 'registration_not_pending';
  end if;
end;
$$;

-- Menjadikan akun pendaftar sebagai orang tua. Nama dan nomor WA dari form
-- hanya dipakai kalau profilnya masih kosong.
create function private.promote_to_parent(
  p_profile_id uuid,
  p_name text,
  p_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  select p.role into v_role
  from public.profiles p
  where p.id = p_profile_id
  for update;

  if not found then
    raise exception 'profile_missing';
  end if;

  if v_role is not null and v_role <> 'parent' then
    raise exception 'role_conflict'
      using hint = 'Akun pendaftar sudah punya peran lain.';
  end if;

  update public.profiles p
  set role = 'parent',
      phone = coalesce(nullif(btrim(p.phone), ''), p_phone),
      full_name = case when btrim(p.full_name) = '' then p_name else p.full_name end
  where p.id = p_profile_id;
end;
$$;

-- Mengunci pendaftaran yang masih menunggu, khusus admin.
create function private.lock_pending_registration(p_registration_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations%rowtype;
begin
  if not private.is_admin() then
    raise exception 'not_allowed';
  end if;

  select * into v_registration
  from public.registrations r
  where r.id = p_registration_id
  for update;

  if not found then
    raise exception 'registration_not_found';
  end if;

  if v_registration.status <> 'pending' then
    raise exception 'registration_not_pending';
  end if;

  return v_registration;
end;
$$;

-- Menyetujui pendaftaran sebagai murid baru: membuat data murid, menghubungkan
-- akun pendaftar, dan (kalau slotnya dipilih) mendaftarkannya ke slot tetap.
-- Kalau slotnya penuh, semuanya batal dan pendaftaran tetap menunggu.
create function public.approve_registration(
  p_registration_id uuid,
  p_slot_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations%rowtype;
  v_student_id uuid;
begin
  v_registration := private.lock_pending_registration(p_registration_id);

  if p_slot_id is not null and not exists (
    select 1
    from public.slots sl
    join public.coaches c on c.id = sl.coach_id
    where sl.id = p_slot_id and sl.active and c.active
  ) then
    raise exception 'slot_not_available';
  end if;

  perform private.promote_to_parent(
    v_registration.profile_id,
    v_registration.parent_name,
    v_registration.parent_phone
  );

  insert into public.students (name, gender)
  values (v_registration.child_name, v_registration.child_gender)
  returning id into v_student_id;

  insert into public.guardians (profile_id, student_id)
  values (v_registration.profile_id, v_student_id);

  if p_slot_id is not null then
    insert into public.enrollments (student_id, slot_id, start_date)
    values (v_student_id, p_slot_id, private.today());
  end if;

  update public.registrations r
  set status = 'approved',
      student_id = v_student_id,
      decided_by = (select auth.uid()),
      decided_at = now()
  where r.id = v_registration.id;

  return v_student_id;
end;
$$;

-- Menghubungkan pendaftar ke murid yang sudah ada, supaya anak yang sudah
-- les tidak terdaftar dua kali.
create function public.link_registration(
  p_registration_id uuid,
  p_student_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations%rowtype;
begin
  v_registration := private.lock_pending_registration(p_registration_id);

  if not exists (select 1 from public.students s where s.id = p_student_id) then
    raise exception 'student_not_found';
  end if;

  perform private.promote_to_parent(
    v_registration.profile_id,
    v_registration.parent_name,
    v_registration.parent_phone
  );

  insert into public.guardians (profile_id, student_id)
  values (v_registration.profile_id, p_student_id)
  on conflict do nothing;

  update public.registrations r
  set status = 'approved',
      student_id = p_student_id,
      linked_existing = true,
      decided_by = (select auth.uid()),
      decided_at = now()
  where r.id = v_registration.id;
end;
$$;

create function public.reject_registration(
  p_registration_id uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations%rowtype;
begin
  v_registration := private.lock_pending_registration(p_registration_id);

  update public.registrations r
  set status = 'rejected',
      decision_note = nullif(left(btrim(coalesce(p_note, '')), 200), ''),
      decided_by = (select auth.uid()),
      decided_at = now()
  where r.id = v_registration.id;
end;
$$;

revoke all on function public.slot_availability() from public, anon;
revoke all on function public.submit_registration(text, text, text, public.gender, uuid, text) from public, anon;
revoke all on function public.withdraw_registration(uuid) from public, anon;
revoke all on function public.approve_registration(uuid, uuid) from public, anon;
revoke all on function public.link_registration(uuid, uuid) from public, anon;
revoke all on function public.reject_registration(uuid, text) from public, anon;

grant execute on function public.slot_availability() to authenticated;
grant execute on function public.submit_registration(text, text, text, public.gender, uuid, text) to authenticated;
grant execute on function public.withdraw_registration(uuid) to authenticated;
grant execute on function public.approve_registration(uuid, uuid) to authenticated;
grant execute on function public.link_registration(uuid, uuid) to authenticated;
grant execute on function public.reject_registration(uuid, text) to authenticated;

-- Fungsi bantu di skema private: hanya yang dipakai policy yang dibuka.
-- private.today() sekarang dipakai policy event, jadi ikut dibuka.
revoke all on all functions in schema private from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_guardian_of(uuid) to authenticated;
grant execute on function private.today() to authenticated;
