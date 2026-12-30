-- Draf dokumen yang dimintakan persetujuan pimpinan, di luar 76 tahapan resmi pada tabel stages.
-- Persetujuan berjalan berurutan menurut jenjang: Kepala PD, Bapperida, Badan Keuangan, Inspektorat, Sekda, lalu Bupati.
create table public.approval_drafts (
  id text primary key default gen_random_uuid()::text check (id ~ '^[a-zA-Z0-9_-]{1,80}$'),
  -- PD pengusul; kosong untuk akun tingkat kabupaten. Diisi guard dari profil pembuatnya.
  "opdId" text references public.opd(id),
  "createdBy" uuid references auth.users(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 250),
  note text not null default '' check (length(note) <= 2000),
  approvers text[] not null check (cardinality(approvers) > 0
    and approvers <@ array['KEPALA_OPD','BAPPEDA','BPKAD','APIP','SEKDA','BUPATI']),
  -- Jumlah persetujuan yang sudah diberikan; penyetuju berikutnya adalah approvers[step + 1].
  step smallint not null default 0 check (step between 0 and cardinality(approvers)),
  status text not null default 'Draf' check (status in ('Draf','Diajukan','Dikembalikan','Disetujui')),
  "reviewNote" text not null default '' check (length("reviewNote") <= 2000),
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ("opdId" is not null or not 'KEPALA_OPD' = any(approvers)),
  check ((status = 'Disetujui') = (step = cardinality(approvers)))
);
create index approval_drafts_unit on public.approval_drafts ("opdId", status);
alter table public.approval_drafts enable row level security;
revoke all on public.approval_drafts from anon, authenticated;
grant select, insert, update, delete on public.approval_drafts to authenticated;

create function private.owns_draft(created_by uuid, opd_id text) returns boolean language sql stable set search_path = '' as $$
  select private.current_role() is not null and (created_by = (select auth.uid()) or private.can_write_opd(opd_id))
$$;
create function private.approves_draft(approvers text[], opd_id text) returns boolean language sql stable set search_path = '' as $$
  select exists(select from unnest(approvers) as code where private.has_stage_role(code, opd_id))
$$;
revoke all on function private.owns_draft(uuid, text), private.approves_draft(text[], text) from public, anon;
grant execute on function private.owns_draft(uuid, text), private.approves_draft(text[], text) to authenticated;

create policy draft_read on public.approval_drafts for select to authenticated using (
  private.owns_draft("createdBy", "opdId") or (status <> 'Draf' and private.approves_draft(approvers, "opdId")));
create policy draft_insert on public.approval_drafts for insert to authenticated
  with check (status = 'Draf' and private.owns_draft("createdBy", "opdId"));
create policy draft_update on public.approval_drafts for update to authenticated
  using (private.owns_draft("createdBy", "opdId") or private.approves_draft(approvers, "opdId"))
  with check (private.owns_draft("createdBy", "opdId") or private.approves_draft(approvers, "opdId"));
create policy draft_delete on public.approval_drafts for delete to authenticated
  using (status in ('Draf','Dikembalikan') and private.owns_draft("createdBy", "opdId"));

alter table public.evidence
  add column "approvalDraftId" text references public.approval_drafts(id),
  drop constraint evidence_parent, drop constraint evidence_path,
  add constraint evidence_parent check (
    num_nonnulls("activityId", "lhpId", "documentId", "reportId", "decisionId", "villageProgressId",
                 "instrumentRecordId", "apbdEntryId", "approvalDraftId") = 1),
  add constraint evidence_path check (path = coalesce(
    'activities/' || "activityId", 'lhp/' || replace("lhpId", '/', '_'), 'documents/' || "documentId",
    'reports/' || "reportId", 'decisions/' || "decisionId", 'villages/' || "villageProgressId",
    'instruments/' || "instrumentRecordId", 'apbd/' || "apbdEntryId", 'approvals/' || "approvalDraftId") || '/' || id);
create index evidence_approval_draft on public.evidence("approvalDraftId");

create or replace function private.can_access_file(e public.evidence, writing boolean default false)
  returns boolean language sql stable set search_path = '' as $$
  select case
    when e."approvalDraftId" is not null then exists (
      select from public.approval_drafts a where a.id = e."approvalDraftId"
        and (not writing or (private.owns_draft(a."createdBy", a."opdId") and a.status in ('Draf','Dikembalikan'))))
    when e."apbdEntryId" is not null then exists (
      select from public.apbd_entries a where a.id = e."apbdEntryId"
        and (not writing or (private.can_write_opd(a."opdId") and a.status in ('Draf','Dikembalikan'))))
    when e."instrumentRecordId" is not null then private.can_access_instrument_record(e."instrumentRecordId", writing)
    when e."villageProgressId" is not null then private.can_access_village_progress(e."villageProgressId", writing)
    else private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", writing) end
$$;
-- evidence_read menutup can_access_file bagi role pemeriksa murni, jadi berkas draf memakai kebijakan sendiri.
create policy draft_files on public.evidence for select to authenticated using (
  "approvalDraftId" is not null and exists(select from public.approval_drafts a where a.id = "approvalDraftId"));

