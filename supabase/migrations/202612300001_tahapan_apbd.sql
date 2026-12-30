-- Dimensi yang memantau setiap titik pada siklus tahun kerja 2027.
-- tests/apbd-db.test.ts membandingkan daftar ini dengan siklus-apbd-2027.json.
create function private.apbd_dimensions(code text) returns text[] language sql immutable set search_path = '' as $$
  select case code
    when 'P1.1' then array['D01']
    when 'P1.2' then array['D01']
    when 'P2.1' then array['D01']
    when 'P2.2' then array['D01']
    when 'P2.3' then array['D01']
    when 'P3.1' then array['D01','D08']
    when 'P3.2' then array['D01']
    when 'P4.1' then array['D02','D07']
    when 'P4.2' then array['D02']
    when 'P5.1' then array['D02','D06']
    when 'P5.2' then array['D02']
    when 'P5.3' then array['D02']
    when 'P6.1' then array['D02','D08']
    when 'P6.2' then array['D02']
    when 'L1.1' then array['D03','D08']
    when 'L1.2' then array['D03','D08']
    when 'L2.1' then array['D03','D08']
    when 'L2.2' then array['D03']
    when 'L2.3' then array['D08','D09']
    when 'L2.4' then array['D09']
    when 'L3.1' then array['D03']
    when 'L3.2' then array['D03','D08','D02']
    when 'L4.1' then array['D01','D02']
    when 'L4.2' then array['D02']
    when 'L4.3' then array['D02','D08']
    when 'L4.4' then array['D09','D08']
    when 'L5.1' then array['D03']
    when 'L5.2' then array['D03','D08']
    when 'L6.1' then array['D08','D09']
    when 'L6.2' then array['D06','D08']
    when 'L6.3' then array['D08','D09']
    else array[]::text[] end
$$;
revoke all on function private.apbd_dimensions(text) from public, anon;
grant execute on function private.apbd_dimensions(text) to authenticated;

