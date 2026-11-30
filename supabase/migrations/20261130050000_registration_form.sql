-- B-Splash: pendaftaran mengikuti form asli B-Splash (kelas reguler, usia di
-- atas 5 tahun).
--
--   1. Paket les: Classic, Privat, dan Prestasi, dengan harga per bulan.
--   2. Pengaturan pendaftaran: biaya pendaftaran awal, rekening, catatan, dan
--      link grup WhatsApp. Semuanya bisa diubah admin.
--   3. Isian pendaftaran selengkap form asli, termasuk bukti transfer dan foto
--      peserta yang disimpan di bucket privat.
--   4. Persetujuan admin sekarang menentukan tanggal mulai les (les dimulai
--      tiap awal bulan) dan bisa langsung menandai lunas bulan pertama.

-- ---------------------------------------------------------------------------
-- 1. Paket les
-- ---------------------------------------------------------------------------

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  -- Harga per bulan dalam rupiah.
  price integer not null,
  description text not null default '',
  -- true: peserta memilih slot mingguan (grup). false: jadwalnya diatur admin,
  -- misalnya Privat yang waktunya bebas dan Prestasi yang 3x seminggu.
  picks_slot boolean not null default true,
  sort_order smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint packages_code_format check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  constraint packages_name_length check (char_length(btrim(name)) between 2 and 40),
  constraint packages_price_range check (price between 0 and 100000000),
  constraint packages_description_length check (char_length(description) <= 500)
);

-- Isi awal dari form pendaftaran B-Splash. Harga dan keterangannya bisa
-- diubah admin dari menu Pendaftaran.
insert into public.packages (code, name, price, description, picks_slot, sort_order)
values
  (
    'classic', 'Paket Classic', 600000,
    E'Semi privat grup, maksimal 5 peserta.\nLatihan 1 jam, 1x seminggu.',
    true, 1
  ),
  (
    'privat', 'Paket Privat', 1400000,
    E'1 peserta 1 pelatih.\nBebas menentukan waktu.',
    false, 2
  ),
  (
    'prestasi', 'Paket Prestasi', 1200000,
    E'Untuk yang sudah menguasai 4 gaya.\n3x pertemuan dalam 1 minggu: Rabu, Kamis, dan Sabtu 16.30–18.00.',
    false, 3
  );

-- Daftar paket dan harganya terbuka, sama seperti di form pendaftaran lama.
grant select on table public.packages to anon, authenticated;
grant insert, update, delete on table public.packages to authenticated;
grant all on table public.packages to service_role;

alter table public.packages enable row level security;

create policy packages_select_active on public.packages
  for select to anon, authenticated using (active);
create policy packages_admin_select on public.packages
  for select to authenticated using ((select private.is_admin()));
create policy packages_admin_insert on public.packages
  for insert to authenticated with check ((select private.is_admin()));
create policy packages_admin_update on public.packages
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy packages_admin_delete on public.packages
  for delete to authenticated using ((select private.is_admin()));

