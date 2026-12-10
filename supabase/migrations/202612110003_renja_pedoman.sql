-- Alur Renja PD mengikuti tabel "Rencana Kerja Perangkat Daerah" pada pedoman KSKK (Bab II 2.5):
--   1. SE Bupati Penyusunan Renja                (Bupati,               ≤ 1 Feb N-1)
--   2. Penetapan SOP Penyusunan Renja PD          (Sekretaris Daerah,    ≤ 10 Feb N-1)
--   3. Pembentukan Tim Penyusun Renja PD          (Kepala PD,            ≤ 15 Feb N-1)
--   4. Penyusunan Rancangan Awal Renja PD         (Tim Penyusun Renja,   ≤ 1 Mar N-1)
--   5. Forum Konsultasi Publik & Musrenbang       (Bappeda / Kepala PD,  ≤ 15 Mei N-1) → Rancangan Akhir
--   6. Penetapan Renja PD                         (Bupati,               ≤ 30 Jul N-1) → Keputusan Bupati
-- Setiap langkah terbuka setelah langkah sebelumnya ditetapkan; Sekda baru dapat menetapkan SOP
-- setelah SE Bupati terbit.

update public.stages
   set name = 'SE Bupati Penyusunan Renja PD',
       output = 'SE Bupati kepada seluruh PD tentang penyusunan Renja untuk tahun berikutnya',
       "dueNote" = 'Membuka penyusunan Renja untuk Sekda dan seluruh perangkat daerah'
 where id = 'se-renja';

update public.stages
   set name = 'Penetapan SOP Penyusunan Renja PD',
       output = 'SOP penyusunan Renja PD yang sistematis dan terstandar',
       reference = '2.5', author = 'SEKDA', approver = 'SEKDA',
       "dueNote" = 'Jika belum ada penetapan sebelumnya. Bila SOP lama masih berlaku, Sekda menetapkan dengan merujuk nomor SOP tersebut.'
 where id = 'sop-rkpd-renja';

update public.stages
   set name = 'Pembentukan Tim Penyusun Renja PD',
       output = 'SK Tim Penyusun Renja PD',
       prerequisites = '{sop-rkpd-renja}',
       "dueNote" = 'Kepala PD membentuk tim penyusun Renja PD'
 where id = 'sk-tim-renja-pd';

update public.stages
   set name = 'Penyusunan Rancangan Awal Renja PD',
       output = 'Rancangan Awal Renja PD: kebijakan, program, kegiatan, sub kegiatan, target kinerja, pendanaan, lokasi',
       "dueNote" = 'Disusun Tim Penyusun Renja PD berpedoman pada Renstra PD'
 where id = 'rancangan-renja-pd';

insert into public.stages (id, phase, dimension, reference, sort, name, output, scope, author, verifier, approver,
  "yearOffset", "dueMonth", "dueDay", "dueNote", prerequisites, workspace)
values ('rancangan-akhir-renja-pd', 'perencanaan', 'II', '2.5', 85, 'Forum Konsultasi Publik & Musrenbang',
  'Rancangan Akhir Renja PD', 'opd', 'OPD', 'BAPPEDA', 'KEPALA_OPD', -1, 5, 15,
  'Bersamaan dengan Musrenbang RKPD (maks. 15 Mei N-1). Bappeda memverifikasi hasil pembahasan dan keselarasan dengan RKPD',
  '{rancangan-renja-pd}', null);

update public.stages
   set verifier = null,
       prerequisites = '{rancangan-akhir-renja-pd}',
       output = 'Keputusan Bupati tentang Renja PD',
       "dueNote" = 'Rancangan Akhir Renja ditetapkan melalui Keputusan Bupati'
 where id = 'renja-pd';
