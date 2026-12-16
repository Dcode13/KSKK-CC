-- Peran lama hanya dikenali untuk kompatibilitas riwayat dan kebijakan lama.
-- Penghapusan pengguna Auth dilakukan terpisah agar migrasi tidak menghapus akun instalasi lain.
update public.profiles set active = false where role = 'Tim Pengendali KSKK';
alter table public.profiles add constraint profiles_pemeriksa
  check ((role <> 'Tim Pengendali KSKK' or not active)
    and (role::text !~ '^Pemeriksa D0[1-9]$' or "opdId" is null));

create function private.review_dimension() returns text language sql stable set search_path = '' as $$
  select substring(private.current_role()::text from '^Pemeriksa (D0[1-9])$')
$$;
revoke all on function private.review_dimension() from public, anon;
grant execute on function private.review_dimension() to authenticated;

-- TIM tetap dipakai secara internal untuk tugas administratif. Pemeriksa tidak mendapat hak tersebut.
create or replace function private.has_stage_role(code text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and (
    p.role = 'Admin KSKK'
    or (code = 'BUPATI' and p.role = 'Pimpinan Daerah')
    or (code = 'SEKDA' and p.role = 'Sekretaris Daerah')
    or (code ~ '^D0[1-9]$' and p.role::text = 'Pemeriksa ' || code)
    or (code = 'TIM_RENJA' and p.role in ('Operator OPD', 'Tim Penyusun Renja') and p."opdId" = opd_id)
    or (code = 'BAPPEDA' and p.role = 'Bappeda')
    or (code = 'BPKAD' and p.role = 'BPKAD/TAPD')
    or (code = 'APIP' and p.role = 'Inspektorat/APIP')
    or (code = 'OPD' and p.role in ('Kepala OPD', 'Operator OPD') and p."opdId" = opd_id)
    or (code = 'KEPALA_OPD' and p.role = 'Kepala OPD' and p."opdId" = opd_id)))
$$;

-- Pemeriksa ditentukan oleh ID langkah. Penyusun tetap sesuai master.
alter table public.instrument_steps drop constraint instrument_steps_approver_check;
update public.instrument_steps set approver = left(id,3);
alter table public.instrument_steps add constraint instrument_steps_approver_check
  check (approver = left(id,3) and approver ~ '^D0[1-9]$');

-- Hanya cakupan baca yang diperlukan untuk memeriksa bukti lintas PD.
create policy reviewer_opd on public.opd for select to authenticated using (private.review_dimension() is not null);
create policy reviewer_records on public.instrument_records for all to authenticated
  using (private.review_dimension() = left("stepId",3)) with check (private.review_dimension() = left("stepId",3));
create policy reviewer_records_scope on public.instrument_records as restrictive for all to authenticated
  using (private.review_dimension() is null or private.review_dimension() = left("stepId",3))
  with check (private.review_dimension() is null or private.review_dimension() = left("stepId",3));

-- Tahapan sumber instrumen mengikuti recordedIn, partOfStage dan tahapan pendukung.
-- Penetapan dokumen sumber tetap mengikuti alur resminya.
create function private.reviews_stage(stage_id text) returns boolean language sql stable set search_path = '' as $$
  select case private.review_dimension()
    when 'D01' then stage_id like 'rpjmd-%' or stage_id like 'renstra-%' or stage_id like 'data-sektoral-%'
      or stage_id in ('sk-tim-rkpd','rancangan-rkpd','musrenbang-rkpd','perbup-rkpd','se-renja','sop-rkpd-renja',
        'sk-tim-renja-pd','rancangan-renja-pd','rancangan-akhir-renja-pd','renja-pd','pokir-dprd','musdes','rkpdes')
    when 'D02' then stage_id like 'apbdes-%' or stage_id like 'apbdp-%' or stage_id like '%ssh%'
      or stage_id in ('kua-ppas','rka-pd','perda-apbd','dpa-pd')
    when 'D03' then stage_id in ('sk-pengelola','rup','dokumen-pemilihan')
    when 'D06' then stage_id = 'inventarisasi-aset'
    when 'D08' then stage_id in ('rup','dokumen-pemilihan')
    when 'D09' then stage_id in ('lkpj','tutup-buku','rekonsiliasi','lk-opd','lkpd','perda-pertanggungjawaban',
      'data-kinerja-pd','lakip','lppd-pd','lppd')
    else false end
$$;
revoke all on function private.reviews_stage(text) from public, anon;
grant execute on function private.reviews_stage(text) to authenticated;
create policy reviewer_documents on public.stage_documents for select to authenticated
  using (private.reviews_stage("stageId"));
create policy reviewer_documents_scope on public.stage_documents as restrictive for select to authenticated
  using (private.review_dimension() is null or private.reviews_stage("stageId"));
create policy reviewer_villages on public.villages for select to authenticated
  using (private.review_dimension() in ('D01','D02'));
create policy reviewer_progress on public.village_progress for select to authenticated
  using (private.reviews_stage("stageId"));
create policy reviewer_findings on public.lhp for select to authenticated using (private.review_dimension() = 'D08');
create policy reviewer_reports on public.kskk_reports for select to authenticated using (private.review_dimension() = 'D09');
create policy reviewer_evaluation on public.kskk_reports for update to authenticated
  using (private.review_dimension() = 'D09') with check (private.review_dimension() = 'D09');
create policy reviewer_decisions on public.kskk_decisions for select to authenticated using (private.review_dimension() = 'D09');

