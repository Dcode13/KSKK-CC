-- Pengunggah dokumen tiap langkah Renja PD:
--   3. SK Tim Penyusun Renja PD           → Kepala PD mengunggah dan menetapkan (operator tidak lagi menyusun)
--   4. Rancangan Awal Renja PD            → Operator PD (Tim Penyusun) mengunggah, Kepala PD menetapkan
--   5. Rancangan Akhir Renja PD           → Kepala PD mengunggah setelah Forum Konsultasi Publik & Musrenbang,
--                                           Bappeda memverifikasi, Kepala PD menetapkan
--   6. Keputusan Bupati tentang Renja PD  → Bupati mengunggah dan menetapkan
-- Dokumen yang sudah diajukan tetap dapat diproses: penetap dan verifikator tidak berubah.

update public.stages
   set author = 'KEPALA_OPD',
       "dueNote" = 'Kepala PD membentuk tim penyusun Renja PD: mengunggah dan menetapkan SK Tim Penyusun Renja PD'
 where id = 'sk-tim-renja-pd';

update public.stages
   set author = 'KEPALA_OPD',
       "dueNote" = 'Bersamaan dengan Musrenbang RKPD (maks. 15 Mei N-1). Setelah Forum Konsultasi Publik dan Musrenbang, Kepala PD mengunggah Rancangan Akhir; Bappeda memverifikasi keselarasan dengan RKPD'
 where id = 'rancangan-akhir-renja-pd';

update public.stages
   set author = 'BUPATI',
       "dueNote" = 'Bupati mengunggah dan menetapkan Keputusan Bupati tentang Renja PD'
 where id = 'renja-pd';
