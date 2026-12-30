-- Pemeriksaan setelah migrasi alur kerja KSKK.
-- Jalankan di SQL Editor SETELAH dua migrasi berikut selesai, masing-masing sebagai eksekusi terpisah:
--   1. supabase/migrations/202612100003_workflow_roles.sql
--   2. supabase/migrations/202612100004_workflow.sql
--   3. migrasi 202612110001 s.d. 202612110003 (role Sekda dan alur Renja sesuai pedoman)
--   4. migrasi 202612110006 s.d. 202612110011 (Tim Penyusun Renja PD, pengunggah tiap langkah Renja,
--      verifikasi Rancangan Akhir oleh Bappeda, dan penetapan Renja PD hanya oleh Bupati)
--   5. migrasi 202612110012 (pembaruan otomatis lewat Supabase Realtime)
--   6. migrasi 202612120001 (RPJMD, Renstra PD, Data Sektoral, SSH Perubahan, APBD Perubahan)
--      dan 202612120002 (Musdes, RKPDes, dan APBDes per desa)
--   7. migrasi 202612140001 (master dan catatan 90 langkah Instrumen Monev)
--      dan 202612140002 (skor Instrumen Monev)
--   8. migrasi 202612160001 dan 202612160002 (pemeriksa per dimensi)
--   9. migrasi 202612170001 dan 202612170002 (Tim Pengendali KSKK dihapus dari aturan akses, fungsi,
--      dan keterangan tenggat tahapan)
--  10. migrasi 202612220001 (738 tahapan KSKK 2027) dan 202612220002 (isian tahapan)
--  11. migrasi 202612270001 (SOTK Gorontalo Utara)
--  12. migrasi 202612300001 (subkegiatan dan bukti siklus APBD)
--  13. migrasi 202612300002 (satu akun untuk Kepala PD yang juga pemeriksa) dan 202612300003 (draf persetujuan dokumen)
-- Skrip ini hanya membaca data; tidak ada yang diubah.

