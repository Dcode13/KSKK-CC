-- Operator OPD adalah Tim Penyusun Renja perangkat daerahnya. Kepala PD membentuk tim (langkah 3)
-- dan menetapkan Rancangan Awal Renja PD (langkah 4) yang disusun dan diajukan operator PD yang sama.
-- Role 'Tim Penyusun Renja' tetap tersedia untuk anggota tim tambahan di luar operator; akun itu
-- hanya menyusun Rancangan Awal dan tidak mengubah data operasional.

create or replace function private.has_stage_role(code text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and (
    p.role = 'Admin KSKK'
    or (code = 'BUPATI' and p.role = 'Pimpinan Daerah')
    or (code = 'SEKDA' and p.role = 'Sekretaris Daerah')
    or (code = 'TIM' and p.role = 'Tim Pengendali KSKK')
    or (code = 'TIM_RENJA' and p.role in ('Operator OPD', 'Tim Penyusun Renja') and p."opdId" = opd_id)
    or (code = 'BAPPEDA' and p.role = 'Bappeda')
    or (code = 'BPKAD' and p.role = 'BPKAD/TAPD')
    or (code = 'APIP' and p.role = 'Inspektorat/APIP')
    or (code = 'OPD' and p.role in ('Kepala OPD', 'Operator OPD') and p."opdId" = opd_id)
    or (code = 'KEPALA_OPD' and p.role = 'Kepala OPD' and p."opdId" = opd_id)))
$$;

update public.stages
   set "dueNote" = 'Disusun dan diajukan Tim Penyusun Renja PD (operator PD) berpedoman pada Renstra PD, lalu ditetapkan Kepala PD'
 where id = 'rancangan-renja-pd';
