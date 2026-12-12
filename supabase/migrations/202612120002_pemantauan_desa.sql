-- Pemantauan desa: Musdes & RKPDes (Pedoman 2.8) dan APBDes (3.5).
-- Pemerintah desa tidak memiliki akun. Perangkat daerah pembina (mis. kecamatan atau dinas PMD) mencatat
-- penyelesaian tiap langkah per desa beserta buktinya; Kepala PD pembina memverifikasinya.
--   Dilaporkan → Terverifikasi, atau → Dikembalikan (catatan wajib) → Dilaporkan.
-- Langkah dicatat berurutan. Tenggatnya berada pada Kalender KSKK (tabel stages, cakupan 'desa').

-- 1. Master desa; dikelola Tim Pengendali.
create table public.villages (
  id text primary key default gen_random_uuid()::text,
  name text not null check (length(trim(name)) between 1 and 120),
  district text not null check (length(trim(district)) between 1 and 120),
  "opdId" text not null references public.opd(id),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (district, name)
);
comment on column public.villages."opdId" is 'Perangkat daerah pembina yang mencatat dan memverifikasi laporan desa.';

-- 2. Tahapan bercakupan desa tidak memakai dokumen tahapan.
alter table public.stages
  drop constraint stages_scope_check,
  add constraint stages_scope_check check (scope in ('daerah', 'opd', 'desa'));
create or replace function private.guard_stage_cycle() returns trigger language plpgsql set search_path = '' as $$
declare inaugurated date; s public.stages;
begin
  if current_user <> 'authenticated' then return new; end if;
  select * into s from public.stages where id = new."stageId";
  if s.scope = 'desa' then
    raise exception 'Tahapan desa dicatat per desa pada halaman Musdes & APBDes.' using errcode = '23514';
  end if;
  if s.cycle is distinct from 'periode' then return new; end if;
  select "inaugurationDate" into inaugurated from public.settings where id = 'global';
  if inaugurated is null then
    raise exception 'Tanggal pelantikan KDH belum diisi. Tim Pengendali mengisinya di Pengaturan.' using errcode = '23514';
  end if;
  if new.year <> extract(year from inaugurated)::integer::text then
    raise exception 'Dokumen RPJMD dan Renstra PD mengikuti masa jabatan KDH yang dilantik tahun %.', extract(year from inaugurated)::integer
      using errcode = '23514';
  end if;
  return new;
end $$;

insert into public.stages (id, phase, dimension, reference, sort, name, output, scope, author, verifier, approver,
  "yearOffset", "dueMonth", "dueDay", "dueNote", prerequisites) values
  ('musdes','perencanaan','II','2.8',530,'Musyawarah Desa (Musdes) Perencanaan','Berita Acara Musdes dan daftar kegiatan yang disepakati','desa','OPD',null,'KEPALA_OPD',
    -1,10,15,'','{}'),
  ('rkpdes','perencanaan','II','2.8',531,'Penetapan RKPDes','Dokumen RKPDes','desa','OPD',null,'KEPALA_OPD',
    -1,10,30,'Dasar hukum penyusunan APBDes','{musdes}'),
  ('apbdes-rancangan','penganggaran','III','3.5',560,'Penunjukan PTPKD & Penyusunan Rancangan APBDes','Rancangan APBDes','desa','OPD',null,'KEPALA_OPD',
    -1,null,null,'Berdasarkan jadwal penyusunan APBDes','{rkpdes}'),
  ('apbdes-bpd','penganggaran','III','3.5',561,'Pembahasan Rancangan APBDes dengan BPD','Kesepakatan BPD atas Rancangan APBDes','desa','OPD',null,'KEPALA_OPD',
    -1,null,null,'Setelah rancangan selesai','{apbdes-rancangan}'),
  ('apbdes-evaluasi','penganggaran','III','3.5',562,'Evaluasi Rancangan APBDes oleh Camat','Hasil Evaluasi Camat atas Rancangan APBDes','desa','OPD',null,'KEPALA_OPD',
    -1,null,null,'Setelah kesepakatan BPD; kewenangan Bupati yang didelegasikan kepada Camat','{apbdes-bpd}'),
  ('apbdes-perdes','penganggaran','III','3.5',563,'Penetapan Perdes APBDes','Peraturan Desa tentang APBDes','desa','OPD',null,'KEPALA_OPD',
    -1,12,20,'Dasar hukum pelaksanaan selama 1 tahun anggaran','{apbdes-evaluasi}'),
  ('apbdes-perkades','penganggaran','III','3.5',564,'Penetapan Perkades Penjabaran APBDes','Perkades Penjabaran APBDes','desa','OPD',null,'KEPALA_OPD',
    -1,null,null,'Setelah Perdes APBDes ditetapkan','{apbdes-perdes}');

