-- B-Splash: mengganti slot (atau coach) murid yang belum mulai les tidak boleh
-- memajukan tanggal mulainya.
--
-- Murid yang baru disetujui pendaftarannya biasanya mulai awal bulan depan.
-- Kalau admin mengganti coach-nya sebelum tanggal itu, slot barunya tetap
-- mulai di tanggal yang sama, bukan hari ini.

create or replace function public.set_student_slot(p_student_id uuid, p_slot_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_start date;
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

  -- Tanggal mulai yang masih di depan dipertahankan untuk slot barunya.
  select coalesce(max(e.start_date), v_today) into v_start
  from public.enrollments e
  where e.student_id = p_student_id
    and e.end_date is null
    and e.start_date > v_today;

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
    values (p_student_id, p_slot_id, v_start);
  end if;
end;
$$;