-- Hak baca berkas mengikuti RLS induk, termasuk dokumen tingkat kabupaten.
-- Pemeriksa tidak bisa mengganti bukti yang diperiksanya.
alter policy evidence_read on public.evidence using (
  case when private.review_dimension() is null then private.can_access_file(evidence)
  else exists(select from public.instrument_records r where r.id = "instrumentRecordId")
    or exists(select from public.stage_documents d where d.id = "documentId")
    or exists(select from public.village_progress v where v.id = "villageProgressId")
    or exists(select from public.lhp l where l.id = "lhpId")
    or exists(select from public.kskk_reports r where r.id = "reportId")
    or exists(select from public.kskk_decisions k where k.id = "decisionId") end);
create or replace function private.can_access_instrument_record(record_id text, writing boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.instrument_records r join public.instrument_steps s on s.id = r."stepId"
    where r.id = record_id and case when writing
      then private.current_role() = 'Admin KSKK' or (r.status <> 'Terverifikasi'
        and private.has_stage_role(s.author, r."opdId"))
      else private.current_role() is not null and (r."opdId" is null or private.can_read_opd(r."opdId")) end)
$$;

-- Rekap skor lintas dimensi dapat dibaca. Penilaian tiap langkah dibatasi pada dimensi akun.
create policy reviewer_scores on public.instrument_scores for select to authenticated using (private.review_dimension() is not null);
alter policy instrument_score_insert on public.instrument_scores with check (private.has_stage_role(left("stepId",3),null));
alter policy instrument_score_update on public.instrument_scores using (private.has_stage_role(left("stepId",3),null))
  with check (private.has_stage_role(left("stepId",3),null));
alter policy instrument_score_delete on public.instrument_scores using (private.has_stage_role(left("stepId",3),null));
create or replace function private.guard_instrument_score() returns trigger language plpgsql set search_path = '' as $$
declare s public.instrument_steps; r public.instrument_records; scope text;
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if not private.has_stage_role(left(coalesce(old."stepId",new."stepId"),3), null) then
    raise exception 'Skor instrumen ditetapkan oleh pemeriksa dimensi.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.note := trim(new.note);
  if tg_op = 'UPDATE' then
    if (new."stepId", new.year, new."opdId", new.period, new."recordId")
      is distinct from (old."stepId", old.year, old."opdId", old.period, old."recordId") then
      raise exception 'Langkah, tahun, dan unit yang dinilai tidak dapat diubah.' using errcode = '42501';
    end if;
    new.history := old.history;
    if (new.applicable, new.speed, new.accuracy, new.note) is distinct from (old.applicable, old.speed, old.accuracy, old.note) then
      new.history := old.history || private.history_entry(private.score_label(new), private.score_label(old), new.note);
    end if;
    return new;
  end if;
  scope := private.instrument_scope(new."stepId");
  if scope is null then raise exception 'Langkah instrumen tidak dikenal.' using errcode = '23514'; end if;
  if (scope = 'opd') <> (new."opdId" is not null) then
    raise exception 'Unit yang dinilai tidak sesuai dengan cakupan langkahnya.' using errcode = '23514';
  end if;
  select * into s from public.instrument_steps where id = new."stepId";
  if new.period <> '' and (s.id is null or s."objectLabel" <> '' or not private.valid_period(s.frequency, new.period)) then
    raise exception 'Periode tidak sesuai dengan frekuensi langkah.' using errcode = '23514';
  end if;
  if new."recordId" is not null then
    select * into r from public.instrument_records where id = new."recordId";
    if r.id is null or s."objectLabel" = '' or r."stepId" <> new."stepId" or r."opdId" is distinct from new."opdId"
      or r.year::integer <> new.year::integer - s."yearOffset" then
      raise exception 'Catatan yang dinilai tidak sesuai dengan langkah, unit, atau tahunnya.' using errcode = '23514';
    end if;
  end if;
  new.history := jsonb_build_array(private.history_entry(private.score_label(new), null, new.note));
  return new;
end $$;
create or replace function private.guard_report() returns trigger language plpgsql set search_path = '' as $$
declare ind record; cfg public.settings; tim boolean := private.has_stage_role('D09', null);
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
    if not tim then raise exception 'Evaluasi dilakukan oleh Pemeriksa Pelaporan.' using errcode = '42501'; end if;
    if new.category is null then raise exception 'Pilih kategori hasil evaluasi.' using errcode = '23514'; end if;
    new.note := old.note; new."evaluatedAt" := now(); new."evaluatedBy" := auth.uid();
  elsif old.status = 'Dikirim' and new.status = 'Draf' then
    if not tim then raise exception 'Pengembalian laporan dilakukan oleh Pemeriksa Pelaporan.' using errcode = '42501'; end if;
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
create or replace function private.notify_report() returns trigger language plpgsql security definer set search_path = '' as $$
declare unit text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select short into unit from public.opd where id = new."opdId";
  perform private.notify(upper(new.status), 'Laporan KSKK PD ' || unit || ' periode ' || new.period || case new.status
      when 'Dikirim' then ' dikirim dan menunggu evaluasi Pemeriksa Pelaporan.'
      when 'Dievaluasi' then ' telah dievaluasi: ' || new.category || '.'
      else ' dikembalikan untuk diperbaiki.' end,
    '/evaluasi?tab=laporan&period=' || new.period, new."opdId");
  return null;
end $$;
