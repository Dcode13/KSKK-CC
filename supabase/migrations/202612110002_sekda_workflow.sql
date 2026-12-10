-- Sekretaris Daerah dalam alur kerja KSKK (PRD-WORKFLOW, kalender Feb N-1: "SOP RKPD & Renja · Sekda").
-- Sekda membaca seluruh perangkat daerah, tidak mengubah data operasional, dan menetapkan
-- SOP penyusunan RKPD dan Renja PD yang disusun sekretariat Tim Pengendali KSKK di Setda.

-- 1. Hak baca lintas OPD.
create or replace function private.can_read_opd(opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and
    (role in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah', 'Sekretaris Daerah', 'Inspektorat/APIP', 'Bappeda', 'BPKAD/TAPD')
     or "opdId" = opd_id))
$$;

-- 2. Kode peran tahapan SEKDA.
alter table public.stages
  drop constraint stages_author_check,
  drop constraint stages_verifier_check,
  drop constraint stages_approver_check,
  add constraint stages_author_check check (author in ('BUPATI','SEKDA','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  add constraint stages_verifier_check check (verifier in ('BUPATI','SEKDA','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  add constraint stages_approver_check check (approver in ('BUPATI','SEKDA','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD'));

create or replace function private.has_stage_role(code text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and (
    p.role = 'Admin KSKK'
    or (code = 'BUPATI' and p.role = 'Pimpinan Daerah')
    or (code = 'SEKDA' and p.role = 'Sekretaris Daerah')
    or (code = 'TIM' and p.role = 'Tim Pengendali KSKK')
    or (code = 'BAPPEDA' and p.role = 'Bappeda')
    or (code = 'BPKAD' and p.role = 'BPKAD/TAPD')
    or (code = 'APIP' and p.role = 'Inspektorat/APIP')
    or (code = 'OPD' and p.role in ('Kepala OPD', 'Operator OPD') and p."opdId" = opd_id)
    or (code = 'KEPALA_OPD' and p.role = 'Kepala OPD' and p."opdId" = opd_id)))
$$;

-- 3. SOP penyusunan RKPD dan Renja PD: disusun Tim Pengendali (sekretariat di Setda), ditetapkan Sekda.
update public.stages
   set approver = 'SEKDA',
       "dueNote" = case when "dueNote" = '' then 'Disusun sekretariat Tim Pengendali di Setda, ditetapkan Sekretaris Daerah' else "dueNote" end
 where id = 'sop-rkpd-renja';