create function private.guard_approval_draft() returns trigger language plpgsql set search_path = '' as $$
declare review text; own boolean;
begin
  if current_user <> 'authenticated' then return new; end if;
  new.title := trim(new.title); new.note := trim(new.note);
  -- Urutan mengikuti jenjang, bukan urutan centang; pilihan ganda dibuang.
  select array_agg(code order by at) into new.approvers
    from unnest(array['KEPALA_OPD','BAPPEDA','BPKAD','APIP','SEKDA','BUPATI']) with ordinality as jenjang(code, at)
    where code = any(new.approvers);
  if new.approvers is null then raise exception 'Pilih pejabat yang menyetujui dokumen.' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then
    if private.current_role() in ('Pimpinan Daerah', 'Tim Penyusun Renja') then
      raise exception 'Akun ini tidak mengajukan draf persetujuan.' using errcode = '42501';
    end if;
    if new.status <> 'Draf' then raise exception 'Draf baru harus berstatus Draf.' using errcode = '23514'; end if;
    new."createdBy" := auth.uid();
    select p."opdId" into new."opdId" from public.profiles p where p.id = auth.uid();
    new.step := 0; new."reviewNote" := '';
    new.history := jsonb_build_array(private.history_entry('Draf', null, ''));
    return new;
  end if;

  if (new.id, new."opdId", new."createdBy") is distinct from (old.id, old."opdId", old."createdBy") then
    raise exception 'Pengusul draf tidak dapat diubah.' using errcode = '42501';
  end if;
  review := trim(new."reviewNote");
  new."reviewNote" := old."reviewNote"; new.step := old.step; new.history := old.history;
  own := private.owns_draft(old."createdBy", old."opdId");
  if old.status in ('Draf','Dikembalikan') then
    if not own then raise exception 'Draf hanya dapat diubah pengusulnya.' using errcode = '42501'; end if;
    if new.status = old.status then return new; end if;
    if new.status <> 'Diajukan' then raise exception 'Draf harus diajukan sebelum disetujui.' using errcode = '23514'; end if;
    if not exists(select from public.evidence where "approvalDraftId" = old.id)
      or exists(select from public.evidence e where e."approvalDraftId" = old.id
        and not exists(select from storage.objects o where o.bucket_id = 'kskk-evidence' and o.name = e.path)) then
      raise exception 'Lengkapi unggahan dokumen sebelum mengajukan.';
    end if;
    new."reviewNote" := ''; review := '';
  elsif old.status = 'Diajukan' and new.status in ('Disetujui','Dikembalikan') then
    if not private.has_stage_role(old.approvers[old.step + 1], old."opdId") then
      raise exception 'Dokumen ini menunggu persetujuan pejabat lain.' using errcode = '42501';
    end if;
    if (new.title, new.note, new.approvers) is distinct from (old.title, old.note, old.approvers) then
      raise exception 'Isi draf tidak dapat diubah saat diputuskan.' using errcode = '42501';
    end if;
    if new.status = 'Dikembalikan' then
      if review = '' then raise exception 'Tuliskan alasan pengembalian.' using errcode = '23514'; end if;
      new."reviewNote" := review; new.step := 0;
    else
      new.step := old.step + 1;
      new.history := old.history || private.history_entry('Disetujui', old.status, review);
      -- Masih ada penyetuju berikutnya: draf tetap Diajukan.
      if new.step < cardinality(old.approvers) then new.status := 'Diajukan'; end if;
      return new;
    end if;
  else
    raise exception 'Draf berstatus % tidak dapat diubah menjadi %.', old.status, new.status using errcode = '42501';
  end if;
  new.history := old.history || private.history_entry(new.status, old.status, review);
  return new;
end $$;
revoke all on function private.guard_approval_draft() from public, anon;
create trigger guard_approval_draft before insert or update on public.approval_drafts
  for each row execute function private.guard_approval_draft();
create trigger version_record before update on public.approval_drafts for each row execute function private.bump_version();
create trigger audit_record after insert or update or delete on public.approval_drafts for each row execute function private.audit_change();

-- Notifikasi tanpa PD terbaca semua akun, jadi draf tingkat kabupaten cukup tampil di halamannya.
create function private.notify_approval_draft() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new."opdId" is null or new.status = old.status or new.status not in ('Dikembalikan','Disetujui') then return null; end if;
  perform private.notify(upper(new.status), new.title || case new.status
    when 'Disetujui' then ' telah disetujui.' else ' dikembalikan: ' || new."reviewNote" end, '/persetujuan', new."opdId");
  return null;
end $$;
revoke all on function private.notify_approval_draft() from public, anon;
create trigger notify_approval_draft after update of status on public.approval_drafts
  for each row execute function private.notify_approval_draft();

create or replace function private.savable_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['activities','milestones','warnings','procurement','lhp','settings','section_rows',
    'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','villages','village_progress',
    'instrument_steps','instrument_records','instrument_scores','instrument_stage_entries','apbd_entries','approval_drafts']
$$;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.approval_drafts;
  end if;
end $$;
