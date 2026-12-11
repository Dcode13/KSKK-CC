-- Tim Penyusun Renja PD (pedoman Bab II 2.5). Kepala PD membentuk tim melalui SK Tim (langkah 3);
-- tim menyusun Rancangan Awal Renja PD berpedoman pada Renstra PD (langkah 4) dan mengajukannya
-- kepada Kepala PD untuk ditetapkan. Akun tim terikat pada satu perangkat daerah: membaca data
-- PD-nya sendiri, tidak mengubah data operasional (kegiatan, PBJ, LHP, Laporan KSKK PD), dan
-- hanya menyusun dokumen tahapan yang penyusunnya Tim Penyusun Renja.

-- 1. Akun Tim Penyusun yang aktif wajib terikat pada satu perangkat daerah, seperti akun Kepala/Operator OPD.
do $$ declare c text; begin
  for c in select conname from pg_catalog.pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c'
    and pg_catalog.pg_get_constraintdef(oid) like '%Operator OPD%' loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end $$;
alter table public.profiles add constraint profiles_opd_required
  check (not active or role not in ('Kepala OPD', 'Operator OPD', 'Tim Penyusun Renja') or "opdId" is not null);

-- 2. Kode peran tahapan TIM_RENJA: akun Tim Penyusun Renja pada perangkat daerah yang sama.
alter table public.stages
  drop constraint stages_author_check,
  drop constraint stages_verifier_check,
  drop constraint stages_approver_check,
  add constraint stages_author_check check (author in ('BUPATI','SEKDA','TIM','TIM_RENJA','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  add constraint stages_verifier_check check (verifier in ('BUPATI','SEKDA','TIM','TIM_RENJA','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  add constraint stages_approver_check check (approver in ('BUPATI','SEKDA','TIM','TIM_RENJA','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD'));

create or replace function private.has_stage_role(code text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and (
    p.role = 'Admin KSKK'
    or (code = 'BUPATI' and p.role = 'Pimpinan Daerah')
    or (code = 'SEKDA' and p.role = 'Sekretaris Daerah')
    or (code = 'TIM' and p.role = 'Tim Pengendali KSKK')
    or (code = 'TIM_RENJA' and p.role = 'Tim Penyusun Renja' and p."opdId" = opd_id)
    or (code = 'BAPPEDA' and p.role = 'Bappeda')
    or (code = 'BPKAD' and p.role = 'BPKAD/TAPD')
    or (code = 'APIP' and p.role = 'Inspektorat/APIP')
    or (code = 'OPD' and p.role in ('Kepala OPD', 'Operator OPD') and p."opdId" = opd_id)
    or (code = 'KEPALA_OPD' and p.role = 'Kepala OPD' and p."opdId" = opd_id)))
$$;

-- 3. Rancangan Awal Renja PD disusun Tim Penyusun Renja PD dan ditetapkan Kepala PD.
--    Gerbangnya tetap SK Tim Penyusun: tim baru dapat menyusun setelah SK-nya ditetapkan.
update public.stages
   set author = 'TIM_RENJA',
       "dueNote" = 'Disusun Tim Penyusun Renja PD berpedoman pada Renstra PD, lalu ditetapkan Kepala PD'
 where id = 'rancangan-renja-pd';