-- 3. Laporan penyelesaian langkah per desa.
create table public.village_progress (
  id text primary key default gen_random_uuid()::text,
  "villageId" text not null references public.villages(id),
  "stageId" text not null references public.stages(id),
  year text not null check (year ~ '^[0-9]{4}$'),
  "completedOn" date not null,
  "documentNumber" text not null default '' check (length("documentNumber") <= 200),
  note text not null default '' check (length(note) <= 2000),
  status text not null default 'Dilaporkan' check (status in ('Dilaporkan', 'Dikembalikan', 'Terverifikasi')),
  "reviewNote" text not null default '' check (length("reviewNote") <= 2000),
  "verifiedAt" timestamptz, "verifiedBy" uuid references auth.users(id) on delete set null,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique ("villageId", "stageId", year)
);
create index village_progress_stage on public.village_progress("stageId", year);

alter table public.evidence add column "villageProgressId" text references public.village_progress(id);
alter table public.evidence
  drop constraint evidence_parent,
  drop constraint evidence_path,
  add constraint evidence_parent check (
    num_nonnulls("activityId", "lhpId", "documentId", "reportId", "decisionId", "villageProgressId") = 1),
  add constraint evidence_path check (
    coalesce(path = 'activities/' || "activityId" || '/' || id, false) or coalesce(path = 'lhp/' || replace("lhpId", '/', '_') || '/' || id, false)
    or coalesce(path = 'documents/' || "documentId" || '/' || id, false) or coalesce(path = 'reports/' || "reportId" || '/' || id, false)
    or coalesce(path = 'decisions/' || "decisionId" || '/' || id, false)
    or coalesce(path = 'villages/' || "villageProgressId" || '/' || id, false));
create index evidence_village_progress on public.evidence("villageProgressId");

