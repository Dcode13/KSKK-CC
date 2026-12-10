-- Workflow KSKK (PRD-WORKFLOW): kalender tahapan, gerbang tahapan, alur dokumen
-- berjenjang, mesin Early Warning, Laporan KSKK PD, serta penghargaan dan sanksi.
-- Seluruh aturan alur ditegakkan di database. Trigger penjaga hanya berlaku untuk
-- permintaan pengguna (role `authenticated`); seed, migrasi, dan fungsi sistem
-- (SECURITY DEFINER) berjalan dengan role lain dan tidak dibatasi aturan peran.

-- 1. Hak baca lintas OPD untuk Bappeda dan BPKAD/TAPD (verifikator perencanaan dan keuangan).
create or replace function private.can_read_opd(opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and
    (role in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah', 'Inspektorat/APIP', 'Bappeda', 'BPKAD/TAPD') or "opdId" = opd_id))
$$;

-- 2. Konfigurasi dipegang Tim Pengendali (PRD A6) dan Parameter EWS dapat diatur (PRD 6.2, A4).
alter table public.settings
  add column "ewsThresholds" numeric[] not null default '{5,10,20}',
  add column "warningDays" integer not null default 7,
  add column "criticalDays" integer not null default 2,
  add column "reportDueDay" integer not null default 10,
  add constraint settings_ews_thresholds check (cardinality("ewsThresholds") = 3 and array_ndims("ewsThresholds") = 1 and array_lower("ewsThresholds", 1) = 1
    and array_position("ewsThresholds", null) is null and "ewsThresholds"[1] > 0 and "ewsThresholds"[1] < "ewsThresholds"[2]
    and "ewsThresholds"[2] < "ewsThresholds"[3] and "ewsThresholds"[3] <= 100),
  add constraint settings_ews_days check ("warningDays" between 1 and 90 and "criticalDays" >= 0 and "criticalDays" < "warningDays"),
  add constraint settings_report_due_day check ("reportDueDay" between 1 and 28);
drop policy settings_write on public.settings;
create policy settings_write on public.settings for update to authenticated
  using (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK')) with check (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK'));
drop policy audit_read on public.audit_logs;
create policy audit_read on public.audit_logs for select to authenticated
  using (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK', 'Inspektorat/APIP'));

-- 3. Kalender KSKK: tahapan pedoman beserta tenggat, penanggung jawab, dan prasyarat.
-- Kode peran tahapan: BUPATI, TIM, BAPPEDA, BPKAD, APIP, OPD (Kepala/Operator PD), KEPALA_OPD.
create table public.stages (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  phase text not null check (phase in ('perencanaan', 'penganggaran', 'pelaksanaan', 'pelaporan')),
  dimension text not null, reference text not null, sort integer not null unique,
  name text not null, output text not null,
  scope text not null check (scope in ('daerah', 'opd')),
  author text not null check (author in ('BUPATI','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  verifier text check (verifier in ('BUPATI','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  approver text not null check (approver in ('BUPATI','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  "yearOffset" integer not null check ("yearOffset" between -1 and 1),
  "dueMonth" integer check ("dueMonth" between 1 and 12),
  "dueDay" integer check ("dueDay" between 1 and 31),
  "dueNote" text not null default '',
  prerequisites text[] not null default '{}',
  workspace text check (workspace ~ '^/[a-z-]+$'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (("dueMonth" is null) = ("dueDay" is null)),
  check ("dueDay" is null or "dueDay" <= (array[31,29,31,30,31,30,31,31,30,31,30,31])["dueMonth"])
);
insert into public.stages (id, phase, dimension, reference, sort, name, output, scope, author, verifier, approver, "yearOffset", "dueMonth", "dueDay", "dueNote", prerequisites, workspace) values
  ('sk-tim-rkpd','perencanaan','II','2.3',10,'SK Tim Penyusun RKPD','Keputusan Bupati tentang Tim Penyusun RKPD','daerah','BAPPEDA',null,'BUPATI',-1,1,31,'','{}',null),
  ('se-renja','perencanaan','II','2.5',20,'SE Bupati penyusunan Renja PD','Surat Edaran Bupati; membuka ruang kerja Renja untuk Setda dan PD','daerah','BUPATI',null,'BUPATI',-1,2,1,'','{}',null),
  ('sop-rkpd-renja','perencanaan','II','2.3',30,'SOP penyusunan RKPD dan Renja PD','SOP ditetapkan Sekretaris Daerah','daerah','TIM',null,'TIM',-1,2,10,'','{se-renja}',null),
  ('sk-tim-renja-pd','perencanaan','II','2.5',40,'SK Tim Penyusun Renja PD','Keputusan Kepala PD','opd','OPD',null,'KEPALA_OPD',-1,2,15,'','{se-renja}',null),
  ('rancangan-renja-pd','perencanaan','II','2.5',50,'Rancangan awal Renja PD','Rancangan awal Renja PD berpedoman pada Renstra PD','opd','OPD',null,'KEPALA_OPD',-1,3,1,'','{sk-tim-renja-pd}',null),
  ('rancangan-rkpd','perencanaan','II','2.3',60,'Rancangan awal RKPD','Rancangan awal RKPD','daerah','BAPPEDA',null,'BAPPEDA',-1,3,15,'','{sk-tim-rkpd}',null),
  ('pokir-dprd','perencanaan','II','2.7',70,'Integrasi Pokir DPRD','Kamus, input, verifikasi, dan penguncian Pokir DPRD','daerah','BAPPEDA',null,'BAPPEDA',-1,4,30,'Kamus Pokir ≤ 15 Mar · sosialisasi ≤ 1 Apr · input ≤ 20 Apr · penguncian ≤ 30 Apr','{}',null),
  ('musrenbang-rkpd','perencanaan','II','2.3',80,'Forum konsultasi publik & Musrenbang RKPD','Berita acara Musrenbang RKPD, termasuk pembahasan Renja PD','daerah','BAPPEDA',null,'BAPPEDA',-1,5,15,'','{rancangan-rkpd}',null),
  ('perbup-rkpd','perencanaan','II','2.3',90,'Penetapan RKPD','Peraturan Bupati tentang RKPD','daerah','BAPPEDA',null,'BUPATI',-1,6,10,'Input RKPD ke SIPD ≤ 20 Jun','{musrenbang-rkpd,pokir-dprd}',null),
  ('renja-pd','perencanaan','II','2.5',100,'Penetapan Renja PD','Keputusan Bupati tentang Renja PD','opd','OPD','BAPPEDA','BUPATI',-1,7,30,'Bappeda memverifikasi keselarasan dengan RKPD dan Renstra PD','{rancangan-renja-pd,perbup-rkpd}',null),
  ('rok','perencanaan','II','2.5',110,'ROK & Milestone','Rencana Operasional Kegiatan dan milestone diturunkan dari Renja PD','opd','OPD',null,'KEPALA_OPD',0,null,null,'Ruang kerja terbuka setelah Renja PD ditetapkan','{renja-pd}','/perencanaan'),
  ('sk-tim-ssh','penganggaran','III','3.1',120,'SK Tim Penyusun SSH','Keputusan Bupati tentang Tim SSH','daerah','BPKAD',null,'BUPATI',-1,2,1,'','{}',null),
  ('usulan-ssh','penganggaran','III','3.1',130,'Usulan SSH Perangkat Daerah','Usulan standar satuan harga PD','opd','OPD',null,'KEPALA_OPD',-1,2,10,'','{sk-tim-ssh}',null),
  ('survei-ssh','penganggaran','III','3.1',140,'Survei harga SSH','Hasil survei harga pasar','daerah','BPKAD',null,'BPKAD',-1,3,30,'','{sk-tim-ssh}',null),
  ('perbup-ssh','penganggaran','III','3.1',150,'Penetapan Perbup SSH','Peraturan Bupati tentang SSH','daerah','BPKAD',null,'BUPATI',-1,6,1,'Draf Perbup ≤ 20 Apr · input SSH ke SIPD ≤ 15 Jun','{survei-ssh}',null),
  ('kua-ppas','penganggaran','III','3.3',160,'KUA-PPAS','KUA-PPAS diserahkan ke DPRD dan nota kesepakatan','daerah','BPKAD',null,'BUPATI',-1,7,1,'Diserahkan ke DPRD paling lambat 1 Juli','{perbup-rkpd}',null),
  ('rka-pd','penganggaran','III','3.3',170,'RKA Perangkat Daerah','RKA PD hasil reviu Inspektorat dan desk TAPD','opd','OPD','APIP','BPKAD',-1,null,null,'Setelah KUA-PPAS disepakati, sesuai jadwal TAPD','{kua-ppas}',null),
  ('perda-apbd','penganggaran','III','3.3',180,'Perda APBD & Perbup Penjabaran','Perda APBD dan Perbup Penjabaran APBD','daerah','BPKAD',null,'BUPATI',-1,null,null,'Dibahas bersama DPRD dan dievaluasi Pemerintah Provinsi','{kua-ppas}',null),
  ('dpa-pd','penganggaran','III','3.3',190,'DPA Perangkat Daerah','DPA PD disahkan PPKD; pagu menjadi dasar target realisasi','opd','OPD',null,'BPKAD',-1,null,null,'Setelah Perda APBD ditetapkan','{perda-apbd,rka-pd}',null),
  ('sk-pengelola','pelaksanaan','IV','4.1',200,'SK pengelola kegiatan & pakta integritas','SK pelaksana kegiatan, SK pengelola keuangan, dan pakta integritas','opd','OPD',null,'KEPALA_OPD',-1,12,25,'','{perda-apbd}',null),
  ('rup','pelaksanaan','IV','4.2',210,'Pengumuman RUP','RUP diumumkan di SiRUP','opd','OPD','APIP','KEPALA_OPD',-1,12,30,'APIP mereviu RUP sebagai pendampingan PBJ','{sk-pengelola}',null),
  ('dokumen-pemilihan','pelaksanaan','IV','4.3',220,'Dokumen pemilihan penyedia','KAK, HPS, dan dokumen pemilihan lengkap','opd','OPD','APIP','KEPALA_OPD',0,2,28,'APIP mereviu HPS dan spesifikasi','{rup}',null),
  ('tutup-buku','pelaporan','X','10.3',300,'Tutup buku PD','Berita acara tutup buku','opd','OPD',null,'KEPALA_OPD',1,1,10,'','{}',null),
  ('data-kinerja-pd','pelaporan','X','10.4',310,'Data kinerja PD (IKU/IKK)','Data capaian IKU/IKK untuk LAKIP dan LPPD','opd','OPD',null,'KEPALA_OPD',1,1,15,'','{}',null),
  ('rekonsiliasi','pelaporan','X','10.3',320,'Rekonsiliasi PD','Berita acara rekonsiliasi dengan BPKAD','opd','OPD',null,'BPKAD',1,1,20,'','{tutup-buku}',null),
  ('inventarisasi-aset','pelaporan','X','10.3',330,'Inventarisasi aset PD','Berita acara inventarisasi aset','opd','OPD',null,'BPKAD',1,1,30,'','{}',null),
  ('lppd-pd','pelaporan','X','10.5',340,'Laporan internal LPPD PD','Laporan internal LPPD Perangkat Daerah','opd','OPD',null,'KEPALA_OPD',1,1,30,'','{data-kinerja-pd}',null),
  ('lk-opd','pelaporan','X','10.3',350,'Laporan Keuangan PD','LK PD yang telah direkonsiliasi','opd','OPD','BPKAD','KEPALA_OPD',1,2,28,'','{tutup-buku,rekonsiliasi}',null),
  ('lppd','pelaporan','X','10.5',360,'LPPD','LPPD ditetapkan dan disampaikan Bupati','daerah','BAPPEDA','APIP','BUPATI',1,3,5,'Konsolidasi ≤ 10 Feb · reviu Inspektorat ≤ 1 Mar','{lppd-pd}',null),
  ('lkpd','pelaporan','X','10.3',370,'Konsolidasi LKPD','LKPD konsolidasian','daerah','BPKAD',null,'BUPATI',1,3,20,'','{lk-opd}',null),
  ('lkpj','pelaporan','X','10.2',380,'LKPJ Kepala Daerah','LKPJ disampaikan ke DPRD','daerah','BAPPEDA',null,'BUPATI',1,3,21,'SK tim minggu ke-2 Jan · draf minggu ke-1 Mar · penyampaian ke DPRD minggu ke-3 Mar','{}',null),
  ('lakip','pelaporan','X','10.4',390,'LAKIP Pemerintah Daerah','LAKIP hasil reviu Inspektorat','daerah','BAPPEDA','APIP','BUPATI',1,3,31,'Analisis ≤ 22 Jan · rancangan ≤ 15 Feb · reviu Inspektorat ≤ 28 Feb · lapor ke Pusat Maret','{data-kinerja-pd}',null),
  ('perda-pertanggungjawaban','pelaporan','X','10.3',400,'Perda pertanggungjawaban APBD','Perda pertanggungjawaban pelaksanaan APBD','daerah','BPKAD',null,'BUPATI',1,6,30,'Ranperda ≤ 20 Mei','{lkpd}',null);

-- 4. Dokumen tahapan dan pembukaan paksa gerbang.
create table public.stage_documents (
  id text primary key default gen_random_uuid()::text,
  "stageId" text not null references public.stages(id),
  year text not null check (year ~ '^[0-9]{4}$'),
  "opdId" text references public.opd(id),
  title text not null check (length(trim(title)) between 1 and 300),
  note text not null default '' check (length(note) <= 4000),
  "reviewNote" text not null default '' check (length("reviewNote") <= 4000),
  "decreeNumber" text not null default '' check (length("decreeNumber") <= 200),
  status text not null default 'Draf' check (status in ('Draf', 'Diajukan', 'Revisi', 'Diverifikasi', 'Ditetapkan')),
  "submittedAt" timestamptz, "submittedBy" uuid references auth.users(id) on delete set null,
  "verifiedAt" timestamptz, "verifiedBy" uuid references auth.users(id) on delete set null,
  "approvedAt" timestamptz, "approvedBy" uuid references auth.users(id) on delete set null,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique nulls not distinct ("stageId", year, "opdId")
);
create table public.stage_unlocks (
  id text primary key default gen_random_uuid()::text,
  "stageId" text not null references public.stages(id),
  year text not null check (year ~ '^[0-9]{4}$'),
  "opdId" text references public.opd(id),
  reason text not null check (length(trim(reason)) between 5 and 500),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. Laporan KSKK PD periodik (Pedoman 10.1) dan penghargaan/sanksi (Pasal 38–39).
create table public.kskk_reports (
  id text primary key default gen_random_uuid()::text,
  "opdId" text not null references public.opd(id),
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  "dueDate" date,
  status text not null default 'Draf' check (status in ('Draf', 'Dikirim', 'Dievaluasi')),
  note text not null default '' check (length(note) <= 4000),
  budget numeric, physical numeric, speed numeric, accuracy numeric, value numeric,
  weights numeric[], activities integer,
  category text check (category in ('Sesuai Rencana', 'Perlu Perhatian', 'Deviasi')),
  recommendation text not null default '' check (length(recommendation) <= 4000),
  "submittedAt" timestamptz, "submittedBy" uuid references auth.users(id) on delete set null,
  "evaluatedAt" timestamptz, "evaluatedBy" uuid references auth.users(id) on delete set null,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique ("opdId", period)
);
create table public.kskk_decisions (
  id text primary key default gen_random_uuid()::text,
  kind text not null check (kind in ('Penghargaan', 'Sanksi')),
  period text not null check (length(trim(period)) between 1 and 40),
  "opdId" text not null references public.opd(id),
  recipient text not null default '' check (length(recipient) <= 200),
  basis text not null check (length(trim(basis)) between 1 and 2000),
  status text not null default 'Diusulkan' check (status in ('Diusulkan', 'Ditetapkan', 'Ditolak')),
  "decreeNumber" text not null default '' check (length("decreeNumber") <= 200),
  "decisionNote" text not null default '' check (length("decisionNote") <= 2000),
  "proposedAt" timestamptz, "proposedBy" uuid references auth.users(id) on delete set null,
  "decidedAt" timestamptz, "decidedBy" uuid references auth.users(id) on delete set null,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.ews_runs (
  run_date date primary key, ran_at timestamptz not null default now(), activities integer not null default 0
);

-- 6. Evidence juga melekat pada dokumen tahapan, laporan KSKK PD, dan keputusan penghargaan/sanksi.
alter table public.evidence
  add column "documentId" text references public.stage_documents(id),
  add column "reportId" text references public.kskk_reports(id),
  add column "decisionId" text references public.kskk_decisions(id);
do $$ declare c text; begin
  for c in select conname from pg_catalog.pg_constraint where conrelid = 'public.evidence'::regclass and contype = 'c'
    and (pg_catalog.pg_get_constraintdef(oid) like '%num_nonnulls%' or pg_catalog.pg_get_constraintdef(oid) like '%activities/%') loop
    execute format('alter table public.evidence drop constraint %I', c);
  end loop;
end $$;
alter table public.evidence
  add constraint evidence_parent check (num_nonnulls("activityId", "lhpId", "documentId", "reportId", "decisionId") = 1),
  add constraint evidence_path check (
    coalesce(path = 'activities/' || "activityId" || '/' || id, false) or coalesce(path = 'lhp/' || replace("lhpId", '/', '_') || '/' || id, false)
    or coalesce(path = 'documents/' || "documentId" || '/' || id, false) or coalesce(path = 'reports/' || "reportId" || '/' || id, false)
    or coalesce(path = 'decisions/' || "decisionId" || '/' || id, false));

-- 7. Fungsi bantu peran, gerbang, riwayat, dan indikator.
create function private.has_stage_role(code text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and (
    p.role = 'Admin KSKK'
    or (code = 'BUPATI' and p.role = 'Pimpinan Daerah')
    or (code = 'TIM' and p.role = 'Tim Pengendali KSKK')
    or (code = 'BAPPEDA' and p.role = 'Bappeda')
    or (code = 'BPKAD' and p.role = 'BPKAD/TAPD')
    or (code = 'APIP' and p.role = 'Inspektorat/APIP')
    or (code = 'OPD' and p.role in ('Kepala OPD', 'Operator OPD') and p."opdId" = opd_id)
    or (code = 'KEPALA_OPD' and p.role = 'Kepala OPD' and p."opdId" = opd_id)))
$$;
-- Prasyarat cakupan daerah harus Ditetapkan; prasyarat cakupan OPD harus Ditetapkan untuk OPD yang sama,
-- atau untuk seluruh OPD jika tahapan yang dibuka berlaku se-kabupaten. Tim Pengendali dapat membuka paksa.
create function private.stage_gate_open(p_stage text, p_year text, p_opd text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.stage_unlocks u where u."stageId" = p_stage and u.year = p_year and (u."opdId" is null or u."opdId" = p_opd))
  or not exists(
    select 1 from public.stages s join public.stages ps on ps.id = any(s.prerequisites)
    where s.id = p_stage and not (case
      when ps.scope = 'daerah' then exists(select 1 from public.stage_documents d where d."stageId" = ps.id and d.year = p_year and d."opdId" is null and d.status = 'Ditetapkan')
      when p_opd is not null then exists(select 1 from public.stage_documents d where d."stageId" = ps.id and d.year = p_year and d."opdId" = p_opd and d.status = 'Ditetapkan')
      else not exists(select 1 from public.opd o where not exists(
        select 1 from public.stage_documents d where d."stageId" = ps.id and d.year = p_year and d."opdId" = o.id and d.status = 'Ditetapkan'))
    end))
$$;
create function private.history_entry(p_to text, p_from text, p_note text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('at', now(), 'by', p.id, 'name', coalesce(p.name, 'Sistem'), 'role', coalesce(p.role::text, ''),
    'from', p_from, 'to', p_to, 'note', coalesce(p_note, ''))
  from (select 1) x left join public.profiles p on p.id = (select auth.uid())
$$;
-- Sama dengan organizationScores di src/lib/supabase/repository.ts; pengujian memastikan keduanya sejalan.
create function private.kskk_indicators(p_opd text, p_year text, out budget numeric, out physical numeric, out speed numeric, out accuracy numeric, out total integer)
language sql stable security definer set search_path = '' as $$
  select
    case when sum(a.budget) > 0 then sum(a.budget * a.financial) / sum(a.budget) end,
    avg(a.physical),
    case when count(*) > 0 then 100.0 * count(*) filter (where a.deadline >= (now() at time zone 'Asia/Makassar')::date or a.physical >= 100) / count(*) end,
    case when count(*) > 0 then 100.0 * count(*) filter (where exists(select 1 from public.evidence e where e."activityId" = a.id)) / count(*) end,
    count(*)::integer
  from public.activities a where a."opdId" = p_opd and a.year = p_year
$$;
create function private.notify(p_title text, p_text text, p_route text, p_opd text) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications(title, text, route, "opdId") values (p_title, left(p_text, 500), p_route, p_opd)
$$;

-- 8. Penjaga alur dokumen: Draf → Diajukan → (Diverifikasi) → Ditetapkan, dengan jalur Revisi.
create function private.guard_stage_document() returns trigger language plpgsql set search_path = '' as $$
declare s public.stages; review text; decree text;
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    select * into s from public.stages where id = old."stageId";
    if old.status <> 'Draf' or not private.has_stage_role(s.author, old."opdId") then
      raise exception 'Hanya draf yang dapat dihapus, dan hanya oleh penyusunnya.' using errcode = '42501';
    end if;
    return old;
  end if;
  select * into s from public.stages where id = new."stageId";
  if s.workspace is not null then raise exception 'Tahapan ini adalah ruang kerja dan tidak memakai dokumen.' using errcode = '23514'; end if;
  if (s.scope = 'opd') <> (new."opdId" is not null) then raise exception 'Cakupan dokumen tidak sesuai tahapan.' using errcode = '23514'; end if;
  review := trim(new."reviewNote"); decree := trim(new."decreeNumber");
  if tg_op = 'INSERT' then
    new."reviewNote" := ''; new."decreeNumber" := '';
    new."submittedAt" := null; new."submittedBy" := null; new."verifiedAt" := null; new."verifiedBy" := null;
    new."approvedAt" := null; new."approvedBy" := null;
    if new.status <> 'Draf' then raise exception 'Dokumen baru harus berstatus Draf.' using errcode = '23514'; end if;
    if not private.has_stage_role(s.author, new."opdId") then raise exception 'Akun Anda bukan penyusun tahapan ini.' using errcode = '42501'; end if;
    if not private.stage_gate_open(s.id, new.year, new."opdId") then
      raise exception 'Tahapan "%" masih terkunci karena dokumen prasyarat belum ditetapkan.', s.name;
    end if;
    new.history := jsonb_build_array(private.history_entry('Draf', null, ''));
    return new;
  end if;
  new."reviewNote" := old."reviewNote"; new."decreeNumber" := old."decreeNumber";
  new."submittedAt" := old."submittedAt"; new."submittedBy" := old."submittedBy";
  new."verifiedAt" := old."verifiedAt"; new."verifiedBy" := old."verifiedBy";
  new."approvedAt" := old."approvedAt"; new."approvedBy" := old."approvedBy";
  new.history := old.history;
  if old.status = 'Ditetapkan' then
    raise exception 'Dokumen yang sudah ditetapkan terkunci. Perubahan dilakukan melalui tahapan Perubahan.' using errcode = '42501';
  end if;
  if new."stageId" <> old."stageId" or new.year <> old.year or new."opdId" is distinct from old."opdId" then
    raise exception 'Tahapan, tahun, dan OPD dokumen tidak dapat diubah.' using errcode = '42501';
  end if;
  if new.status = old.status then
    if old.status not in ('Draf', 'Revisi') or not private.has_stage_role(s.author, old."opdId") then
      raise exception 'Dokumen hanya dapat diubah penyusunnya saat berstatus Draf atau Revisi.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status = 'Diajukan' and old.status in ('Draf', 'Revisi') then
    if not private.has_stage_role(s.author, old."opdId") then raise exception 'Pengajuan dilakukan oleh penyusun dokumen.' using errcode = '42501'; end if;
    if not exists(select 1 from public.evidence where "documentId" = old.id) then
      raise exception 'Unggah berkas dokumen sebelum mengajukan.' using errcode = '23514';
    end if;
    new."submittedAt" := now(); new."submittedBy" := auth.uid(); review := '';
  elsif new.status = 'Revisi' and old.status in ('Diajukan', 'Diverifikasi') then
    if not private.has_stage_role(case when old.status = 'Diajukan' and s.verifier is not null then s.verifier else s.approver end, old."opdId") then
      raise exception 'Hanya verifikator atau penetap tahapan ini yang dapat mengembalikan dokumen.' using errcode = '42501';
    end if;
    if review = '' then raise exception 'Catatan revisi wajib diisi.' using errcode = '23514'; end if;
    new."reviewNote" := review;
  elsif new.status = 'Diverifikasi' and old.status = 'Diajukan' and s.verifier is not null then
    if not private.has_stage_role(s.verifier, old."opdId") then raise exception 'Hanya verifikator tahapan ini yang dapat memverifikasi.' using errcode = '42501'; end if;
    new."verifiedAt" := now(); new."verifiedBy" := auth.uid(); new."reviewNote" := review;
  elsif new.status = 'Ditetapkan' and (old.status = 'Diverifikasi' or (s.verifier is null and old.status = 'Diajukan')
      or (s.verifier is null and old.status = 'Draf' and s.author = s.approver)) then
    if not private.has_stage_role(s.approver, old."opdId") then raise exception 'Hanya penetap tahapan ini yang dapat menetapkan dokumen.' using errcode = '42501'; end if;
    if not exists(select 1 from public.evidence where "documentId" = old.id) then
      raise exception 'Dokumen penetapan wajib dilampirkan sebelum ditetapkan.' using errcode = '23514';
    end if;
    if old.status = 'Draf' then new."submittedAt" := now(); new."submittedBy" := auth.uid(); end if;
    new."approvedAt" := now(); new."approvedBy" := auth.uid(); new."decreeNumber" := decree;
    review := case when decree = '' then '' else 'Nomor ' || decree end;
  else
    raise exception 'Perpindahan status dari % ke % tidak diizinkan untuk tahapan ini.', old.status, new.status using errcode = '23514';
  end if;
  new.history := old.history || private.history_entry(new.status, old.status, review);
  return new;
end $$;
create function private.notify_stage_document() returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.stages; unit text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select * into s from public.stages where id = new."stageId";
  select short into unit from public.opd where id = new."opdId";
  perform private.notify(upper(new.status), s.name || coalesce(' · ' || unit, '') || ' TA ' || new.year || case new.status
      when 'Diajukan' then ' diajukan dan menunggu ' || case when s.verifier is null then 'penetapan.' else 'verifikasi.' end
      when 'Revisi' then ' dikembalikan untuk revisi.'
      when 'Diverifikasi' then ' telah diverifikasi dan menunggu penetapan.'
      else ' telah ditetapkan.' end,
    '/alur-kerja?doc=' || new.id, new."opdId");
  return null;
end $$;
create trigger guard_stage_document before insert or update or delete on public.stage_documents for each row execute function private.guard_stage_document();
create trigger notify_stage_document after update of status on public.stage_documents for each row execute function private.notify_stage_document();

-- Hanya tenggat yang dapat diubah Tim Pengendali (BR-02); perubahan tercatat di audit trail.
create function private.guard_stage() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (to_jsonb(new) - array['yearOffset','dueMonth','dueDay','dueNote','version','updated_at']) is distinct from
     (to_jsonb(old) - array['yearOffset','dueMonth','dueDay','dueNote','version','updated_at']) then
    raise exception 'Hanya tenggat tahapan yang dapat diubah.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_stage before update on public.stages for each row execute function private.guard_stage();

-- 9. Laporan KSKK PD: indikator diambil dari data sistem saat Kepala PD mengirim laporan.
create function private.guard_report() returns trigger language plpgsql set search_path = '' as $$
declare ind record; cfg public.settings; tim boolean := private.has_stage_role('TIM', null);
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'Draf' or not private.has_stage_role('OPD', old."opdId") then
      raise exception 'Hanya draf laporan yang dapat dihapus oleh perangkat daerahnya.' using errcode = '42501';
    end if;
    return old;
  end if;
  select * into cfg from public.settings where id = 'global';
  if tg_op = 'INSERT' then
    if not private.has_stage_role('OPD', new."opdId") then
      raise exception 'Laporan KSKK PD disusun oleh perangkat daerah yang bersangkutan.' using errcode = '42501';
    end if;
    if new.status <> 'Draf' then raise exception 'Laporan baru harus berstatus Draf.' using errcode = '23514'; end if;
    new."dueDate" := (to_date(new.period || '-01', 'YYYY-MM-DD') + interval '1 month')::date + (cfg."reportDueDay" - 1);
    new.budget := null; new.physical := null; new.speed := null; new.accuracy := null; new.value := null; new.weights := null; new.activities := null;
    new.category := null; new.recommendation := ''; new."submittedAt" := null; new."submittedBy" := null; new."evaluatedAt" := null; new."evaluatedBy" := null;
    new.history := jsonb_build_array(private.history_entry('Draf', null, ''));
    return new;
  end if;
  if new."opdId" <> old."opdId" or new.period <> old.period then raise exception 'OPD dan periode laporan tidak dapat diubah.' using errcode = '42501'; end if;
  if old.status = 'Dievaluasi' then raise exception 'Laporan yang sudah dievaluasi tidak dapat diubah.' using errcode = '42501'; end if;
  new."dueDate" := old."dueDate"; new.history := old.history;
  new."submittedAt" := old."submittedAt"; new."submittedBy" := old."submittedBy"; new."evaluatedAt" := old."evaluatedAt"; new."evaluatedBy" := old."evaluatedBy";
  if new.status <> 'Dikirim' or old.status <> 'Draf' then
    new.budget := old.budget; new.physical := old.physical; new.speed := old.speed; new.accuracy := old.accuracy;
    new.value := old.value; new.weights := old.weights; new.activities := old.activities;
  end if;
  if new.status = old.status then
    if old.status <> 'Draf' or not private.has_stage_role('OPD', old."opdId") then
      raise exception 'Laporan hanya dapat diubah perangkat daerahnya selama berstatus Draf.' using errcode = '42501';
    end if;
    new.category := old.category; new.recommendation := old.recommendation;
    return new;
  end if;
  if old.status = 'Draf' and new.status = 'Dikirim' then
    if not private.has_stage_role('KEPALA_OPD', old."opdId") then raise exception 'Laporan KSKK PD dikirim oleh Kepala PD.' using errcode = '42501'; end if;
    select * into ind from private.kskk_indicators(old."opdId", left(old.period, 4));
    new.budget := round(ind.budget, 2); new.physical := round(ind.physical, 2); new.speed := round(ind.speed, 2); new.accuracy := round(ind.accuracy, 2);
    new.activities := ind.total; new.weights := cfg.weights;
    new.value := case when ind.total > 0 then round((coalesce(ind.budget, 0) * cfg.weights[1] + coalesce(ind.physical, 0) * cfg.weights[2]
      + coalesce(ind.speed, 0) * cfg.weights[3] + coalesce(ind.accuracy, 0) * cfg.weights[4]) / 100, 2) end;
    new."submittedAt" := now(); new."submittedBy" := auth.uid(); new.category := null; new.recommendation := old.recommendation;
  elsif old.status = 'Dikirim' and new.status = 'Dievaluasi' then
    if not tim then raise exception 'Evaluasi dilakukan oleh Tim Pengendali KSKK.' using errcode = '42501'; end if;
    if new.category is null then raise exception 'Pilih kategori hasil evaluasi.' using errcode = '23514'; end if;
    new.note := old.note; new."evaluatedAt" := now(); new."evaluatedBy" := auth.uid();
  elsif old.status = 'Dikirim' and new.status = 'Draf' then
    if not tim then raise exception 'Pengembalian laporan dilakukan oleh Tim Pengendali KSKK.' using errcode = '42501'; end if;
    if length(trim(new.recommendation)) = 0 then raise exception 'Tuliskan alasan pengembalian laporan.' using errcode = '23514'; end if;
    new.note := old.note; new.category := null;
    new.budget := null; new.physical := null; new.speed := null; new.accuracy := null; new.value := null; new.weights := null; new.activities := null;
  else
    raise exception 'Perpindahan status laporan dari % ke % tidak diizinkan.', old.status, new.status using errcode = '23514';
  end if;
  new.history := old.history || private.history_entry(new.status, old.status,
    case when new.status = 'Dikirim' then '' when new.status = 'Dievaluasi' then new.category || coalesce(' · ' || nullif(trim(new.recommendation), ''), '') else new.recommendation end);
  return new;
end $$;
create function private.notify_report() returns trigger language plpgsql security definer set search_path = '' as $$
declare unit text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select short into unit from public.opd where id = new."opdId";
  perform private.notify(upper(new.status), 'Laporan KSKK PD ' || unit || ' periode ' || new.period || case new.status
      when 'Dikirim' then ' dikirim dan menunggu evaluasi Tim Pengendali.'
      when 'Dievaluasi' then ' telah dievaluasi: ' || new.category || '.'
      else ' dikembalikan untuk diperbaiki.' end,
    '/evaluasi?tab=laporan&period=' || new.period, new."opdId");
  return null;
end $$;
create trigger guard_report before insert or update or delete on public.kskk_reports for each row execute function private.guard_report();
create trigger notify_report after update of status on public.kskk_reports for each row execute function private.notify_report();

-- 10. Penghargaan dan sanksi: Tim Pengendali mengusulkan, Bupati menetapkan dengan Keputusan Bupati (BR-09).
create function private.guard_decision() returns trigger language plpgsql set search_path = '' as $$
declare tim boolean := private.has_stage_role('TIM', null);
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'Diusulkan' or not tim then raise exception 'Hanya usulan yang belum diputuskan yang dapat dihapus Tim Pengendali.' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if not tim then raise exception 'Usulan penghargaan dan sanksi disusun oleh Tim Pengendali KSKK.' using errcode = '42501'; end if;
    if new.status <> 'Diusulkan' then raise exception 'Usulan baru harus berstatus Diusulkan.' using errcode = '23514'; end if;
    new."decreeNumber" := ''; new."decisionNote" := ''; new."proposedAt" := now(); new."proposedBy" := auth.uid();
    new."decidedAt" := null; new."decidedBy" := null;
    new.history := jsonb_build_array(private.history_entry('Diusulkan', null, ''));
    return new;
  end if;
  if old.status <> 'Diusulkan' then raise exception 'Keputusan yang sudah ditetapkan atau ditolak tidak dapat diubah.' using errcode = '42501'; end if;
  new."proposedAt" := old."proposedAt"; new."proposedBy" := old."proposedBy"; new."decidedAt" := old."decidedAt"; new."decidedBy" := old."decidedBy";
  new.history := old.history;
  if new.status = 'Diusulkan' then
    if not tim then raise exception 'Usulan hanya dapat diubah Tim Pengendali KSKK.' using errcode = '42501'; end if;
    new."decreeNumber" := old."decreeNumber"; new."decisionNote" := old."decisionNote";
    return new;
  end if;
  if not private.has_stage_role('BUPATI', null) then raise exception 'Penghargaan dan sanksi ditetapkan oleh Bupati.' using errcode = '42501'; end if;
  if (new.kind, new."opdId", new.period, new.recipient, new.basis) is distinct from (old.kind, old."opdId", old.period, old.recipient, old.basis) then
    raise exception 'Substansi usulan tidak dapat diubah saat diputuskan.' using errcode = '42501';
  end if;
  if new.status = 'Ditetapkan' then
    if length(trim(new."decreeNumber")) = 0 then raise exception 'Isi nomor Keputusan Bupati.' using errcode = '23514'; end if;
    if not exists(select 1 from public.evidence where "decisionId" = old.id) then
      raise exception 'Unggah Keputusan Bupati sebelum menetapkan.' using errcode = '23514';
    end if;
  else
    if length(trim(new."decisionNote")) = 0 then raise exception 'Tuliskan alasan penolakan.' using errcode = '23514'; end if;
    new."decreeNumber" := '';
  end if;
  new."decidedAt" := now(); new."decidedBy" := auth.uid();
  new.history := old.history || private.history_entry(new.status, old.status, case when new.status = 'Ditetapkan' then 'Nomor ' || trim(new."decreeNumber") else new."decisionNote" end);
  return new;
end $$;
create function private.notify_decision() returns trigger language plpgsql security definer set search_path = '' as $$
declare unit text;
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then return null; end if;
  end if;
  select short into unit from public.opd where id = new."opdId";
  perform private.notify(upper(new.kind), new.kind || ' untuk ' || unit || ' (' || new.period || ') ' || case new.status
      when 'Diusulkan' then 'diusulkan dan menunggu keputusan Bupati.' when 'Ditetapkan' then 'ditetapkan Bupati.' else 'tidak disetujui Bupati.' end,
    '/evaluasi?tab=keputusan', new."opdId");
  return null;
end $$;
create trigger guard_decision before insert or update or delete on public.kskk_decisions for each row execute function private.guard_decision();
create trigger notify_decision after insert or update of status on public.kskk_decisions for each row execute function private.notify_decision();

-- 11. Early Warning: OPD mengisi penyebab dan tindakan korektif; Tim Pengendali menutup warning
-- setelah tindakan korektif diverifikasi (FR-43). Riwayat tetap tersimpan.
create function private.guard_warning() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK') then
    if tg_op = 'DELETE' then return old; end if;
    if tg_op = 'UPDATE' then
      if new.resolved is distinct from old.resolved then
        if new.resolved and length(trim(new.action)) = 0 then
          raise exception 'Isi tindakan korektif sebelum menutup warning.' using errcode = '23514';
        end if;
        new.history := old.history || jsonb_build_array(jsonb_build_object('date', (now() at time zone 'Asia/Makassar')::date,
          'text', case when new.resolved then 'Ditutup setelah tindakan korektif diverifikasi oleh ' else 'Dibuka kembali oleh ' end
            || coalesce((select name from public.profiles where id = auth.uid()), 'Tim Pengendali') || '.'));
      end if;
    end if;
    return new;
  end if;
  if tg_op <> 'UPDATE' then
    raise exception 'Warning dibuat oleh mesin EWS atau Tim Pengendali KSKK.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['action','cause','escalated','version','updated_at']) is distinct from
     (to_jsonb(old) - array['action','cause','escalated','version','updated_at']) or (old.escalated and not new.escalated) then
    raise exception 'OPD hanya dapat mengisi penyebab dan tindakan korektif. Penutupan warning dilakukan Tim Pengendali.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_warning before insert or update or delete on public.warnings for each row execute function private.guard_warning();

-- 12. Mesin EWS (FR-41, FR-42): deviasi fisik/keuangan, tenggat, dan kelengkapan evidence.
-- Status hanya naik tingkat selama warning terbuka; penutupan tetap keputusan Tim Pengendali.
create function private.ews_deviation_level(gap numeric, thresholds numeric[]) returns integer language sql immutable set search_path = '' as $$
  select case when gap > thresholds[3] then 3 when gap > thresholds[2] then 2 when gap > thresholds[1] then 1 else 0 end
$$;
create function private.ews_evaluate(p_activity text) returns integer language plpgsql security definer set search_path = '' as $$
declare
  a public.activities; cfg public.settings; w public.warnings; c record;
  today date := (now() at time zone 'Asia/Makassar')::date;
  levels text[] := array['On Track', 'Warning', 'At Risk', 'Critical', 'Overdue'];
  overall integer := 0; critical integer := 0; days integer; documented boolean;
begin
  select * into a from public.activities where id = p_activity;
  if not found then return 0; end if;
  select * into cfg from public.settings where id = 'global';
  days := a.deadline - today;
  documented := exists(select 1 from public.evidence where "activityId" = a.id);
  for c in select * from (values
    ('Deviasi fisik', private.ews_deviation_level(a.target - a.physical, cfg."ewsThresholds"), a.physical - a.target,
      format('Realisasi fisik %s%% terhadap target %s%%.', a.physical, a.target)),
    ('Deviasi keuangan', private.ews_deviation_level(a."financialTarget" - a.financial, cfg."ewsThresholds"), a.financial - a."financialTarget",
      format('Realisasi keuangan %s%% terhadap target %s%%.', a.financial, a."financialTarget")),
    ('Deadline kritis', case when a.physical >= 100 then 0 when days < 0 then 4 when days <= cfg."criticalDays" then 3 when days <= cfg."warningDays" then 1 else 0 end,
      0::numeric, case when days < 0 then format('Melewati tenggat %s hari, realisasi fisik %s%%.', -days, a.physical)
        else format('Sisa waktu %s hari, realisasi fisik %s%%.', days, a.physical) end),
    ('Evidence tidak lengkap', case when a.physical > 0 and not documented then 1 else 0 end, 0::numeric,
      'Progres telah diinput tanpa evidence pendukung.')
  ) as t(type, level, deviation, cause) loop
    overall := greatest(overall, c.level);
    if c.level = 0 then continue; end if;
    select * into w from public.warnings where "activityId" = a.id and type = c.type and not resolved order by created_at desc, id desc limit 1;
    if not found then
      insert into public.warnings(id, "activityId", type, deviation, deadline, status, cause, pic, history)
      values ('EW-' || a.year || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), a.id, c.type, c.deviation, a.deadline,
        levels[c.level + 1], c.cause, a.pic,
        jsonb_build_array(jsonb_build_object('date', today, 'text', 'Peringatan ' || levels[c.level + 1] || ' dibuat oleh mesin EWS.')));
      if c.level >= 3 then critical := critical + 1; end if;
    elsif coalesce(array_position(levels, w.status), 1) - 1 < c.level then
      update public.warnings set status = levels[c.level + 1], deviation = c.deviation, deadline = a.deadline, cause = c.cause,
        history = history || jsonb_build_array(jsonb_build_object('date', today, 'text', 'Naik tingkat dari ' || w.status || ' ke ' || levels[c.level + 1] || '.'))
      where id = w.id;
      if c.level >= 3 then critical := critical + 1; end if;
    elsif w.deviation is distinct from c.deviation or w.deadline is distinct from a.deadline then
      update public.warnings set deviation = c.deviation, deadline = a.deadline where id = w.id;
    end if;
  end loop;
  if a.status is distinct from levels[overall + 1] then
    update public.activities set status = levels[overall + 1] where id = a.id;
  end if;
  return critical;
end $$;
-- Dievaluasi setiap ada input pengguna (FR-41). Seed dan impor sistem dievaluasi oleh kskk_run_ews.
create function private.ews_activity_changed() returns trigger language plpgsql set search_path = '' as $$
declare unit text;
begin
  if current_user = 'authenticated' and private.ews_evaluate(new.id) > 0 then
    select short into unit from public.opd where id = new."opdId";
    perform private.notify('CRITICAL', 'Warning Critical/Overdue: ' || new.name || ' (' || coalesce(unit, new."opdId") || ').', '/early-warning', new."opdId");
  end if;
  return null;
end $$;
create trigger ews_activity after insert or update of physical, financial, target, "financialTarget", deadline on public.activities
  for each row execute function private.ews_activity_changed();
create function private.ews_evidence_changed() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'DELETE' then
      if old."activityId" is not null then perform private.ews_evaluate(old."activityId"); end if;
    elsif new."activityId" is not null then perform private.ews_evaluate(new."activityId");
    end if;
  end if;
  return null;
end $$;
create trigger ews_evidence after insert or delete on public.evidence for each row execute function private.ews_evidence_changed();
-- Evaluasi harian (FR-41), sekali per hari WITA. Tanpa pemeriksaan akun: hanya pemilik basis data
-- (penjadwal pg_cron) dan public.kskk_run_ews yang dapat memanggilnya.
create function private.kskk_ews_daily(force boolean default false) returns integer language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Makassar')::date; total integer := 0; critical integer; r record; activity_id text;
begin
  perform pg_advisory_xact_lock(7316001);
  if not force and exists(select 1 from public.ews_runs where run_date = today) then return 0; end if;
  for r in select a."opdId", o.short, array_agg(a.id order by a.id) as ids from public.activities a join public.opd o on o.id = a."opdId"
      where a.year = (select year from public.settings where id = 'global') group by a."opdId", o.short loop
    critical := 0;
    foreach activity_id in array r.ids loop critical := critical + private.ews_evaluate(activity_id); end loop;
    total := total + cardinality(r.ids);
    if critical > 0 then
      perform private.notify('CRITICAL', format('EWS harian: %s warning Critical/Overdue baru atau naik tingkat di %s.', critical, r.short), '/early-warning', r."opdId");
    end if;
  end loop;
  insert into public.ews_runs(run_date, activities) values (today, total)
    on conflict (run_date) do update set ran_at = now(), activities = excluded.activities;
  return total;
end $$;
-- Dipanggil aplikasi saat dimuat. Tim Pengendali dapat memaksa evaluasi ulang.
create function public.kskk_run_ews(force boolean default false) returns integer language plpgsql security definer set search_path = '' as $$
begin
  if private.current_role() is null then raise exception 'Akun tidak aktif.' using errcode = '42501'; end if;
  if force and private.current_role() not in ('Admin KSKK', 'Tim Pengendali KSKK') then
    raise exception 'Hanya Tim Pengendali yang dapat menjalankan ulang EWS.' using errcode = '42501';
  end if;
  return private.kskk_ews_daily(force);
end $$;

-- 13. Gerbang ROK (FR-14): OPD membuat ROK setelah Renja PD ditetapkan atau dibuka Tim Pengendali.
create function private.guard_activity() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and private.current_role() in ('Kepala OPD', 'Operator OPD')
     and not private.stage_gate_open('rok', new.year, new."opdId") then
    raise exception 'ROK TA % dapat dibuat setelah Renja PD ditetapkan Bupati atau dibuka Tim Pengendali.', new.year;
  end if;
  return new;
end $$;
create trigger guard_activity before insert on public.activities for each row execute function private.guard_activity();
-- Renja TA berjalan sudah ditetapkan sebelum alur ini ada; ROK tahun aktif tetap terbuka.
insert into public.stage_unlocks("stageId", year, reason, created_by)
select 'rok', year, 'Renja PD tahun anggaran berjalan ditetapkan sebelum alur kerja KSKK diterapkan di sistem.', null from public.settings where id = 'global';

-- 14. Versi, audit, hak akses, dan RLS tabel baru.
do $$ declare t text; begin
  foreach t in array array['stages','stage_documents','kskk_reports','kskk_decisions'] loop
    execute format('create trigger version_record before update on public.%I for each row execute function private.bump_version()', t);
  end loop;
  foreach t in array array['stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions'] loop
    execute format('create trigger audit_record after insert or update or delete on public.%I for each row execute function private.audit_change()', t);
  end loop;
  foreach t in array array['stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','ews_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant update on public.stages to authenticated;
grant insert, update, delete on public.stage_documents, public.kskk_reports, public.kskk_decisions to authenticated;
grant insert on public.stage_unlocks to authenticated;

create policy stage_read on public.stages for select to authenticated using (private.current_role() is not null);
create policy stage_write on public.stages for update to authenticated
  using (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK')) with check (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK'));
create policy document_read on public.stage_documents for select to authenticated
  using (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")));
create policy document_write on public.stage_documents for all to authenticated
  using (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")))
  with check (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")));
create policy unlock_read on public.stage_unlocks for select to authenticated using (private.current_role() is not null);
create policy unlock_insert on public.stage_unlocks for insert to authenticated
  with check (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK') and created_by = auth.uid());
create policy report_read on public.kskk_reports for select to authenticated using (private.can_read_opd("opdId"));
create policy report_write on public.kskk_reports for all to authenticated
  using (private.can_read_opd("opdId")) with check (private.can_read_opd("opdId"));
create policy decision_read on public.kskk_decisions for select to authenticated
  using (private.can_read_opd("opdId") and private.current_role() not in ('Bappeda', 'BPKAD/TAPD'));
create policy decision_write on public.kskk_decisions for all to authenticated
  using (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah'))
  with check (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah'));
create policy ews_read on public.ews_runs for select to authenticated using (private.current_role() is not null);

-- Evidence: penyusun, verifikator, dan penetap dapat melampirkan berkas sampai dokumen ditetapkan (BR-08).
create function private.can_access_attachment(activity_id text, lhp_id text, document_id text, report_id text, decision_id text, writing boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when activity_id is not null or lhp_id is not null then private.can_access_evidence(activity_id, lhp_id, writing)
    when document_id is not null then exists(select 1 from public.stage_documents d join public.stages s on s.id = d."stageId" where d.id = document_id and
      case when writing then d.status <> 'Ditetapkan' and (private.has_stage_role(s.author, d."opdId") or private.has_stage_role(s.approver, d."opdId")
        or (s.verifier is not null and private.has_stage_role(s.verifier, d."opdId")))
      else private.current_role() is not null and (d."opdId" is null or private.can_read_opd(d."opdId")) end)
    when report_id is not null then exists(select 1 from public.kskk_reports r where r.id = report_id and
      case when writing then r.status = 'Draf' and private.has_stage_role('OPD', r."opdId") else private.can_read_opd(r."opdId") end)
    when decision_id is not null then exists(select 1 from public.kskk_decisions k where k.id = decision_id and
      case when writing then k.status = 'Diusulkan' and private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah')
      else private.can_read_opd(k."opdId") and private.current_role() not in ('Bappeda', 'BPKAD/TAPD') end)
    else false end
$$;
drop policy evidence_read on public.evidence;
drop policy evidence_insert on public.evidence;
drop policy evidence_delete on public.evidence;
create policy evidence_read on public.evidence for select to authenticated
  using (private.can_access_attachment("activityId", "lhpId", "documentId", "reportId", "decisionId"));
create policy evidence_insert on public.evidence for insert to authenticated
  with check (created_by = auth.uid() and private.can_access_attachment("activityId", "lhpId", "documentId", "reportId", "decisionId", true));
create policy evidence_delete on public.evidence for delete to authenticated
  using (private.can_access_attachment("activityId", "lhpId", "documentId", "reportId", "decisionId", true));
drop policy kskk_file_insert on storage.objects;
drop policy kskk_file_delete on storage.objects;
create policy kskk_file_insert on storage.objects for insert to authenticated with check (bucket_id = 'kskk-evidence' and exists(
  select 1 from public.evidence e where e.path = storage.objects.name and e.created_by = auth.uid()
    and private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", true)));
create policy kskk_file_delete on storage.objects for delete to authenticated using (bucket_id = 'kskk-evidence' and exists(
  select 1 from public.evidence e where e.path = storage.objects.name
    and private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", true)));

-- 15. Penyimpanan atomik mencakup tabel alur kerja.
create or replace function public.kskk_apply_changes(changes jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare change jsonb; t text; payload jsonb; cols text; vals text; assignments text; affected integer;
begin
  if private.current_role() is null then raise exception 'Akun tidak aktif.' using errcode = '42501'; end if;
  if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 500 then raise exception 'Perubahan tidak valid.'; end if;
  for change in select value from jsonb_array_elements(changes) loop
    t := change->>'table'; payload := change->'record';
    if t = 'notification_reads' then
      insert into public.notification_reads(notification_id) values (change->>'id') on conflict do nothing;
      continue;
    end if;
    if t is null or t not in ('activities','milestones','warnings','procurement','lhp','settings','section_rows',
        'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions') then
      raise exception 'Tabel tidak diizinkan.' using errcode = '42501';
    end if;
    if t = 'stage_unlocks' and change->>'operation' <> 'insert' then
      raise exception 'Pembukaan tahapan tidak dapat diubah atau dihapus.' using errcode = '42501';
    end if;
    if change->>'operation' = 'delete' then
      execute format('delete from public.%I where id = $1 and version = $2', t) using change->>'id', (change->>'version')::integer;
    elsif change->>'operation' in ('insert','update') then
      if jsonb_typeof(payload) <> 'object' or payload->>'id' is distinct from change->>'id' or payload ?| array['version','created_at','updated_at'] then raise exception 'Record tidak valid.'; end if;
      if exists(select 1 from jsonb_object_keys(payload) k where not exists(select 1 from pg_catalog.pg_attribute a where a.attrelid = format('public.%I',t)::regclass and a.attname = k and a.attnum > 0 and not a.attisdropped)) then raise exception 'Kolom tidak valid.'; end if;
      select string_agg(format('%I',k),', '), string_agg(format('r.%I',k),', '), string_agg(format('%I = r.%I',k,k),', ')
        into cols, vals, assignments from jsonb_object_keys(payload) k;
      if change->>'operation' = 'insert' then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r',t,cols,vals,t) using payload;
      else
        execute format('update public.%I as target set %s from jsonb_populate_record(null::public.%I,$1) r where target.id = $2 and target.version = $3',t,assignments,t) using payload,change->>'id',(change->>'version')::integer;
      end if;
    else raise exception 'Operasi tidak valid.'; end if;
    get diagnostics affected = row_count;
    if affected <> 1 then raise exception 'Data berubah atau akses ditolak. Muat ulang sebelum menyimpan.' using errcode = '40001'; end if;
  end loop;
end $$;

revoke all on all functions in schema private from public, anon;
revoke all on function private.kskk_ews_daily(boolean) from public, anon, authenticated;
revoke all on function public.kskk_run_ews(boolean) from public, anon;
grant execute on function public.kskk_run_ews(boolean) to authenticated;
grant execute on function private.has_stage_role(text, text), private.stage_gate_open(text, text, text), private.history_entry(text, text, text),
  private.kskk_indicators(text, text), private.ews_evaluate(text), private.notify(text, text, text, text),
  private.can_access_attachment(text, text, text, text, text, boolean) to authenticated;

create index stage_documents_lookup on public.stage_documents("stageId", year, "opdId");
create index stage_unlocks_lookup on public.stage_unlocks("stageId", year);
create index kskk_reports_period on public.kskk_reports(period);
create index kskk_decisions_opd on public.kskk_decisions("opdId");
create index warnings_open on public.warnings("activityId", type) where not resolved;
create index evidence_document on public.evidence("documentId");
create index evidence_report on public.evidence("reportId");
create index evidence_decision on public.evidence("decisionId");