-- A. Semua kolom harus bernilai true.
select
  to_regprocedure('private.review_dimensions()') is not null
    and has_column_privilege('authenticated', 'public.profiles', 'reviewDimensions', 'select')
    and not has_column_privilege('authenticated', 'public.profiles', 'reviewDimensions', 'update') as pemeriksa_satu_akun,
  to_regprocedure('private.guard_approval_draft()') is not null
    and 'approval_drafts' = any(private.savable_tables())
    and exists(select from pg_publication_tables where pubname = 'supabase_realtime'
               and schemaname = 'public' and tablename = 'approval_drafts') as draf_persetujuan,
  to_regclass('public.apbd_entries') is not null
    and to_regprocedure('private.guard_apbd_entry()') is not null
    and 'apbd_entries' = any(private.savable_tables())
    and exists(select from pg_attribute where attrelid = 'public.evidence'::regclass
               and attname = 'apbdEntryId' and not attisdropped)
    and exists(select from pg_publication_tables where pubname = 'supabase_realtime'
               and schemaname = 'public' and tablename = 'apbd_entries') as tahapan_apbd,
  (select count(*) = 22 from public.opd
    where "sotkNo" between 1 and 22 and type in ('A', 'B', 'C'))                   as sotk_2026,
  (select count(*) from pg_enum where enumtypid = 'public.kskk_role'::regtype
    and enumlabel ~ '^Pemeriksa D0[1-9]$') = 9
    and not exists(select from public.profiles where role = 'Tim Pengendali KSKK' and active)
    and (select count(distinct approver) from public.instrument_steps) = 9
    and not exists(select from public.instrument_steps where approver <> left(id,3))
    and to_regprocedure('private.review_dimension()') is not null as pemeriksa_dimensi,
  exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = 'kskk_role' and e.enumlabel = 'Bappeda')                as role_bappeda,
  exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = 'kskk_role' and e.enumlabel = 'BPKAD/TAPD')             as role_bpkad,
  exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = 'kskk_role' and e.enumlabel = 'Sekretaris Daerah')      as role_sekda,
  exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = 'kskk_role' and e.enumlabel = 'Tim Penyusun Renja')     as role_tim_penyusun,
  exists (select 1 from public.stages
          where id = 'rancangan-renja-pd' and author = 'TIM_RENJA')                 as rancangan_awal_oleh_tim,
  (select prosrc from pg_proc where oid = 'private.has_stage_role(text,text)'::regprocedure)
    like '%TIM_RENJA'' and p.role in (''Operator OPD''%'                          as operator_tim_penyusun,
  (select array_agg(author order by sort) from public.stages
    where id in ('sk-tim-renja-pd', 'rancangan-renja-pd', 'rancangan-akhir-renja-pd', 'renja-pd'))
    = array['KEPALA_OPD', 'TIM_RENJA', 'KEPALA_OPD', 'BAPPEDA']                    as pengunggah_renja_sesuai,
  to_regprocedure('private.submit_renja_to_bupati()') is not null                   as renja_diajukan_bappeda,
  (select array[verifier, approver] from public.stages where id = 'rancangan-akhir-renja-pd')
    = array['BAPPEDA', 'BUPATI']
    and to_regprocedure('private.decide_rancangan_akhir()') is not null             as renja_ditetapkan_bupati,
  (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'
     and tablename in ('stage_documents', 'notifications', 'activities', 'evidence')) = 4  as pembaruan_otomatis,
  (select count(*) from public.stages) >= 73                                        as tahapan_lengkap,
  (select count(*) from public.stages where cycle = 'periode') = 16
    and exists (select 1 from pg_attribute where attrelid = 'public.settings'::regclass
                and attname = 'inaugurationDate' and not attisdropped)              as siklus_rpjmd_renstra,
  to_regclass('public.villages') is not null
    and to_regprocedure('private.guard_village_progress()') is not null
    and (select count(*) from public.stages where scope = 'desa') = 7              as pemantauan_desa,
  to_regclass('public.instrument_records') is not null
    and to_regprocedure('private.guard_instrument_record()') is not null
    and (select count(*) from public.instrument_steps) = 90                        as instrumen_monev,
  to_regclass('public.instrument_scores') is not null
    and to_regprocedure('private.guard_instrument_score()') is not null
    and (select count(*) from private.instrument_links) = 83                       as skor_instrumen,
  (select count(*) from public.instrument_stages) = 738
    and (select count(*) from public.instrument_stages where final) = 173          as tahapan_kskk_2027,
  to_regprocedure('private.guard_instrument_stage_entry()') is not null
    and (select count(*) from private.instrument_links
         where num_nonnulls("stageId", author) = 1) = 83
    and 'instrument_stage_entries' = any(private.savable_tables())
    and exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                and schemaname = 'public' and tablename = 'instrument_stage_entries') as isian_tahapan,
  (select count(*) from public.stages where id in ('se-renja', 'sop-rkpd-renja', 'sk-tim-renja-pd',
     'rancangan-renja-pd', 'rancangan-akhir-renja-pd', 'renja-pd'))  = 6             as alur_renja_6_langkah,
  exists (select 1 from public.stage_unlocks where "stageId" = 'rok')               as rok_transisi_tercatat,
  to_regprocedure('private.kskk_ews_daily(boolean)') is not null                    as ews_harian,
  to_regprocedure('public.kskk_run_ews(boolean)') is not null                       as ews_aplikasi,
  not exists (select 1 from pg_policies
              where coalesce(qual, '') || coalesce(with_check, '') ~ 'Tim Pengendali')
    and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname in ('public', 'private') and p.prosrc ~ 'Tim Pengendali')
    and not exists (select 1 from public.stages where "dueNote" ~ 'Tim Pengendali')      as tim_pengendali_dihapus;

-- B. Perkiraan warning "Evidence tidak lengkap" pada pemeriksaan EWS pertama:
--    kegiatan tahun anggaran aktif yang sudah berprogres tetapi belum memiliki berkas.
--    Warning ini hilang sendiri begitu berkas diunggah. Pemeriksaan pertama juga dapat
--    menambah warning deviasi dan tenggat sesuai kondisi tiap kegiatan.
select o.short as perangkat_daerah, count(*) as kegiatan_tanpa_berkas
from public.activities a
join public.opd o on o.id = a."opdId"
where a.year = (select year from public.settings where id = 'global')
  and a.physical > 0
  and not exists (select 1 from public.evidence e where e."activityId" = a.id)
group by o.short
order by kegiatan_tanpa_berkas desc;
