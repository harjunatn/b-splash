-- B-Splash: saat mendaftar, peserta memilih hari dan jam saja. Coach
-- ditentukan admin sesuai jadwal yang masih tersedia, dan bisa diganti nanti
-- dari menu Murid.
--
-- Sebelumnya pendaftaran menyimpan satu slot (yang sudah termasuk coach).
-- Sekarang yang disimpan adalah hari dan jam yang diinginkan.

alter table public.registrations
  drop column preferred_slot_id,
  add column preferred_day_of_week smallint,
  add column preferred_start_time time,
  add constraint registrations_preferred_day_range check (
    preferred_day_of_week is null or preferred_day_of_week between 0 and 6
  ),
  -- Hari dan jam diisi berpasangan, atau dua-duanya kosong.
  add constraint registrations_preferred_pair check (
    (preferred_day_of_week is null) = (preferred_start_time is null)
  );

drop function public.submit_registration(
  text, text, text, text, public.gender, text, text, uuid, text, text,
  date, text, uuid, text, text, text, text, text
);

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
  p_preferred_day smallint default null,
  p_preferred_time time default null,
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
  v_day smallint := p_preferred_day;
  v_time time := p_preferred_time;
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
    or (v_day is null) <> (v_time is null)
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

  -- Hari dan jam hanya berlaku untuk paket grup. Paket lain dijadwalkan admin.
  if not v_picks_slot then
    v_day := null;
    v_time := null;
  end if;

  -- Harus ada slot aktif di hari dan jam itu. Coach-nya ditentukan admin.
  if v_day is not null and not exists (
    select 1
    from public.slots sl
    join public.coaches c on c.id = sl.coach_id
    where sl.day_of_week = v_day
      and sl.start_time = v_time
      and sl.active
      and c.active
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
    package_id, preferred_day_of_week, preferred_start_time, schedule_request,
    goal, water_experience, special_needs, note,
    payment_proof_path, photo_path
  )
  values (
    v_uid, v_parent_name, v_phone, v_address,
    v_child_name, p_child_gender, p_birth_date, v_age_group, v_occupation, v_jersey,
    p_package_id, v_day, v_time, v_schedule,
    v_goal, v_water, v_needs, v_note,
    p_payment_proof_path, p_photo_path
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_registration(
  text, text, text, text, public.gender, text, text, uuid, text, text,
  date, text, smallint, time, text, text, text, text, text
) from public, anon;
grant execute on function public.submit_registration(
  text, text, text, text, public.gender, text, text, uuid, text, text,
  date, text, smallint, time, text, text, text, text, text
) to authenticated;