create table public.apbd_entries (
  id text primary key default gen_random_uuid()::text check (id ~ '^[a-zA-Z0-9_-]{1,80}$'),
  year text not null default '2027' check (year = '2027'),
  "opdId" text not null references public.opd(id),
  "checkCode" text not null,
  activity text not null check (length(trim(activity)) between 1 and 250),
  "completedOn" date not null,
  result text not null check (length(trim(result)) between 1 and 2000),
  reviewer text not null check (reviewer = any(private.apbd_dimensions("checkCode"))),
  status text not null default 'Draf' check (status in ('Draf','Diajukan','Dikembalikan','Terverifikasi')),
  "reviewNote" text not null default '' check (length("reviewNote") <= 2000),
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index apbd_entries_unit on public.apbd_entries ("opdId", "checkCode");
create index apbd_entries_review on public.apbd_entries (reviewer, status);
alter table public.apbd_entries enable row level security;
revoke all on public.apbd_entries from anon, authenticated;
grant select, insert, update on public.apbd_entries to authenticated;
create policy apbd_read on public.apbd_entries for select to authenticated using (
  private.can_write_opd("opdId") or (status <> 'Draf' and (
    (private.can_read_opd("opdId") and private.current_role() <> 'Tim Penyusun Renja')
    or private.review_dimension() = any(private.apbd_dimensions("checkCode"))
  ))
);
create policy apbd_insert on public.apbd_entries for insert to authenticated
  with check (private.can_write_opd("opdId") and status = 'Draf');
create policy apbd_update on public.apbd_entries for update to authenticated
  using (private.can_write_opd("opdId") or private.review_dimension() = reviewer)
  with check (private.can_write_opd("opdId") or private.review_dimension() = reviewer);

-- Lampiran tetap di bucket privat yang sama. Kebijakan Storage memanggil can_access_file.
alter table public.evidence
  add column "apbdEntryId" text references public.apbd_entries(id),
  drop constraint evidence_parent, drop constraint evidence_path,
  add constraint evidence_parent check (
    num_nonnulls("activityId", "lhpId", "documentId", "reportId", "decisionId", "villageProgressId",
                 "instrumentRecordId","apbdEntryId") = 1),
  add constraint evidence_path check (path = coalesce(
    'activities/' || "activityId", 'lhp/' || replace("lhpId", '/', '_'), 'documents/' || "documentId",
    'reports/' || "reportId", 'decisions/' || "decisionId", 'villages/' || "villageProgressId",
    'instruments/' || "instrumentRecordId", 'apbd/' || "apbdEntryId") || '/' || id);
create index evidence_apbd_entry on public.evidence("apbdEntryId");

create or replace function private.can_access_file(e public.evidence, writing boolean default false)
  returns boolean language sql stable set search_path = '' as $$
  select case
    when e."apbdEntryId" is not null then exists (
      select from public.apbd_entries a where a.id = e."apbdEntryId"
        and (not writing or (private.can_write_opd(a."opdId") and a.status in ('Draf','Dikembalikan'))))
    when e."instrumentRecordId" is not null then private.can_access_instrument_record(e."instrumentRecordId", writing)
    when e."villageProgressId" is not null then private.can_access_village_progress(e."villageProgressId", writing)
    else private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", writing) end
$$;
create policy apbd_reviewer_files on public.evidence for select to authenticated using (
  "apbdEntryId" is not null and private.review_dimension() is not null
  and exists(select from public.apbd_entries a where a.id = "apbdEntryId")
);

create function private.guard_apbd_entry() returns trigger language plpgsql set search_path = '' as $$
begin
  new.activity := trim(new.activity);
  new.result := trim(new.result);
  new."reviewNote" := trim(new."reviewNote");
  if tg_op = 'INSERT' then
    if new.status <> 'Draf' or not private.can_write_opd(new."opdId") then
      raise exception 'Pengisian dimulai dengan draf PD sendiri.' using errcode = '42501';
    end if;
    new."reviewNote" := '';
    new.history := jsonb_build_array(private.history_entry('Draf', null, ''));
    return new;
  end if;
  if (new.id, new.year, new."opdId", new."checkCode") is distinct from
     (old.id, old.year, old."opdId", old."checkCode") then
    raise exception 'Identitas subkegiatan tidak dapat dipindah.' using errcode = '42501';
  end if;

  if old.status in ('Draf','Dikembalikan') and private.can_write_opd(old."opdId") then
    new."reviewNote" := old."reviewNote";
    if new.status = old.status then
      new.history := old.history;
      return new;
    end if;
    if new.status <> 'Diajukan' then
      raise exception 'PD hanya dapat mengajukan bukti.' using errcode = '42501';
    end if;
    -- Nama berkas tercatat sebelum unggahan ke Storage selesai.
    if not exists(select from public.evidence where "apbdEntryId" = old.id)
      or exists(select from public.evidence e where e."apbdEntryId" = old.id
        and not exists(select from storage.objects o where o.bucket_id = 'kskk-evidence' and o.name = e.path)) then
      raise exception 'Lengkapi unggahan bukti sebelum mengirim subkegiatan.';
    end if;
    new."reviewNote" := '';
  elsif old.status = 'Diajukan' and private.review_dimension() = old.reviewer
    and new.status in ('Terverifikasi','Dikembalikan') then
    if (new.activity, new."completedOn", new.result, new.reviewer) is distinct from
       (old.activity, old."completedOn", old.result, old.reviewer) then
      raise exception 'Pemeriksa tidak boleh mengubah isian PD.' using errcode = '42501';
    end if;
    if new.status = 'Dikembalikan' and new."reviewNote" = '' then
      raise exception 'Catatan pengembalian wajib diisi.' using errcode = '23514';
    end if;
  else
    raise exception 'Tindakan tidak sesuai dengan status atau penugasan pemeriksa.' using errcode = '42501';
  end if;
  new.history := old.history || private.history_entry(new.status, old.status, new."reviewNote");
  return new;
end $$;
revoke all on function private.guard_apbd_entry() from public, anon;
create trigger guard_apbd_entry before insert or update on public.apbd_entries
  for each row execute function private.guard_apbd_entry();
create trigger version_record before update on public.apbd_entries for each row execute function private.bump_version();
create trigger audit_record after insert or update on public.apbd_entries for each row execute function private.audit_change();

create or replace function private.savable_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['activities','milestones','warnings','procurement','lhp','settings','section_rows',
    'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','villages','village_progress',
    'instrument_steps','instrument_records','instrument_scores','instrument_stage_entries','apbd_entries']
$$;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.apbd_entries;
  end if;
end $$;