create function private.guard_village_progress() returns trigger language plpgsql set search_path = '' as $$
declare s public.stages; unit text; review text; author boolean; approver boolean;
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  select * into s from public.stages where id = coalesce(new."stageId", old."stageId");
  select "opdId" into unit from public.villages where id = coalesce(new."villageId", old."villageId");
  author := private.has_stage_role(s.author, unit);
  approver := private.has_stage_role(s.approver, unit);
  if tg_op = 'DELETE' then
    if old.status = 'Terverifikasi' or not author then
      raise exception 'Hanya laporan yang belum terverifikasi yang dapat dihapus oleh PD pembina.' using errcode = '42501';
    end if;
    if exists(select 1 from public.village_progress p join public.stages n on n.id = p."stageId"
        where p."villageId" = old."villageId" and p.year = old.year and old."stageId" = any(n.prerequisites)) then
      raise exception 'Hapus laporan langkah berikutnya terlebih dahulu.' using errcode = '23514';
    end if;
    return old;
  end if;
  if new."completedOn" > (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Tanggal pelaksanaan tidak boleh melewati hari ini.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if s.scope is distinct from 'desa' then raise exception 'Tahapan ini bukan tahapan desa.' using errcode = '23514'; end if;
    if not author then raise exception 'Laporan desa dicatat oleh perangkat daerah pembinanya.' using errcode = '42501'; end if;
    if new.status <> 'Dilaporkan' then raise exception 'Laporan baru harus berstatus Dilaporkan.' using errcode = '23514'; end if;
    if exists(select 1 from unnest(s.prerequisites) q where not exists(select 1 from public.village_progress p
        where p."villageId" = new."villageId" and p.year = new.year and p."stageId" = q)) then
      raise exception 'Laporkan langkah desa sebelumnya terlebih dahulu.' using errcode = '23514';
    end if;
    new."reviewNote" := ''; new."verifiedAt" := null; new."verifiedBy" := null;
    new.history := jsonb_build_array(private.history_entry('Dilaporkan', null, ''));
    return new;
  end if;
  if (new."villageId", new."stageId", new.year) is distinct from (old."villageId", old."stageId", old.year) then
    raise exception 'Desa, tahapan, dan tahun laporan tidak dapat diubah.' using errcode = '42501';
  end if;
  review := trim(new."reviewNote");
  new."reviewNote" := old."reviewNote"; new."verifiedAt" := old."verifiedAt"; new."verifiedBy" := old."verifiedBy";
  new.history := old.history;
  if (new.status = old.status and old.status <> 'Terverifikasi') or (old.status = 'Dikembalikan' and new.status = 'Dilaporkan') then
    if not author then raise exception 'Laporan desa diubah oleh perangkat daerah pembinanya.' using errcode = '42501'; end if;
    if new.status = old.status then return new; end if;
    new."reviewNote" := ''; review := '';
  else
    if not approver then raise exception 'Laporan desa diverifikasi Kepala PD pembinanya.' using errcode = '42501'; end if;
    if (new."completedOn", new."documentNumber", new.note) is distinct from (old."completedOn", old."documentNumber", old.note) then
      raise exception 'Isi laporan tidak dapat diubah saat diverifikasi.' using errcode = '42501';
    end if;
    if new.status = 'Terverifikasi' and old.status = 'Dilaporkan' then
      if not exists(select 1 from public.evidence where "villageProgressId" = old.id) then
        raise exception 'Unggah bukti dokumen desa sebelum memverifikasi.' using errcode = '23514';
      end if;
      if exists(select 1 from unnest(s.prerequisites) q where not exists(select 1 from public.village_progress p
          where p."villageId" = old."villageId" and p.year = old.year and p."stageId" = q and p.status = 'Terverifikasi')) then
        raise exception 'Verifikasi langkah desa sebelumnya terlebih dahulu.' using errcode = '23514';
      end if;
      new."verifiedAt" := now(); new."verifiedBy" := auth.uid(); new."reviewNote" := ''; review := '';
    elsif new.status = 'Dikembalikan' and old.status in ('Dilaporkan', 'Terverifikasi') then
      if review = '' then raise exception 'Catatan pengembalian wajib diisi.' using errcode = '23514'; end if;
      if exists(select 1 from public.village_progress p join public.stages n on n.id = p."stageId"
          where p."villageId" = old."villageId" and p.year = old.year and old."stageId" = any(n.prerequisites) and p.status = 'Terverifikasi') then
        raise exception 'Kembalikan laporan langkah berikutnya terlebih dahulu.' using errcode = '23514';
      end if;
      new."reviewNote" := review; new."verifiedAt" := null; new."verifiedBy" := null;
    else
      raise exception 'Perpindahan status laporan desa dari % ke % tidak diizinkan.', old.status, new.status using errcode = '23514';
    end if;
  end if;
  new.history := old.history || private.history_entry(new.status, old.status, review);
  return new;
end $$;
create trigger guard_village_progress before insert or update or delete on public.village_progress
  for each row execute function private.guard_village_progress();

-- Laporan yang dikembalikan diberitahukan ke PD pembina. Laporan baru cukup tampil di kotak masuk agar
-- notifikasi tidak penuh oleh ratusan laporan desa.
create function private.notify_village_progress() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'Dikembalikan' or old.status = 'Dikembalikan' then return null; end if;
  perform private.notify('DIKEMBALIKAN', s.name || ' · Desa ' || v.name || ' TA ' || new.year || ' dikembalikan: ' || new."reviewNote",
    '/perencanaan?section=desa', v."opdId")
  from public.villages v, public.stages s where v.id = new."villageId" and s.id = new."stageId";
  return null;
end $$;
create trigger notify_village_progress after update of status on public.village_progress
  for each row execute function private.notify_village_progress();

-- 4. Hak akses. PD hanya melihat desa binaannya; role lintas OPD melihat seluruh desa.
create function private.can_read_village(village_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.villages v where v.id = village_id and private.can_read_opd(v."opdId"))
$$;
create function private.can_access_village_progress(progress_id text, writing boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.village_progress p join public.villages v on v.id = p."villageId" join public.stages s on s.id = p."stageId"
    where p.id = progress_id and case when writing
      then p.status <> 'Terverifikasi' and (private.has_stage_role(s.author, v."opdId") or private.has_stage_role(s.approver, v."opdId"))
      else private.can_read_opd(v."opdId") end)
$$;
do $$ declare t text; begin
  foreach t in array array['villages','village_progress'] loop
    execute format('create trigger version_record before update on public.%I for each row execute function private.bump_version()', t);
    execute format('create trigger audit_record after insert or update or delete on public.%I for each row execute function private.audit_change()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
create policy village_read on public.villages for select to authenticated using (private.can_read_opd("opdId"));
create policy village_write on public.villages for all to authenticated
  using (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK')) with check (private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK'));
create policy village_progress_read on public.village_progress for select to authenticated using (private.can_read_village("villageId"));
create policy village_progress_write on public.village_progress for all to authenticated
  using (private.can_read_village("villageId")) with check (private.can_read_village("villageId"));

drop policy evidence_read on public.evidence;
drop policy evidence_insert on public.evidence;
drop policy evidence_delete on public.evidence;
create policy evidence_read on public.evidence for select to authenticated
  using (case when "villageProgressId" is not null then private.can_access_village_progress("villageProgressId")
    else private.can_access_attachment("activityId", "lhpId", "documentId", "reportId", "decisionId") end);
create policy evidence_insert on public.evidence for insert to authenticated
  with check (created_by = auth.uid() and case when "villageProgressId" is not null then private.can_access_village_progress("villageProgressId", true)
    else private.can_access_attachment("activityId", "lhpId", "documentId", "reportId", "decisionId", true) end);
create policy evidence_delete on public.evidence for delete to authenticated
  using (case when "villageProgressId" is not null then private.can_access_village_progress("villageProgressId", true)
    else private.can_access_attachment("activityId", "lhpId", "documentId", "reportId", "decisionId", true) end);
drop policy kskk_file_insert on storage.objects;
drop policy kskk_file_delete on storage.objects;
create policy kskk_file_insert on storage.objects for insert to authenticated with check (bucket_id = 'kskk-evidence' and exists(
  select 1 from public.evidence e where e.path = storage.objects.name and e.created_by = auth.uid()
    and case when e."villageProgressId" is not null then private.can_access_village_progress(e."villageProgressId", true)
      else private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", true) end));
create policy kskk_file_delete on storage.objects for delete to authenticated using (bucket_id = 'kskk-evidence' and exists(
  select 1 from public.evidence e where e.path = storage.objects.name
    and case when e."villageProgressId" is not null then private.can_access_village_progress(e."villageProgressId", true)
      else private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", true) end));

revoke all on function private.guard_village_progress(), private.notify_village_progress(),
  private.can_read_village(text), private.can_access_village_progress(text, boolean) from public, anon;
grant execute on function private.can_read_village(text), private.can_access_village_progress(text, boolean) to authenticated;

-- 5. Penyimpanan atomik mencakup desa dan laporannya (selain daftar tabel, sama dengan 202612100004).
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
        'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','villages','village_progress') then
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

-- 6. Pembaruan otomatis lewat Supabase Realtime.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['villages', 'village_progress'] loop
    if not exists (select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
