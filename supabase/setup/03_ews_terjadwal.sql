-- Menjadwalkan pemeriksaan Early Warning harian dengan Supabase Cron (pg_cron).
-- Tanpa jadwal ini EWS harian tetap berjalan, tetapi baru saat pengguna pertama masuk pada hari itu.
-- Pemeriksaan hanya berjalan sekali per hari WITA: bila job sudah berjalan, panggilan dari aplikasi
-- pada hari yang sama tidak mengulanginya, dan sebaliknya.
-- Jalankan di SQL Editor setelah migrasi 202612100004_workflow.sql. Aman dijalankan ulang.

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Setiap hari pukul 00.05 WITA. pg_cron memakai waktu GMT/UTC: 16.05 UTC = 00.05 WITA (UTC+8).
-- Nama job yang sama memperbarui jadwal lama, bukan membuat job kedua.
select cron.schedule('kskk-ews-harian', '5 16 * * *', $$select private.kskk_ews_daily()$$);

-- Periksa jadwal.
select jobid, jobname, schedule, command, active
from cron.job
where jobname = 'kskk-ews-harian';

-- Setelah job pertama berjalan, riwayatnya dapat dilihat dengan:
--   select status, return_message, start_time
--   from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'kskk-ews-harian')
--   order by start_time desc limit 10;
--
-- Menghentikan jadwal:
--   select cron.unschedule('kskk-ews-harian');
