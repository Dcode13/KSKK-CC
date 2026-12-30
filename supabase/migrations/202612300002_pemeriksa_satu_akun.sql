-- Satu pejabat memakai satu akun. Kepala PD yang juga memeriksa dimensi Instrumen Monev mendapat tugas itu
-- di profilnya, sehingga tidak perlu akun pemeriksa terpisah. Pemeriksa yang bukan Kepala PD (Kabag PBJ dan
-- para Asisten) tetap memakai role 'Pemeriksa D0x'.
-- Migrasi ini tidak menghapus akun. Penggabungan akun lama ada di supabase/setup/06_gabung_akun_pemeriksa.sql.
alter table public.profiles add column "reviewDimensions" text[] not null default '{}';
alter table public.profiles add constraint profiles_tugas_pemeriksa check (
  "reviewDimensions" <@ array['D01','D02','D03','D04','D05','D06','D07','D08','D09']
  and ("reviewDimensions" = '{}' or role = 'Kepala OPD'));
-- Pengguna hanya dapat mengubah nama profilnya; kolom ini cukup dibaca.
grant select ("reviewDimensions") on public.profiles to authenticated;

-- Dimensi yang diperiksa akun aktif, dari role atau dari tugas tambahan Kepala PD.
-- private.review_dimension() tetap berarti role pemeriksa murni: kebijakan restrictive memakainya
-- untuk membatasi akun itu pada dimensinya, sedangkan Kepala PD tetap membaca data PD-nya sendiri.
create function private.review_dimensions() returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce((select case when p.role::text ~ '^Pemeriksa D0[1-9]$' then array[right(p.role::text, 3)]
      else p."reviewDimensions" end
    from public.profiles p where p.id = (select auth.uid()) and p.active), '{}')
$$;
revoke all on function private.review_dimensions() from public, anon;
grant execute on function private.review_dimensions() to authenticated;

create or replace function private.has_stage_role(code text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and (
    p.role = 'Admin KSKK'
    or (code = 'BUPATI' and p.role = 'Pimpinan Daerah')
    or (code = 'SEKDA' and p.role = 'Sekretaris Daerah')
    or (code ~ '^D0[1-9]$' and (p.role::text = 'Pemeriksa ' || code or code = any(p."reviewDimensions")))
    or (code = 'TIM_RENJA' and p.role in ('Operator OPD', 'Tim Penyusun Renja') and p."opdId" = opd_id)
    or (code = 'BAPPEDA' and p.role = 'Bappeda')
    or (code = 'BPKAD' and p.role = 'BPKAD/TAPD')
    or (code = 'APIP' and p.role = 'Inspektorat/APIP')
    or (code = 'OPD' and p.role in ('Kepala OPD', 'Operator OPD') and p."opdId" = opd_id)
    or (code = 'KEPALA_OPD' and p.role = 'Kepala OPD' and p."opdId" = opd_id)))
$$;

-- Cakupan tahapan per dimensi tidak berubah; yang berubah hanya sumber dimensinya.
create or replace function private.reviews_stage(stage_id text) returns boolean language sql stable set search_path = '' as $$
  select exists(select from unnest(private.review_dimensions()) as dimension where case dimension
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
    else false end)
$$;

alter policy reviewer_opd on public.opd using (private.review_dimensions() <> '{}');
alter policy reviewer_records on public.instrument_records
  using (left("stepId", 3) = any(private.review_dimensions())) with check (left("stepId", 3) = any(private.review_dimensions()));
alter policy reviewer_stage_entries on public.instrument_stage_entries
  using (left("stepId", 3) = any(private.review_dimensions())) with check (left("stepId", 3) = any(private.review_dimensions()));
alter policy reviewer_villages on public.villages using (private.review_dimensions() && array['D01','D02']);
alter policy reviewer_findings on public.lhp using ('D08' = any(private.review_dimensions()));
alter policy reviewer_reports on public.kskk_reports using ('D09' = any(private.review_dimensions()));
alter policy reviewer_evaluation on public.kskk_reports
  using ('D09' = any(private.review_dimensions())) with check ('D09' = any(private.review_dimensions()));
alter policy reviewer_decisions on public.kskk_decisions using ('D09' = any(private.review_dimensions()));
alter policy reviewer_scores on public.instrument_scores using (private.review_dimensions() <> '{}');
alter policy apbd_read on public.apbd_entries using (
  private.can_write_opd("opdId") or (status <> 'Draf' and (
    (private.can_read_opd("opdId") and private.current_role() <> 'Tim Penyusun Renja')
    or private.review_dimensions() && private.apbd_dimensions("checkCode"))));
alter policy apbd_update on public.apbd_entries
  using (private.can_write_opd("opdId") or reviewer = any(private.review_dimensions()))
  with check (private.can_write_opd("opdId") or reviewer = any(private.review_dimensions()));

-- Kepala PD membaca berkas PD-nya dan berkas dimensi yang diperiksanya; pemeriksa murni hanya yang kedua.
alter policy evidence_read on public.evidence using (
  (private.review_dimension() is null and private.can_access_file(evidence))
  or (private.review_dimensions() <> '{}' and (
    exists(select from public.instrument_records r where r.id = "instrumentRecordId")
    or exists(select from public.stage_documents d where d.id = "documentId")
    or exists(select from public.village_progress v where v.id = "villageProgressId")
    or exists(select from public.lhp l where l.id = "lhpId")
    or exists(select from public.kskk_reports r where r.id = "reportId")
    or exists(select from public.kskk_decisions k where k.id = "decisionId"))));
alter policy apbd_reviewer_files on public.evidence using (
  "apbdEntryId" is not null and private.review_dimensions() <> '{}'
  and exists(select from public.apbd_entries a where a.id = "apbdEntryId"));

create or replace function private.guard_apbd_entry() returns trigger language plpgsql set search_path = '' as $$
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
  elsif old.status = 'Diajukan' and old.reviewer = any(private.review_dimensions())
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
