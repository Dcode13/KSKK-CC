-- Pemeriksaan setelah migrasi alur kerja KSKK.
-- Jalankan di SQL Editor SETELAH dua migrasi berikut selesai, masing-masing sebagai eksekusi terpisah:
--   1. supabase/migrations/202612100003_workflow_roles.sql
--   2. supabase/migrations/202612100004_workflow.sql
-- Skrip ini hanya membaca data; tidak ada yang diubah.

-- A. Semua kolom harus bernilai true.
select
  exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = 'kskk_role' and e.enumlabel = 'Bappeda')                as role_bappeda,
  exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = 'kskk_role' and e.enumlabel = 'BPKAD/TAPD')             as role_bpkad,
  (select count(*) from public.stages) = 33                                         as tahapan_33,
  exists (select 1 from public.stage_unlocks
          where "stageId" = 'rok' and year = (select year from public.settings where id = 'global')) as rok_tahun_aktif_terbuka,
  to_regprocedure('private.kskk_ews_daily(boolean)') is not null                    as ews_harian,
  to_regprocedure('public.kskk_run_ews(boolean)') is not null                       as ews_aplikasi;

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
