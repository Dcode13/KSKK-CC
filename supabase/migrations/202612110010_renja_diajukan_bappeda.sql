-- Langkah 5–6 Renja PD: Bappeda memverifikasi Rancangan Akhir lalu mengajukannya kepada Bupati;
-- Bupati membuka berkasnya dan menetapkan melalui Keputusan Bupati tanpa mengunggah berkas.
--   5. Rancangan Akhir: Kepala PD mengunggah dan mengajukan; Bappeda memverifikasi (langkah 5 selesai)
--      atau mengembalikan untuk revisi.
--   6. Penetapan Renja PD: verifikasi Bappeda otomatis membuat dokumen berstatus Diajukan yang membawa
--      berkas Rancangan Akhir ("sourceId"). Bupati menetapkan dengan nomor Keputusan Bupati atau
--      mengembalikannya kepada Bappeda.
-- Bupati tidak mengunggah berkas pada dokumen yang hanya ditetapkannya; ia mengunggah dokumen yang
-- disusunnya sendiri (SE Bupati).

-- 1. Dokumen dapat membawa berkas dokumen tahapan sebelumnya. Kolom ini hanya diisi sistem.
alter table public.stage_documents add column "sourceId" text references public.stage_documents(id);
comment on column public.stage_documents."sourceId" is
  'Dokumen asal yang berkasnya dibawa, mis. Rancangan Akhir Renja PD untuk Penetapan Renja PD. Diisi sistem.';

-- 2. Peran langkah 5 dan 6.
update public.stages
   set verifier = null, approver = 'BAPPEDA',
       "dueNote" = 'Bersamaan dengan Musrenbang RKPD (maks. 15 Mei N-1). Setelah Forum Konsultasi Publik dan Musrenbang, Kepala PD mengunggah Rancangan Akhir; Bappeda memverifikasi keselarasan dengan RKPD lalu mengajukannya kepada Bupati'
 where id = 'rancangan-akhir-renja-pd';
update public.stages
   set author = 'BAPPEDA', verifier = null, approver = 'BUPATI',
       "dueNote" = 'Diajukan Bappeda setelah memverifikasi Rancangan Akhir; Bupati membuka berkasnya dan menetapkan melalui Keputusan Bupati'
 where id = 'renja-pd';

-- 3. Penjaga alur dokumen: "sourceId" hanya diisi sistem, dan berkas dokumen asal memenuhi syarat
--    lampiran saat mengajukan dan menetapkan.
create or replace function private.guard_stage_document() returns trigger language plpgsql set search_path = '' as $$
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
    new."reviewNote" := ''; new."decreeNumber" := ''; new."sourceId" := null;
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
  new."reviewNote" := old."reviewNote"; new."decreeNumber" := old."decreeNumber"; new."sourceId" := old."sourceId";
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
    if not exists(select 1 from public.evidence where "documentId" in (old.id, old."sourceId")) then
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
    if not exists(select 1 from public.evidence where "documentId" in (old.id, old."sourceId")) then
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

-- 4. Verifikasi Bappeda atas Rancangan Akhir mengajukan Penetapan Renja PD kepada Bupati.
--    Dokumen yang dikembalikan Bupati (Revisi) atau draf Bappeda diajukan ulang dengan berkas terbaru.
create function private.submit_renja_to_bupati() returns trigger language plpgsql security definer set search_path = '' as $$
declare unit text; doc_id text; inserted boolean;
begin
  if new."stageId" <> 'rancangan-akhir-renja-pd' or new.status <> 'Ditetapkan' or old.status = 'Ditetapkan' then
    return null;
  end if;
  select short into unit from public.opd where id = new."opdId";
  insert into public.stage_documents as d (id, "stageId", year, "opdId", title, note, status,
      "submittedAt", "submittedBy", "sourceId", history)
  values (gen_random_uuid()::text, 'renja-pd', new.year, new."opdId",
      'Keputusan Bupati tentang Renja PD ' || coalesce(unit, new."opdId") || ' TA ' || new.year,
      'Rancangan Akhir yang diverifikasi Bappeda: ' || new.title, 'Diajukan', now(), auth.uid(), new.id,
      jsonb_build_array(private.history_entry('Diajukan', null, 'Rancangan Akhir diverifikasi Bappeda dan diajukan kepada Bupati')))
  on conflict ("stageId", year, "opdId") do update
     set status = 'Diajukan', "sourceId" = excluded."sourceId", "submittedAt" = excluded."submittedAt",
         "submittedBy" = excluded."submittedBy", "reviewNote" = '', history = d.history || excluded.history
   where d.status in ('Draf', 'Revisi')
  returning d.id, (d.xmax = 0) into doc_id, inserted;
  -- Pengajuan ulang sudah diberi tahu oleh notify_stage_document; dokumen baru diberi tahu di sini.
  if inserted then
    perform private.notify('DIAJUKAN', 'Penetapan Renja PD · ' || coalesce(unit, new."opdId") || ' TA ' || new.year
      || ' diajukan Bappeda dan menunggu penetapan Bupati.', '/alur-kerja?doc=' || doc_id, new."opdId");
  end if;
  return null;
end $$;
revoke all on function private.submit_renja_to_bupati() from public, anon, authenticated;
create trigger submit_renja_to_bupati after update of status on public.stage_documents
  for each row execute function private.submit_renja_to_bupati();

-- 5. Penetap tidak mengunggah berkas bila penetapnya Bupati dan Bupati bukan penyusunnya:
--    Bupati membuka berkas yang diajukan lalu menetapkan.
create or replace function private.can_access_attachment(activity_id text, lhp_id text, document_id text, report_id text, decision_id text, writing boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when activity_id is not null or lhp_id is not null then private.can_access_evidence(activity_id, lhp_id, writing)
    when document_id is not null then exists(select 1 from public.stage_documents d join public.stages s on s.id = d."stageId" where d.id = document_id and
      case when writing then d.status <> 'Ditetapkan' and (private.has_stage_role(s.author, d."opdId")
        or (s.approver <> 'BUPATI' and private.has_stage_role(s.approver, d."opdId"))
        or (s.verifier is not null and private.has_stage_role(s.verifier, d."opdId")))
      else private.current_role() is not null and (d."opdId" is null or private.can_read_opd(d."opdId")) end)
    when report_id is not null then exists(select 1 from public.kskk_reports r where r.id = report_id and
      case when writing then r.status = 'Draf' and private.has_stage_role('OPD', r."opdId") else private.can_read_opd(r."opdId") end)
    when decision_id is not null then exists(select 1 from public.kskk_decisions k where k.id = decision_id and
      case when writing then k.status = 'Diusulkan' and private.current_role() in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah')
      else private.can_read_opd(k."opdId") and private.current_role() not in ('Bappeda', 'BPKAD/TAPD') end)
    else false end
$$;
