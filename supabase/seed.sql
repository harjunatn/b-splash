-- Data contoh untuk development dan demo: coach, murid, slot, dan pendaftaran.
-- Aman dijalankan berulang (ID tetap + on conflict do nothing).
-- JANGAN dijalankan di database yang berisi data nyata.

-- 10 coach: 5 laki-laki, 5 perempuan.
insert into public.coaches (id, name, gender)
select md5('bsplash:coach:' || v.name)::uuid, v.name, v.gender::public.gender
from (values
  ('Coach Fajar', 'male'),
  ('Coach Rizky', 'male'),
  ('Coach Dimas', 'male'),
  ('Coach Ilham', 'male'),
  ('Coach Yusuf', 'male'),
  ('Coach Aisyah', 'female'),
  ('Coach Nabila', 'female'),
  ('Coach Salma', 'female'),
  ('Coach Zahra', 'female'),
  ('Coach Hana', 'female')
) as v(name, gender)
on conflict (id) do nothing;

-- 32 murid: 16 laki-laki, 16 perempuan.
insert into public.students (id, name, gender)
select md5('bsplash:student:' || v.name)::uuid, v.name, v.gender::public.gender
from (values
  ('Ahmad', 'male'), ('Bilal', 'male'), ('Daffa', 'male'), ('Fathan', 'male'),
  ('Ghazi', 'male'), ('Hafiz', 'male'), ('Ibrahim', 'male'), ('Khalid', 'male'),
  ('Malik', 'male'), ('Naufal', 'male'), ('Omar', 'male'), ('Rafa', 'male'),
  ('Syamil', 'male'), ('Umar', 'male'), ('Yahya', 'male'), ('Zaki', 'male'),
  ('Alya', 'female'), ('Balqis', 'female'), ('Dinda', 'female'), ('Fatimah', 'female'),
  ('Hafsah', 'female'), ('Inara', 'female'), ('Jihan', 'female'), ('Khadijah', 'female'),
  ('Laila', 'female'), ('Maryam', 'female'), ('Nadia', 'female'), ('Qonita', 'female'),
  ('Raisa', 'female'), ('Safiya', 'female'), ('Tsabita', 'female'), ('Zahira', 'female')
) as v(name, gender)
on conflict (id) do nothing;

-- Tiap coach punya 3 slot mingguan: Sabtu 08.00, Sabtu 09.00, Minggu 08.00.
-- Satu sesi berlangsung satu jam dan selalu mulai tepat di jam.
insert into public.slots (coach_id, day_of_week, start_time)
select c.id, s.day_of_week, s.start_time
from public.coaches c
cross join (values
  (6, time '08:00'),
  (6, time '09:00'),
  (0, time '08:00')
) as s(day_of_week, start_time)
where c.id in (
  select md5('bsplash:coach:' || n)::uuid
  from unnest(array[
    'Coach Fajar', 'Coach Rizky', 'Coach Dimas', 'Coach Ilham', 'Coach Yusuf',
    'Coach Aisyah', 'Coach Nabila', 'Coach Salma', 'Coach Zahra', 'Coach Hana'
  ]) as n
)
on conflict (coach_id, day_of_week, start_time) do nothing;

-- Murid dibagi ke 4 slot Sabtu 08.00 per gender. Slot pertama sengaja penuh
-- (5 anak) supaya ada contoh slot tanpa kursi kosong.
with ranked_students as (
  select
    s.id,
    s.gender,
    row_number() over (partition by s.gender order by s.name) as rn
  from public.students s
  where s.id in (select md5('bsplash:student:' || n)::uuid from unnest(array[
    'Ahmad', 'Bilal', 'Daffa', 'Fathan', 'Ghazi', 'Hafiz', 'Ibrahim', 'Khalid',
    'Malik', 'Naufal', 'Omar', 'Rafa', 'Syamil', 'Umar', 'Yahya', 'Zaki',
    'Alya', 'Balqis', 'Dinda', 'Fatimah', 'Hafsah', 'Inara', 'Jihan', 'Khadijah',
    'Laila', 'Maryam', 'Nadia', 'Qonita', 'Raisa', 'Safiya', 'Tsabita', 'Zahira'
  ]) as n)
),
ranked_slots as (
  select
    sl.id,
    c.gender,
    row_number() over (partition by c.gender order by c.name) as rn
  from public.slots sl
  join public.coaches c on c.id = sl.coach_id
  where sl.day_of_week = 6 and sl.start_time = time '08:00'
)
insert into public.enrollments (id, student_id, slot_id, start_date)
select
  md5('bsplash:enrollment:' || st.id::text)::uuid,
  st.id,
  sl.id,
  date '2026-11-01'
from ranked_students st
join ranked_slots sl
  on sl.gender = st.gender
  and sl.rn = case
    when st.rn <= 5 then 1
    when st.rn <= 9 then 2
    when st.rn <= 13 then 3
    else 4
  end
-- Murid yang sudah punya slot tetap dilewati. ID pendaftarannya bisa berbeda
-- dari ID seed kalau slotnya pernah dipindah lewat aplikasi.
where not exists (
  select 1 from public.enrollments e
  where e.student_id = st.id and e.end_date is null
)
on conflict (id) do nothing;

-- Satu event contoh untuk banner. Tanggalnya selalu tiga minggu dari hari
-- seed dijalankan, supaya banner tetap tampil saat demo.
insert into public.events (id, title, body, starts_on, show_until, link_url, link_label)
values (
  md5('bsplash:event:lomba')::uuid,
  'Lomba Renang Antar Murid',
  E'Lomba persahabatan untuk semua murid B-Splash.\n\nKategori: gaya bebas 25 meter dan estafet.\nBiaya: gratis untuk murid aktif.\nPendaftaran lewat admin paling lambat seminggu sebelum lomba.',
  (now() at time zone 'Asia/Jakarta')::date + 21,
  (now() at time zone 'Asia/Jakarta')::date + 21,
  null,
  null
)
on conflict (id) do update
  set starts_on = excluded.starts_on,
      show_until = excluded.show_until;

-- Rekening contoh untuk demo, hanya kalau admin belum mengisinya. Rekening
-- asli B-Splash sengaja tidak ditulis di sini: admin mengisinya sendiri dari
-- menu Pendaftaran.
update public.registration_settings
set bank_account = 'Bank Contoh 000-000-0000 a.n. Contoh (ganti di menu Pendaftaran)'
where bank_account = '';