-- Paket yang diikuti murid, diisi saat pendaftarannya disetujui.
alter table public.students
  add column package_id uuid references public.packages (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 2. Pengaturan pendaftaran
-- ---------------------------------------------------------------------------

-- Selalu tepat satu baris.
create table public.registration_settings (
  id boolean primary key default true,
  registration_fee integer not null default 0,
  -- Rekening tujuan transfer, ditulis bebas: "BNI 123 a.n. Nama".
  bank_account text not null default '',
  notes text not null default '',
  whatsapp_group_url text,
  jersey_chart_url text,
  updated_at timestamptz not null default now(),
  constraint registration_settings_single_row check (id),
  constraint registration_settings_fee_range check (
    registration_fee between 0 and 100000000
  ),
  constraint registration_settings_bank_length check (char_length(bank_account) <= 200),
  constraint registration_settings_notes_length check (char_length(notes) <= 2000),
  constraint registration_settings_group_https check (
    whatsapp_group_url is null or whatsapp_group_url ~ '^https://[^[:space:]]+$'
  ),
  constraint registration_settings_chart_https check (
    jersey_chart_url is null or jersey_chart_url ~ '^https://[^[:space:]]+$'
  )
);

create trigger registration_settings_set_updated_at
  before update on public.registration_settings
  for each row execute function private.set_updated_at();

-- Rekening sengaja dikosongkan: diisi admin sendiri, tidak ditanam di kode.
insert into public.registration_settings (registration_fee, notes)
values (
  150000,
  E'Pembayaran sudah termasuk tiket masuk peserta (Rp52.000), belum termasuk pendamping yang ikut berenang. Tiket pendamping yang ikut berenang Rp32.000 per orang.\nBebas bermain di kolam Water Play sebelum atau setelah les.\nAlat penunjang les disediakan.\nLes dimulai tiap awal bulan.'
);

-- Pengunjung yang belum login hanya melihat biaya dan catatan. Rekening dan
-- link grup baru terlihat setelah login.
grant select (id, registration_fee, notes, jersey_chart_url)
  on table public.registration_settings to anon;
grant select, update on table public.registration_settings to authenticated;
grant all on table public.registration_settings to service_role;

alter table public.registration_settings enable row level security;

create policy registration_settings_select_all on public.registration_settings
  for select to anon, authenticated using (true);
create policy registration_settings_admin_update on public.registration_settings
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 3. Isian pendaftaran dan berkasnya
-- ---------------------------------------------------------------------------

alter table public.registrations
  add column package_id uuid references public.packages (id) on delete set null,
  add column parent_address text,
  add column birth_date date,
  add column age_group text,
  add column occupation text,
  add column jersey_size text,
  -- Jadwal yang diinginkan untuk paket yang tidak memilih slot.
  add column schedule_request text,
  add column goal text,
  add column water_experience text,
  add column special_needs text,
  -- Nama berkas di bucket `registration-files`.
  add column payment_proof_path text,
  add column photo_path text;

-- Bukti transfer dan foto peserta. Bucket privat: berkas hanya bisa dibuka
-- pengunggahnya dan admin. Tiap akun punya foldernya sendiri (<id akun>/...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'registration-files', 'registration-files', false, 5242880,
  array['image/jpeg', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Jumlah berkas pendaftaran milik akun yang sedang login. Dipakai policy
-- unggah supaya satu akun tidak bisa memenuhi penyimpanan.
create function private.own_registration_file_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from storage.objects o
  where o.bucket_id = 'registration-files'
    and (storage.foldername(o.name))[1] = (select auth.uid())::text;
$$;

create policy registration_files_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'registration-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.own_registration_file_count()) < 20
  );
create policy registration_files_owner_or_admin_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'registration-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );
create policy registration_files_owner_or_admin_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'registration-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );

-- Mengajukan pendaftaran satu peserta. Isian mengikuti form asli B-Splash.
-- Daftar parameternya berubah, jadi fungsi lama dibuang dulu.
drop function public.submit_registration(text, text, text, public.gender, uuid, text);

create function public.submit_registration(
  p_parent_name text,
  p_parent_phone text,
  p_parent_address text,
  p_child_name text,
  p_child_gender public.gender,
  p_age_group text,
  p_occupation text,
  p_package_id uuid,
  p_payment_proof_path text,
  p_photo_path text,
  p_birth_date date default null,
  p_jersey_size text default null,
  p_preferred_slot_id uuid default null,
  p_schedule_request text default null,
  p_goal text default null,
  p_water_experience text default null,
  p_special_needs text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := private.today();
  v_role public.user_role;
  v_picks_slot boolean;
  v_parent_name text := btrim(coalesce(p_parent_name, ''));
  v_address text := btrim(coalesce(p_parent_address, ''));
  v_child_name text := btrim(coalesce(p_child_name, ''));
  v_age_group text := btrim(coalesce(p_age_group, ''));
  v_occupation text := btrim(coalesce(p_occupation, ''));
  v_phone text := regexp_replace(coalesce(p_parent_phone, ''), '[^0-9]', '', 'g');
  v_jersey text := nullif(btrim(coalesce(p_jersey_size, '')), '');
  v_schedule text := nullif(btrim(coalesce(p_schedule_request, '')), '');
  v_goal text := nullif(btrim(coalesce(p_goal, '')), '');
  v_water text := nullif(btrim(coalesce(p_water_experience, '')), '');
  v_needs text := nullif(btrim(coalesce(p_special_needs, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_slot_id uuid := p_preferred_slot_id;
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
      using hint = 'Akun admin dan coach tidak bisa mendaftarkan peserta.';
  end if;

  -- Nomor disimpan dalam format internasional supaya bisa dipakai di wa.me.
  if v_phone like '0%' then
    v_phone := '62' || substr(v_phone, 2);
  end if;

  if char_length(v_parent_name) not between 2 and 80
    or char_length(v_address) not between 5 and 200
    or char_length(v_child_name) not between 2 and 80
    or p_child_gender is null
    or char_length(v_age_group) not between 2 and 40
    or char_length(v_occupation) not between 2 and 80
    or v_phone !~ '^[1-9][0-9]{8,14}$'
    or char_length(coalesce(v_jersey, '')) > 40
    or char_length(coalesce(v_schedule, '')) > 200
    or char_length(coalesce(v_goal, '')) > 200
    or char_length(coalesce(v_water, '')) > 200
    or char_length(coalesce(v_needs, '')) > 200
    or char_length(coalesce(v_note, '')) > 500
    or (
      p_birth_date is not null
      and (p_birth_date > v_today or p_birth_date < v_today - 36525)
    )
  then
    raise exception 'invalid_input';
  end if;

  select pk.picks_slot into v_picks_slot
  from public.packages pk
  where pk.id = p_package_id and pk.active;

  if not found then
    raise exception 'package_not_available';
  end if;

  -- Slot hanya berlaku untuk paket grup. Paket lain dijadwalkan admin.
  if not v_picks_slot then
    v_slot_id := null;
  end if;

  if v_slot_id is not null and not exists (
    select 1
    from public.slots sl
    join public.coaches c on c.id = sl.coach_id
    where sl.id = v_slot_id and sl.active and c.active
  ) then
    raise exception 'slot_not_available';
  end if;

  -- Kedua berkas harus berada di folder akun ini dan benar-benar sudah
  -- terunggah. Foto selalu JPEG, bukti transfer boleh JPEG atau PDF.
  if p_photo_path is null
    or p_payment_proof_path is null
    or p_photo_path = p_payment_proof_path
    or p_photo_path !~ ('^' || v_uid::text || '/[0-9a-f-]{36}\.jpg$')
    or p_payment_proof_path !~ ('^' || v_uid::text || '/[0-9a-f-]{36}\.(jpg|pdf)$')
    or (
      select count(*) from storage.objects o
      where o.bucket_id = 'registration-files'
        and o.name in (p_photo_path, p_payment_proof_path)
    ) <> 2
  then
    raise exception 'file_missing';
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
    profile_id, parent_name, parent_phone, parent_address,
    child_name, child_gender, birth_date, age_group, occupation, jersey_size,
    package_id, preferred_slot_id, schedule_request,
    goal, water_experience, special_needs, note,
    payment_proof_path, photo_path
  )
  values (
    v_uid, v_parent_name, v_phone, v_address,
    v_child_name, p_child_gender, p_birth_date, v_age_group, v_occupation, v_jersey,
    p_package_id, v_slot_id, v_schedule,
    v_goal, v_water, v_needs, v_note,
    p_payment_proof_path, p_photo_path
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Persetujuan: tanggal mulai dan pembayaran bulan pertama
-- ---------------------------------------------------------------------------

drop function public.approve_registration(uuid, uuid);

-- Menyetujui pendaftaran sebagai murid baru. `p_start_date` adalah tanggal
-- mulai slot tetapnya (kosong berarti hari ini). Les B-Splash dimulai tiap
-- awal bulan, jadi halaman admin biasanya mengirim tanggal 1 bulan depan.
-- `p_mark_paid` menandai lunas untuk bulan mulai, dipakai kalau bukti
-- transfernya sudah dicek.
create function public.approve_registration(
  p_registration_id uuid,
  p_slot_id uuid default null,
  p_start_date date default null,
  p_mark_paid boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_start date := coalesce(p_start_date, private.today());
  v_registration public.registrations%rowtype;
  v_student_id uuid;
begin
  v_registration := private.lock_pending_registration(p_registration_id);

  if v_start < v_today or v_start > v_today + 62 then
    raise exception 'invalid_start_date';
  end if;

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

  insert into public.students (name, gender, package_id)
  values (
    v_registration.child_name,
    v_registration.child_gender,
    v_registration.package_id
  )
  returning id into v_student_id;

  insert into public.guardians (profile_id, student_id)
  values (v_registration.profile_id, v_student_id);

  if p_slot_id is not null then
    insert into public.enrollments (student_id, slot_id, start_date)
    values (v_student_id, p_slot_id, v_start);
  end if;

  if p_mark_paid then
    insert into public.payments (student_id, period, status, paid_at, marked_by, note)
    values (
      v_student_id,
      date_trunc('month', v_start)::date,
      'paid',
      now(),
      (select auth.uid()),
      'Dari pendaftaran'
    );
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

revoke all on function public.submit_registration(
  text, text, text, text, public.gender, text, text, uuid, text, text,
  date, text, uuid, text, text, text, text, text
) from public, anon;
revoke all on function public.approve_registration(uuid, uuid, date, boolean) from public, anon;

grant execute on function public.submit_registration(
  text, text, text, text, public.gender, text, text, uuid, text, text,
  date, text, uuid, text, text, text, text, text
) to authenticated;
grant execute on function public.approve_registration(uuid, uuid, date, boolean) to authenticated;

-- Fungsi bantu di skema private: hanya yang dipakai policy yang dibuka.
revoke all on all functions in schema private from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_guardian_of(uuid) to authenticated;
grant execute on function private.today() to authenticated;
grant execute on function private.own_registration_file_count() to authenticated;
