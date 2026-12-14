-- Pencatatan Instrumen Monev KSKK untuk 90 langkah yang belum memiliki tahapan, modul, atau dokumen sendiri
-- (RKPD/Renja Perubahan, PBJ, Pelayanan Publik, ASN, BMD, PAD, APIP & SPIP, LKPJ, Pertanggungjawaban APBDes).
--   instrument_steps    isi langkah, penanggung jawab, pemeriksa, dan frekuensinya; diubah Administrator.
--   instrument_records  realisasi waktu, dokumen/bukti, dan tindak lanjut per PD, tahun, periode, dan objek.
-- Alurnya sama dengan laporan desa: Dilaporkan → Terverifikasi, atau → Dikembalikan (catatan wajib) → Dilaporkan.
-- Langkah yang dokumennya sudah dicatat pada tabel stages tidak disalin ke sini.

-- 1. Master langkah. ID mengikuti src/lib/kskk/monev-steps.json karena nomor aslinya tidak unik.
create table public.instrument_steps (
  id text primary key check (id ~ '^D[0-9]{2}\.[0-9]{2}\.[0-9]{2}$'),
  dimension text not null, "groupId" text not null, sort integer not null,
  no text not null default '' check (length(no) <= 10),
  name text not null check (length(trim(name)) between 1 and 300),
  variable text not null default '' check (length(variable) <= 2000),
  evidence text not null default '' check (length(evidence) <= 2000),
  deadline text not null default '' check (length(deadline) <= 500),
  target text not null default '' check (length(target) <= 2000),
  scope text not null check (scope in ('daerah', 'opd')),
  author text not null check (author in ('BUPATI','SEKDA','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  approver text not null check (approver in ('BUPATI','SEKDA','TIM','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD')),
  frequency text not null default 'tahunan' check (frequency in ('tahunan', 'semester', 'caturwulan', 'triwulan', 'bulanan')),
  "objectLabel" text not null default '' check (length("objectLabel") <= 60),
  "yearOffset" integer not null default 0 check ("yearOffset" between -1 and 1),
  "dueMonth" integer check ("dueMonth" between 1 and 12), "dueDay" integer check ("dueDay" between 1 and 31),
  active boolean not null default true,
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint instrument_steps_group check ("groupId" = left(id, 6) and dimension = substr(id, 2, 2)),
  constraint instrument_steps_due check (num_nulls("dueMonth", "dueDay") in (0, 2)),
  constraint instrument_steps_unit check (scope = 'opd' or (author not in ('OPD', 'KEPALA_OPD') and approver not in ('OPD', 'KEPALA_OPD')))
);
comment on column public.instrument_steps."objectLabel" is
  'Nama objek yang dicatat berulang (mis. Paket pekerjaan, Desa); kosong bila satu catatan per periode.';
comment on column public.instrument_steps."dueMonth" is
  'Tenggat pasti untuk menghitung keterlambatan; kosong bila teks batas waktunya relatif, berkala, atau tanpa keterangan tahun.';

insert into public.instrument_steps (id, dimension, "groupId", sort, no, name, variable, evidence, deadline, target,
  scope, author, approver, frequency, "objectLabel", "yearOffset", "dueMonth", "dueDay") values
  ('D01.03.02', '01', 'D01.03', 150, '15', 'Penetapan SOP Penyusunan RKPD', 'Sekda menetapkan SOP penyusunan RKPD', 'Dokumen SOP RKPD', 'Paling lambat 10 Februari N-1', 'SOP ditetapkan Sekda', 'daerah', 'SEKDA', 'TIM', 'tahunan', '', -1, 2, 10),
  ('D01.03.04', '01', 'D01.03', 170, '17', 'Desk Verifikasi RKPD bersama TAPD', 'Sinkronisasi usulan OPD dengan kebijakan daerah & nasional', 'Notulen/Berita Acara Desk TAPD', 'Paling lambat 30 April N-1', 'BA Desk ditandatangani, kesepakatan pendanaan tercatat', 'daerah', 'BAPPEDA', 'TIM', 'tahunan', '', -1, 4, 30),
  ('D01.03.08', '01', 'D01.03', 210, '21', 'Evaluasi & SE Perubahan RKPD (Sekda)', 'Sekda menerbitkan SE pedoman perubahan kepada OPD', 'SE Sekda tentang Perubahan RKPD', 'Paling lambat 20 April tahun berjalan', 'SE diterbitkan, OPD menerima pedoman', 'daerah', 'SEKDA', 'TIM', 'tahunan', '', 0, 4, 20),
  ('D01.03.09', '01', 'D01.03', 220, '22', 'Penyusunan Rancangan RKPD Perubahan', 'Konsolidasi usulan OPD setelah Desk TAPD', 'Dokumen Rancangan RKPD Perubahan', 'Paling lambat 15 Mei tahun berjalan', 'Dokumen lengkap setelah Desk TAPD', 'daerah', 'BAPPEDA', 'TIM', 'tahunan', '', 0, 5, 15),
  ('D01.03.10', '01', 'D01.03', 230, '23', 'Penetapan Perbup RKPD Perubahan', 'Rancangan disepakati dan ditetapkan', 'Peraturan Bupati tentang RKPD Perubahan', 'Paling lambat 20 Juni tahun berjalan', 'Perbup diterbitkan', 'daerah', 'BAPPEDA', 'BUPATI', 'tahunan', '', 0, 6, 20),
  ('D01.04.05', '01', 'D01.04', 280, '28', 'Penyusunan Rancangan Renja PD Perubahan', 'Disampaikan ke Bappeda', 'Dokumen Rancangan Renja Perubahan', 'Paling lambat 15 Mei tahun berjalan', 'Dokumen lengkap, disampaikan ke Bappeda', 'opd', 'OPD', 'BAPPEDA', 'tahunan', '', 0, 5, 15),
  ('D01.04.06', '01', 'D01.04', 290, '29', 'Penetapan Renja PD Perubahan', 'Ditetapkan melalui Keputusan Bupati', 'Keputusan Bupati tentang Renja Perubahan PD', 'Paling lambat 15 Juli tahun berjalan', 'Kepbup diterbitkan', 'opd', 'KEPALA_OPD', 'BUPATI', 'tahunan', '', 0, 7, 15),
  ('D02.03.05', '02', 'D02.03', 530, '15', 'Input Penjabaran APBD ke SIPD', 'Perbup Penjabaran APBD diinput ke SIPD', 'Bukti Input APBD di SIPD', 'Paling lambat 15 September', 'Penjabaran APBD terinput dan aktif', 'daerah', 'BPKAD', 'TIM', 'tahunan', '', 0, null, null),
  ('D03.03.01', '03', 'D03.03', 670, '6', 'Pelaksanaan Pemilihan Penyedia Barang/Jasa', 'Proses pemilihan sesuai metode dan azas: efisien, efektif, transparan, terbuka, bersaing, adil, akuntabel', 'Berita Acara Pemilihan Penyedia / Penetapan Pemenang', 'Sesuai metode dan jadwal', 'BA Pemilihan Penyedia, SPPBJ, dan sanggahan (jika ada) terdokumentasi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.01', '03', 'D03.04', 680, '7', 'Penerbitan & Penandatanganan Kontrak PBJ', 'Kontrak memuat deskripsi, harga, waktu, syarat pembayaran, jaminan, SSUK, SSKK, SPPBJ, SPK, SPMK', 'Dokumen Kontrak Pengadaan (beserta SPPBJ, SPK, SPMK)', 'Setelah penetapan pemenang', 'Kontrak lengkap, seluruh dokumen pendukung tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.02', '03', 'D03.04', 690, '8', 'Rapat Persiapan Pelaksanaan Kontrak (Pre-con)', 'Rapat membahas lingkup, jadwal, metode, standar kualitas, administrasi kontrak', 'Notulen Rapat Pre-con & Jadwal Detail Pekerjaan', 'Setelah penandatanganan kontrak', 'Notulen dan jadwal detail tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.03', '03', 'D03.04', 700, '9', 'Penyerahan Lokasi Pekerjaan (MC 0)', 'MC 0 dilaksanakan, kesiapan mobilisasi diperiksa', 'Berita Acara MC 0', 'Setelah rapat persiapan', 'BA MC 0 ditandatangani PPK dan Penyedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.04', '03', 'D03.04', 710, '10', 'Pengendalian Waktu Pekerjaan', 'Kemajuan pekerjaan dipantau vs. jadwal; tindakan koreksi jika terjadi penyimpangan', 'Laporan Kemajuan Pekerjaan (Mingguan/Bulanan)', 'Selama pelaksanaan pekerjaan (mingguan/bulanan)', 'Laporan kemajuan fisik vs. jadwal tersedia setiap periode', 'opd', 'OPD', 'KEPALA_OPD', 'bulanan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.05', '03', 'D03.04', 720, '11', 'Pengendalian Mutu Pekerjaan', 'Evaluasi mutu dan kualitas pekerjaan secara berkala', 'Laporan Hasil Uji/Pemeriksaan Mutu', 'Selama pelaksanaan pekerjaan', 'Dokumen uji mutu/inspeksi kualitas tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.06', '03', 'D03.04', 730, '12', 'Laporan Mingguan & Bulanan oleh Penyedia', 'Penyedia melaporkan kemajuan, dokumentasi, masalah, solusi, rencana tindak lanjut', 'Laporan Mingguan & Bulanan Penyedia', 'Setiap minggu dan setiap akhir bulan', 'Laporan lengkap, mencakup progres fisik & dokumentasi foto', 'opd', 'OPD', 'KEPALA_OPD', 'bulanan', 'Paket pekerjaan', 0, null, null),
  ('D03.04.07', '03', 'D03.04', 740, '13', 'Dokumentasi Seluruh Proses Pekerjaan', 'Foto per tahapan, notulen rapat, surat menyurat, hasil pengujian', 'Arsip Dokumentasi Pekerjaan (foto, notulen, BA, hasil uji)', 'Selama dan setelah pelaksanaan', 'Arsip lengkap per tahapan pekerjaan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.05.01', '03', 'D03.05', 750, '14', 'Penetapan Indikator, Metodologi & Baseline Monev', 'OPD menetapkan indikator output/outcome/waktu/biaya/kualitas, metodologi, baseline', 'Dokumen Indikator Kinerja & Rencana Monev, Data Baseline', 'Sebelum pekerjaan dimulai', 'Dokumen indikator spesifik, terukur, relevan; baseline tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.05.02', '03', 'D03.05', 760, '15', 'Pelaksanaan Monitoring & Evaluasi Rutin', 'Monev harian/mingguan/bulanan melalui observasi lapangan, laporan kemajuan, wawancara', 'Laporan Monev Periodik (harian/mingguan/bulanan)', 'Selama pekerjaan berlangsung', 'Laporan monev tersedia setiap periode', 'opd', 'OPD', 'KEPALA_OPD', 'bulanan', 'Paket pekerjaan', 0, null, null),
  ('D03.05.03', '03', 'D03.05', 770, '16', 'Analisis Varian & Early Warning', 'Membandingkan aktual vs. rencana, mengidentifikasi deviasi, dan tindakan korektif', 'Laporan Analisis Varian & Laporan Tindakan Korektif', 'Setiap periode monev', 'Deviasi teridentifikasi dan tindakan korektif terdokumentasi', 'opd', 'OPD', 'KEPALA_OPD', 'bulanan', 'Paket pekerjaan', 0, null, null),
  ('D03.05.04', '03', 'D03.05', 780, '17', 'Pemeriksaan & Serah Terima Pekerjaan (PHO)', 'Tim pemeriksa mengevaluasi kesesuaian hasil pekerjaan dengan kontrak; BAST/PHO dibuat', 'Berita Acara Pemeriksaan & BAST/PHO', 'Setelah pekerjaan selesai', 'BAST/PHO ditandatangani PPK, PPHP, dan Penyedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.05.05', '03', 'D03.05', 790, '18', 'Serah Terima Akhir (FHO)', 'BA FHO dibuat setelah masa pemeliharaan berakhir', 'Berita Acara FHO', 'Setelah masa pemeliharaan berakhir', 'BA FHO ditandatangani, pekerjaan dinyatakan selesai 100%', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D03.06.01', '03', 'D03.06', 800, '19', 'Pengumpulan Data Awal Calon Penerima', 'Identitas, alamat, dan info relevan calon penerima dikumpulkan', 'Daftar Calon Penerima (data awal)', 'Paling lambat 30 Oktober N-1', 'Data calon penerima lengkap', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', -1, 10, 30),
  ('D03.06.02', '03', 'D03.06', 810, '20', 'Verifikasi Lapangan Calon Penerima', 'Kunjungan langsung, pendataan kondisi aset & ekonomi, wawancara', 'Laporan Verifikasi Lapangan per Calon Penerima', 'Paling lambat 1 Maret tahun berjalan', 'Laporan verifikasi lapangan lengkap per calon penerima', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, 3, 1),
  ('D03.06.03', '03', 'D03.06', 820, '21', 'Pengajuan SK Penerima ke Bupati', 'Daftar penerima diajukan ke Bupati untuk SK', 'SK Bupati tentang Penerima Bantuan/Hibah', 'Paling lambat 1 April tahun berjalan', 'SK Bupati diterbitkan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, 4, 1),
  ('D03.06.04', '03', 'D03.06', 830, '22', 'Penandatanganan NPHD & Penyaluran', 'NPHD ditandatangani penerima dan Kepala OPD', 'NPHD yang ditandatangani & Bukti Penyaluran', 'Setelah SK Bupati terbit', 'NPHD lengkap, penyaluran tercatat', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.01.01', '04', 'D04.01', 840, '1', 'Penyusunan & Publikasi Standar Pelayanan Publik (SPP)', 'SPP memuat persyaratan, prosedur, biaya resmi, dan jangka waktu penyelesaian', 'Dokumen SPP yang dipublikasikan (papan/website/media)', 'Berkelanjutan, diperbarui jika ada perubahan', 'SPP terpublikasikan di semua kanal yang relevan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.01.02', '04', 'D04.01', 850, '2', 'Pemasangan Identitas Petugas & Flowchart Pelayanan', 'Nama, jabatan, foto petugas dan flowchart proses terpasang di ruang layanan', 'Foto dokumentasi ruang pelayanan (identitas + flowchart)', 'Berkelanjutan', 'Identitas petugas dan flowchart terpasang dan terbarukan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.01.03', '04', 'D04.01', 860, '3', 'Pengumuman Biaya Layanan (Gratis / Tarif Resmi)', 'Pengumuman biaya layanan dengan tulisan besar dan mencolok', 'Foto papan/banner pengumuman biaya layanan', 'Berkelanjutan', 'Pengumuman biaya tertulis jelas di semua loket/meja layanan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.01.04', '04', 'D04.01', 870, '4', 'Pelaksanaan SKM setelah setiap Layanan', 'SKM dilaksanakan elektronik dan/atau manual setiap selesai layanan', 'Rekapitulasi Hasil SKM (elektronik/manual)', 'Setiap selesai layanan', 'Data SKM terkumpul dan terekap', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.01.05', '04', 'D04.01', 880, '5', 'Publikasi Data Kinerja Pelayanan secara Triwulanan', 'Jumlah layanan, rata-rata waktu penyelesaian, persentase kepatuhan jangka waktu', 'Laporan Kinerja Pelayanan Triwulanan', 'Setiap triwulan', 'Laporan triwulanan terpublikasikan', 'opd', 'OPD', 'KEPALA_OPD', 'triwulan', '', 0, null, null),
  ('D04.02.01', '04', 'D04.02', 890, '6', 'Penerapan Kebijakan Penyederhanaan Persyaratan', 'Persyaratan yang tidak relevan dipangkas', 'Revisi SPP/SOP Layanan yang lebih sederhana', 'Berkelanjutan', 'Jumlah persyaratan berkurang, prosedur lebih ringkas', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.02.02', '04', 'D04.02', 900, '7', 'Penetapan Kebijakan Biaya Resmi & Sanksi Petugas', 'Kebijakan menegaskan tidak ada biaya di luar tarif resmi dan memuat sanksi petugas', 'Dokumen Kebijakan Biaya Resmi & Sanksi', 'Berkelanjutan', 'Kebijakan diterbitkan dan disosialisasikan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.02.03', '04', 'D04.02', 910, '8', 'Integrasi Pengendalian Gratifikasi ke SOP Pelayanan', 'SOP memuat kewajiban petugas menolak/melaporkan gratifikasi', 'SOP Pelayanan yang mencantumkan pengendalian gratifikasi', 'Berkelanjutan', 'SOP terrevisi mencakup klausul anti-gratifikasi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.02.04', '04', 'D04.02', 920, '9', 'Sosialisasi Regulasi & SOP kepada Internal & Eksternal', 'Sosialisasi masif kepada pegawai dan masyarakat', 'Laporan/BA Pelaksanaan Sosialisasi Regulasi & SOP', 'Jika ada pembaruan regulasi/SOP', 'BA sosialisasi, daftar hadir, materi sosialisasi tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.03.01', '04', 'D04.03', 930, '10', 'Penetapan Standar Kinerja & Perjanjian Kinerja Pegawai', 'Setiap pegawai menandatangani Perjanjian Kinerja dengan target kuantitas dan IKU integritas', 'Perjanjian Kinerja seluruh pegawai unit layanan', 'Awal tahun anggaran', 'Perjanjian Kinerja ditandatangani seluruh pegawai layanan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.03.02', '04', 'D04.03', 940, '11', 'Penerapan Sistem Pencatatan ID Petugas per Berkas', 'Sistem mencatat ID petugas yang memproses/menyetujui setiap berkas', 'Bukti sistem log/catatan ID petugas', 'Berkelanjutan', 'Sistem log aktif berfungsi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.03.03', '04', 'D04.03', 950, '12', 'Pelaksanaan SKM Independen & Integrasi ke Penilaian Kinerja', 'SKM dikelola pihak independen/sistem terpusat; hasil terintegrasi ke tunjangan kinerja', 'Laporan SKM Independen & Bukti Integrasi ke Penilaian Kinerja', 'Periodik sesuai jadwal SKM', 'Laporan SKM independen terbit, hasil terhubung ke sistem penilaian', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D04.03.04', '04', 'D04.03', 960, '13', 'Pengelolaan Kanal Pengaduan & Tindak Lanjut', 'Kanal pengaduan aktif, pengaduan ditindaklanjuti ≤3 hari kerja', 'Kanal Pengaduan Aktif & Laporan Tindak Lanjut Pengaduan', 'Berkelanjutan', 'Kanal aktif; TL pengaduan terdokumentasi sesuai batas waktu', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.01.01', '05', 'D05.01', 970, '1', 'Pelaksanaan Analisis Jabatan (Anjab) & Analisis Beban Kerja (ABK)', 'OPD melaksanakan Anjab untuk menghasilkan Peta Jabatan dan ABK yang realistis', 'Dokumen Anjab & ABK, Peta Jabatan tiap OPD', 'Berkala sesuai kebutuhan', 'Peta Jabatan dan ABK tersedia, akurat, dan terdokumentasi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.01.02', '05', 'D05.01', 980, '2', 'Penetapan Area Prioritas Manajemen ASN dengan Target SMART', 'Area prioritas diidentifikasi dan tujuan SMART ditetapkan', 'Dokumen Prioritas Area Manajemen ASN & Target SMART', 'Setelah Anjab selesai', 'Dokumen prioritas dan target SMART tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.01.03', '05', 'D05.01', 990, '3', 'Penyusunan/Revisi SOP & Implementasi Sistem Manajemen Kinerja ASN', 'SOP manajemen ASN berbasis merit disusun/direvisi; sistem kinerja diterapkan', 'SOP Manajemen ASN, Dokumen Implementasi Sistem Kinerja', 'Setelah penetapan prioritas', 'SOP ditetapkan dan sistem kinerja berjalan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.02.01', '05', 'D05.02', 1000, '4', 'Penerapan Sistem PKP & SKP secara Konsisten', 'PKP diterapkan secara objektif, berjenjang, bottom-up dan top-down', 'Dokumen SKP & Laporan PKP seluruh pegawai OPD', 'Periodik sesuai ketentuan', 'SKP seluruh pegawai tersedia; PKP terisi dan disetujui atasan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.02.02', '05', 'D05.02', 1010, '5', 'Pemenuhan Hak Pengembangan Kompetensi ASN (min. 20 JP/tahun)', 'Setiap ASN mendapatkan pengembangan kompetensi min. 20 JP: klasikal (pelatihan, bimtek, seminar, workshop) dan/atau nonklasikal (e-learning, coaching, magang, studi banding)', 'Daftar Pemenuhan Hak Pengembangan Kompetensi per ASN', 'Per tahun', 'Setiap ASN terpenuhi min. 20 JP, terdokumentasi per individu', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.02.03', '05', 'D05.02', 1020, '6', 'Pemetaan Talenta ASN (Talent Pool)', 'Pimpinan OPD mengidentifikasi ASN berkinerja tinggi ke Bank Talenta', 'Dokumen Bank Talenta / Talent Pool OPD', 'Berkala (sesuai kebutuhan)', 'Dokumen Talent Pool tersedia, berbasis kinerja objektif', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.02.04', '05', 'D05.02', 1030, '7', 'Penerapan Sistem Reward & Sanksi ASN yang Transparan', 'Penghargaan bagi ASN berkinerja tinggi; sanksi/pembinaan bagi yang di bawah standar', 'Dokumen Reward & Sanksi yang Diterapkan', 'Berkelanjutan', 'Reward dan sanksi diterapkan dan terdokumentasi dengan adil', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D05.02.05', '05', 'D05.02', 1040, '8', 'Audit Internal Kebijakan Merit & Anti-KKN', 'Audit internal berjenjang untuk memastikan tidak ada nepotisme/KKN', 'Laporan Audit Internal Manajemen ASN', 'Berkala (sesuai jadwal)', 'Laporan audit tersedia, temuan ditindaklanjuti', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D06.01.01', '06', 'D06.01', 1050, '1', 'Perencanaan Pengadaan BMD sesuai Kebutuhan Riil', 'Pengadaan BMD direncanakan sesuai kebutuhan nyata unit kerja', 'Rencana Kebutuhan BMD (RKBMD) tiap OPD', 'Dalam proses penyusunan RKA/DPA', 'RKBMD lengkap, didukung data kebutuhan riil', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', -1, null, null),
  ('D06.01.02', '06', 'D06.01', 1060, '2', 'Pencatatan BMD pada Sistem Manajemen Aset', 'Semua transaksi aset dicatat mulai perolehan hingga penghapusan', 'Rekap Data BMD pada Sistem Manajemen Aset', 'Berkelanjutan (setiap transaksi)', 'Data aset lengkap, terkini, dan terintegrasi di sistem', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D06.01.03', '06', 'D06.01', 1070, '3', 'Optimalisasi Pemanfaatan Aset untuk PAD', 'Aset dioptimalkan melalui sewa, pinjam pakai, atau KSP', 'Perjanjian Sewa/Pinjam Pakai/KSP & Bukti Penerimaan PAD dari Aset', 'Berkelanjutan', 'Nilai PAD dari aset daerah meningkat, perjanjian sah', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D06.01.04', '06', 'D06.01', 1080, '4', 'Inventarisasi Fisik BMD', 'Inventarisasi fisik mencocokkan catatan buku dengan kondisi lapangan', 'Laporan Inventarisasi Fisik BMD', 'Minimal 1 kali dalam 5 tahun', 'Laporan inventarisasi lengkap, perbedaan catatan/fisik terjelaskan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D06.01.05', '06', 'D06.01', 1090, '5', 'Penilaian/Evaluasi Aset sesuai SAP', 'Aset dinilai untuk mendapatkan nilai wajar dalam LKPD', 'Laporan Penilaian Aset / Nilai Wajar BMD', 'Berkala sesuai ketentuan', 'Nilai wajar BMD tersaji dalam LKPD, sesuai SAP', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D06.01.06', '06', 'D06.01', 1100, '6', 'Penghapusan BMD secara Transparan & Akuntabel', 'Penghapusan melalui lelang atau pemusnahan secara sah', 'Berita Acara Penghapusan BMD & Bukti Lelang/Pemusnahan', 'Sesuai kondisi dan kebutuhan', 'BA Penghapusan lengkap, nilai perolehan/laku lelang tercatat', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.01.01', '07', 'D07.01', 1110, '1', 'Identifikasi Potensi Sumber PAD & Penyusunan Target', 'OPD pemangku mengidentifikasi potensi PAD dan menyusun target yang terukur dan realistis', 'Dokumen Identifikasi Potensi PAD & Target PAD beserta Analisis', 'Sebelum 1 Juli N-1', 'Target PAD berbasis data valid, analisis terukur dan realistis', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', -1, 6, 30),
  ('D07.01.02', '07', 'D07.01', 1120, '2', 'Penyampaian Target PAD ke TAPD untuk Verifikasi', 'Target PAD dan analisis disampaikan ke TAPD', 'Bukti Penyampaian ke TAPD & Hasil Verifikasi TAPD', 'Paling lambat 1 Juli N-1', 'Target PAD terverifikasi dan divalidasi TAPD', 'opd', 'OPD', 'BPKAD', 'tahunan', '', -1, 7, 1),
  ('D07.02.01', '07', 'D07.02', 1130, '3', 'Penetapan SOP Pajak & Retribusi Daerah', 'SOP memuat flowchart pendaftaran, penetapan, pembayaran, penagihan', 'Dokumen SOP Pajak & Retribusi Daerah', 'Berkelanjutan', 'SOP ditetapkan, mencakup seluruh alur pengelolaan pajak & retribusi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.02.02', '07', 'D07.02', 1140, '4', 'Peningkatan Layanan Wajib Pajak/Retribusi (Digital & Non-Tunai)', 'Penyederhanaan prosedur dan penerapan sistem digital/non-tunai', 'SOP Layanan Digital & Non-Tunai, Bukti Sistem Aktif', 'Berkelanjutan', 'Sistem layanan digital aktif; jumlah transaksi non-tunai meningkat', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.02.03', '07', 'D07.02', 1150, '5', 'Sosialisasi & Edukasi Kewajiban Pajak/Retribusi', 'Sosialisasi berkala kepada masyarakat dan pelaku usaha', 'Laporan/BA Sosialisasi Perpajakan & Retribusi', 'Berkala (setiap semester/tahun)', 'BA sosialisasi, daftar hadir, materi tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.02.04', '07', 'D07.02', 1160, '6', 'Peningkatan Kapasitas Aparatur Pengelola PAD', 'Bimbingan teknis, pelatihan, penguatan integritas aparatur pengelola', 'Laporan Pelaksanaan Bimtek/Pelatihan Aparatur PAD', 'Berkala', 'Aparatur PAD mengikuti bimtek/pelatihan, sertifikat/laporan tersedia', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.03.01', '07', 'D07.03', 1170, '', 'Identifikasi & Pemetaan Potensi PAD Baru', 'OPD memetakan sumber PAD baru (pajak, retribusi, aset, lain PAD sah) yang belum tergarap', 'Dokumen Peta Potensi PAD Baru', 'Berkala', 'Dokumen pemetaan tersedia, potensi teridentifikasi secara spesifik', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.03.02', '07', 'D07.03', 1180, '8', 'Optimalisasi Aset Daerah untuk PAD (KSP/Sewa)', 'Aset dimanfaatkan melalui kerja sama dengan pihak ketiga', 'Perjanjian KSP/Sewa/Pinjam Pakai & Pendapatan Realisasi', 'Sesuai kebutuhan', 'Perjanjian sah, PAD dari aset tercatat', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.03.03', '07', 'D07.03', 1190, '9', 'Penyusunan/Penyesuaian Regulasi PAD Baru & Koordinasi Antar OPD', 'Perda/Perkada PAD baru disusun; koordinasi lintas OPD diperkuat', 'Perda/Perkada PAD Baru & Notulen Koordinasi Lintas OPD', 'Sesuai kebutuhan', 'Regulasi ditetapkan; koordinasi terdokumentasi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D07.04.01', '07', 'D07.04', 1200, '10', 'Pemutakhiran & Validasi Data Wajib Pajak/Retribusi', 'Pendataan ulang/survei lapangan/teknologi untuk database akurat', 'Database Wajib Pajak & Retribusi (diperbarui)', 'Setiap semester', 'Database diperbarui 2x/tahun, survei lapangan terdokumentasi', 'opd', 'OPD', 'KEPALA_OPD', 'semester', '', 0, null, null),
  ('D07.04.02', '07', 'D07.04', 1210, '11', 'Pemeriksaan Rutin Wajib Pajak/Retribusi bersama Satpol PP', 'Memastikan kebenaran data dan besaran pajak yang dibayarkan', 'Laporan Hasil Pemeriksaan Wajib Pajak/Retribusi', 'Setiap caturwulan (4 bulan sekali)', 'Laporan pemeriksaan lengkap dan terdokumentasi per caturwulan', 'opd', 'OPD', 'KEPALA_OPD', 'caturwulan', '', 0, null, null),
  ('D07.04.03', '07', 'D07.04', 1220, '12', 'Pembentukan Tim Pengawas Internal Pemungutan PAD & Penerapan Sanksi', 'Tim pengawasan terbentuk; sanksi diterapkan bagi wajib pajak/retribusi yang lalai', 'Dokumen Pembentukan Tim Pengawas & Laporan Penerapan Sanksi', 'Berkelanjutan', 'Tim pengawas aktif; sanksi diterapkan sesuai peraturan', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', '', 0, null, null),
  ('D08.01.02', '08', 'D08.01', 1240, '2', 'Verifikasi Kompetensi & Integritas Pelaksana PBJ (PPK/Pokja)', 'APIP bersama UKPBJ memverifikasi sertifikasi dan riwayat pelanggaran', 'Laporan Verifikasi Kompetensi & Integritas Pelaksana PBJ', 'Sebelum proses pengadaan dimulai', 'Laporan verifikasi lengkap; pelaksana bersertifikat dan bersih', 'opd', 'APIP', 'TIM', 'tahunan', '', 0, null, null),
  ('D08.01.04', '08', 'D08.01', 1260, '4', 'Audit Khusus PBJ (jika ada Pengaduan/Risiko Tinggi)', 'APIP melakukan audit khusus berdasarkan laporan pengaduan atau deteksi risiko tinggi', 'Laporan Audit Khusus PBJ (jika dilaksanakan)', 'Jika ada pengaduan/risiko tinggi terdeteksi', 'Laporan audit khusus lengkap, rekomendasi ditindaklanjuti', 'opd', 'APIP', 'TIM', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D08.01.05', '08', 'D08.01', 1270, '5', 'Reviu & Konsultasi Klausul Kontrak PBJ', 'APIP memberikan reviu klausul kritis kontrak sebelum penandatanganan', 'Catatan Reviu Klausul Kontrak', 'Sebelum penandatanganan kontrak', 'Catatan reviu lengkap; klausul berisiko diperbaiki', 'opd', 'APIP', 'TIM', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D08.01.06', '08', 'D08.01', 1280, '6', 'Pendampingan Konsultatif PPHP saat Serah Terima Pekerjaan', 'APIP mendampingi PPHP untuk memastikan 100% kesesuaian spesifikasi', 'Berita Acara Pendampingan PPHP oleh APIP', 'Saat serah terima pekerjaan', 'BA Pendampingan PPHP ditandatangani APIP dan PPHP', 'opd', 'APIP', 'TIM', 'tahunan', 'Paket pekerjaan', 0, null, null),
  ('D08.02.01', '08', 'D08.02', 1290, '1', 'Menetapkan Satuan Tugas (Satgas) SPIP OPD dan peran penanggung jawab', E'• Terbentuknya Satgas SPIP (pengarah, ketua, pelaksana)\n• Kejelasan pembagian tugas dan tanggung jawab\n• Komitmen Kepala OPD', E'• SK Kepala OPD tentang Satgas SPIP\n• Berita acara/daftar hadir rapat kick-off\n• Pernyataan komitmen Kepala OPD', 'Paling lambat 31 Januari (atau 30 hari kerja sejak ada perubahan pejabat/struktur)', E'• SK memuat seluruh unit kerja\n• Setiap unsur SPIP memiliki penanggung jawab dan anggota yang jelas\n• Ditandatangani Kepala OPD', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.02', '08', 'D08.02', 1300, '2', 'Menyusun Rencana Kerja SPIP tahunan dan sosialisasi ke seluruh pegawai', E'• Ketersediaan rencana aksi SPIP tahunan\n• Cakupan sosialisasi pegawai\n• Keselarasan dengan Renstra/Renja', E'• Dokumen Rencana Kerja SPIP\n• Materi, daftar hadir, dan dokumentasi sosialisasi', 'Paling lambat 28 Februari', E'• Rencana kerja memuat kegiatan, PIC, waktu, dan output tiap unsur\n• ≥ 90% pegawai telah mengikuti sosialisasi', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.03', '08', 'D08.02', 1310, '3', 'Menegakkan integritas dan etika: pakta integritas, kode etik, pengendalian gratifikasi dan benturan kepentingan', E'• Penandatanganan pakta integritas\n• Kode etik dan sanksi pelanggaran\n• Pengelolaan gratifikasi dan benturan kepentingan', E'• Pakta integritas bertanda tangan\n• SK/pedoman kode etik\n• Laporan gratifikasi dan pernyataan bebas benturan kepentingan\n• Berita acara penanganan pelanggaran', 'Paling lambat 31 Januari; pelaporan gratifikasi maksimal 30 hari kerja sejak penerimaan', E'• 100% pejabat dan pegawai menandatangani pakta integritas\n• Kode etik memuat sanksi yang jelas dan diterapkan konsisten\n• Tidak ada pelanggaran tanpa tindak lanjut', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.04', '08', 'D08.02', 1320, '4', 'Menata struktur organisasi, tugas-fungsi, dan pendelegasian wewenang', E'• Kesesuaian struktur dengan tugas dan fungsi\n• Peta jabatan dan uraian tugas\n• Kejelasan pelimpahan wewenang dan tanggung jawab', E'• Peraturan kepala daerah tentang SOTK/Tupoksi\n• Peta jabatan dan uraian tugas\n• SK pendelegasian wewenang (PA/KPA, PPK, PPTK, bendahara)', 'Paling lambat 31 Januari; 30 hari kerja sejak perubahan struktur atau pejabat', E'• 100% jabatan memiliki uraian tugas terkini\n• Tidak ada tumpang tindih atau kekosongan tugas\n• Pendelegasian tertulis, sesuai batas kewenangan dan kompetensi', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.05', '08', 'D08.02', 1330, '5', 'Membina SDM dan memenuhi komitmen terhadap kompetensi', E'• Analisis kebutuhan kompetensi\n• Rencana dan realisasi pengembangan kompetensi\n• Penilaian kinerja pegawai', E'• Dokumen analisis kebutuhan diklat\n• Rencana pengembangan kompetensi\n• Sertifikat/laporan pelatihan\n• SKP/penilaian kinerja pegawai', 'Rencana: paling lambat 28 Februari; realisasi dilaporkan triwulanan (tiap tanggal 10 setelah triwulan berakhir)', E'• Setiap pegawai memiliki rencana pengembangan kompetensi\n• Pengembangan kompetensi sesuai ketentuan minimal jam pelajaran ASN (diusulkan ≥ 20 JP/pegawai/tahun)\n• Penempatan pegawai sesuai kompetensi jabatan', 'opd', 'OPD', 'APIP', 'triwulan', '', 0, null, null),
  ('D08.02.06', '08', 'D08.02', 1340, '6', 'Menetapkan tujuan OPD dan konteks penilaian risiko', E'• Keselarasan tujuan dengan Renstra/Renja/IKU\n• Penetapan kriteria probabilitas dan dampak risiko\n• Penetapan selera dan toleransi risiko', E'• Renstra, Renja, dan Perjanjian Kinerja\n• Dokumen konteks risiko\n• Matriks kriteria risiko dan selera risiko', 'Paling lambat 28 Februari', E'• Seluruh program/kegiatan prioritas memiliki tujuan terukur\n• Kriteria risiko disahkan Kepala OPD dan dipahami seluruh unit', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.07', '08', 'D08.02', 1350, '7', 'Mengidentifikasi dan menganalisis risiko pada proses bisnis dan kegiatan', E'• Cakupan risiko (strategis, operasional, keuangan, kepatuhan, fraud)\n• Penyebab, dampak, dan pemilik risiko\n• Tingkat risiko (probabilitas × dampak)', E'• Daftar/register risiko\n• Formulir identifikasi dan analisis risiko\n• Notulen workshop/FGD penilaian risiko', 'Paling lambat 31 Maret', E'• 100% program/kegiatan prioritas teridentifikasi risikonya\n• Setiap risiko memiliki penyebab, dampak, level, dan pemilik risiko\n• Risiko fraud dan korupsi teridentifikasi', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.08', '08', 'D08.02', 1360, '8', 'Mengevaluasi risiko dan menyusun Rencana Tindak Pengendalian (RTP)', E'• Peta risiko dan prioritas penanganan\n• Rencana tindak pengendalian (opsi: hindari, kurangi, bagi, terima)\n• Penanggung jawab dan target waktu RTP', E'• Peta risiko (risk map)\n• Dokumen RTP\n• SK/persetujuan Kepala OPD atas RTP', 'Paling lambat 30 April', E'• 100% risiko level tinggi/ekstrem memiliki RTP\n• RTP spesifik, terukur, memiliki PIC dan tenggat\n• RTP terintegrasi dalam Renja/DPA', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.09', '08', 'D08.02', 1370, '9', 'Memutakhirkan profil risiko secara berkala', E'• Reviu risiko baru atau berubah\n• Realisasi RTP\n• Penurunan tingkat risiko (risiko residual)', E'• Laporan pemantauan risiko triwulanan\n• Register risiko terbarui', 'Setiap triwulan, paling lambat tanggal 10 setelah triwulan berakhir', E'• Pemutakhiran dilakukan pada setiap triwulan\n• Realisasi RTP ≥ 90% dari rencana\n• Risiko residual berada dalam batas toleransi', 'opd', 'OPD', 'APIP', 'triwulan', '', 0, null, null),
  ('D08.02.10', '08', 'D08.02', 1380, '10', 'Menyusun dan mereviu Standar Operasional Prosedur (SOP) proses bisnis utama', E'• Cakupan SOP terhadap proses bisnis\n• Kesesuaian SOP dengan RTP dan peraturan\n• Sosialisasi dan kepatuhan pelaksanaan SOP', E'• SOP yang ditetapkan (SK Kepala OPD)\n• Daftar induk SOP\n• Bukti sosialisasi dan evaluasi SOP', 'Paling lambat 31 Maret; reviu SOP minimal sekali setahun', E'• 100% proses bisnis utama dan layanan publik memiliki SOP\n• SOP memuat titik kendali, pelaksana, mutu baku, dan waktu\n• SOP dipatuhi (hasil uji petik tidak menunjukkan penyimpangan material)', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.11', '08', 'D08.02', 1390, '11', 'Menerapkan otorisasi, pemisahan fungsi, dan pengendalian fisik atas aset', E'• Pemisahan fungsi otorisasi, pelaksanaan, pencatatan, dan penyimpanan\n• Otorisasi transaksi oleh pejabat berwenang\n• Pengamanan aset dan pencatatan', E'• Matriks pemisahan fungsi\n• SK pejabat pengelola keuangan dan aset\n• Kartu inventaris barang (KIB) dan berita acara opname', 'Pemisahan fungsi: 31 Maret; inventarisasi/opname aset minimal semesteran (30 Juni dan 31 Desember)', E'• Tidak ada rangkap fungsi yang saling bertentangan\n• Selisih fisik aset dengan catatan = 0 atau terselesaikan ≤ 30 hari\n• Seluruh transaksi memiliki otorisasi sah', 'opd', 'OPD', 'APIP', 'semester', '', 0, null, null),
  ('D08.02.12', '08', 'D08.02', 1400, '12', 'Mengendalikan pengelolaan keuangan, pengadaan barang/jasa, dan reviu berjenjang', E'• Rekonsiliasi dan verifikasi dokumen pertanggungjawaban\n• Kepatuhan proses pengadaan\n• Reviu berjenjang oleh atasan langsung', E'• Berita acara rekonsiliasi bulanan\n• Checklist verifikasi SPJ\n• Dokumen pengadaan dan hasil reviu\n• Laporan realisasi anggaran', 'Rekonsiliasi dan reviu paling lambat 10 hari kerja setelah akhir bulan', E'• Tidak ada selisih yang tidak terekonsiliasi\n• SPJ lengkap, akurat, dan sah\n• Tidak ada temuan berulang atas permasalahan yang sama', 'opd', 'OPD', 'APIP', 'bulanan', '', 0, null, null),
  ('D08.02.13', '08', 'D08.02', 1410, '13', 'Mengendalikan pengelolaan sistem informasi, data, dan kelangsungan layanan', E'• Kebijakan keamanan informasi dan hak akses\n• Pencadangan (backup) data\n• Rencana kelangsungan layanan', E'• SK/kebijakan keamanan informasi\n• Daftar hak akses pengguna\n• Log backup dan hasil uji pemulihan data', 'Kebijakan: 30 April; reviu hak akses dan uji backup: semesteran', E'• Hak akses sesuai tugas dan dicabut ≤ 3 hari kerja saat mutasi/pensiun\n• Backup berhasil dan dapat dipulihkan\n• Tidak ada insiden kebocoran data tanpa penanganan', 'opd', 'OPD', 'APIP', 'semester', '', 0, null, null),
  ('D08.02.14', '08', 'D08.02', 1420, '14', 'Memantau kinerja melalui reviu capaian program dan kegiatan', E'• Perbandingan realisasi dengan target (fisik dan keuangan)\n• Analisis deviasi dan tindak perbaikan', E'• Laporan capaian kinerja triwulanan\n• Notulen rapat evaluasi kinerja\n• Rencana perbaikan atas deviasi', 'Setiap triwulan, paling lambat tanggal 10 setelah triwulan berakhir', E'• Seluruh indikator kinerja dipantau\n• Deviasi > 10% dianalisis dan ditindaklanjuti\n• Data kinerja akurat dan dapat ditelusuri', 'opd', 'OPD', 'APIP', 'triwulan', '', 0, null, null),
  ('D08.02.15', '08', 'D08.02', 1430, '15', 'Melaksanakan pemantauan berkelanjutan oleh atasan langsung', E'• Pengawasan melekat\n• Pencatatan hasil pemantauan\n• Tindak koreksi segera', E'• Laporan/catatan pengawasan melekat\n• Form monitoring kegiatan\n• Bukti tindak koreksi', 'Pemantauan bulanan; laporan paling lambat tanggal 5 bulan berikutnya', E'• Seluruh unit kerja dipantau tiap bulan\n• Penyimpangan ditindaklanjuti ≤ 14 hari kerja', 'opd', 'OPD', 'APIP', 'bulanan', '', 0, null, null),
  ('D08.02.16', '08', 'D08.02', 1440, '16', 'Melaksanakan penilaian mandiri (self-assessment) dan evaluasi terpisah atas SPIP', E'• Skor/level maturitas SPIP OPD\n• Kelemahan pengendalian yang teridentifikasi\n• Reviu oleh Inspektorat/APIP', E'• Kertas kerja penilaian mandiri maturitas SPIP\n• Laporan hasil evaluasi\n• Berita acara reviu APIP', 'Penilaian mandiri paling lambat 30 Juni; evaluasi akhir tahun paling lambat 30 November', E'• Level maturitas SPIP minimal 3 (Terdefinisi) dan meningkat dari tahun sebelumnya\n• Seluruh unsur dinilai berdasarkan bukti\n• Kelemahan dituangkan dalam rencana perbaikan', 'opd', 'OPD', 'APIP', 'semester', '', 0, null, null),
  ('D08.02.17', '08', 'D08.02', 1450, '17', 'Menindaklanjuti hasil pemantauan, evaluasi, dan rekomendasi pengawasan', E'• Matriks rencana tindak lanjut\n• Persentase rekomendasi yang diselesaikan\n• Penyelesaian temuan berulang', E'• Matriks tindak lanjut\n• Bukti penyelesaian (dokumen, penyetoran, perbaikan SOP)\n• Laporan status tindak lanjut', 'Rencana tindak lanjut ≤ 14 hari kerja dan penyelesaian ≤ 60 hari sejak hasil diterima', E'• 100% rekomendasi ditindaklanjuti sesuai substansi\n• Tidak ada temuan berulang\n• Perbaikan tercermin dalam SOP/RTP', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D08.02.18', '08', 'D08.02', 1460, '18', 'Melaporkan penyelenggaraan SPIP dan melakukan perbaikan berkelanjutan', E'• Laporan tahunan penyelenggaraan SPIP\n• Pembelajaran dan rencana perbaikan tahun berikutnya\n• Kebijakan strategis yang diperbarui', E'• Laporan tahunan SPIP OPD\n• Surat penyampaian ke Kepala Daerah dan Inspektorat\n• Rencana perbaikan SPIP tahun berikutnya', 'Paling lambat 15 Desember (laporan tahunan); rencana perbaikan terintegrasi saat penyusunan Renja berikutnya', E'• Laporan memuat kondisi, kendala, dan rekomendasi perbaikan\n• Disetujui Kepala OPD sebelum disampaikan\n• Perbaikan menjadi input penyusunan rencana kerja tahun berikutnya', 'opd', 'OPD', 'APIP', 'tahunan', '', 0, null, null),
  ('D09.02.04', '09', 'D09.02', 1570, '7', 'Keputusan DPRD & Penyampaian Rekomendasi ke KDH', 'DPRD menetapkan Keputusan berisi catatan/rekomendasi dan disampaikan ke KDH dalam paripurna', 'Keputusan DPRD & Notulen Paripurna Rekomendasi', 'Paling lambat 30 hari setelah LKPJ diterima DPRD', 'Keputusan DPRD diterbitkan, paripurna rekomendasi dilaksanakan', 'daerah', 'BAPPEDA', 'TIM', 'tahunan', '', 1, null, null),
  ('D09.06.01', '09', 'D09.06', 1710, '21', 'Penyusunan Laporan Realisasi APBDes oleh PTPKD', 'PTPKD menyusun LRA APBDes, Laporan Kekayaan Desa, dan Perhitungan SiLPA', 'Laporan Realisasi APBDes (LRA, Kekayaan Desa, SiLPA)', 'Paling lambat 30 Januari setelah TA berakhir', 'Laporan diserahkan PTPKD ke Kepala Desa tepat waktu', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Desa', 1, 1, 30),
  ('D09.06.02', '09', 'D09.06', 1720, '22', 'Pembahasan Rancangan Perdes dengan BPD & Penetapan', 'BPD membahas dan menyetujui; Kepala Desa menetapkan Perdes', 'Perdes Pertanggungjawaban APBDes', 'Paling lambat 15 Maret setelah TA berakhir', 'Perdes ditetapkan, proses musyawarah BPD terdokumentasi', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Desa', 1, 3, 15),
  ('D09.06.03', '09', 'D09.06', 1730, '23', 'Penyampaian Perdes ke Bupati melalui Camat', 'Perdes yang ditetapkan disampaikan ke Bupati melalui Camat sebagai evaluasi', 'Bukti Penyampaian Perdes ke Camat/Bupati', 'Paling lambat 15 Maret setelah TA berakhir', 'Perdes disampaikan tepat waktu', 'opd', 'OPD', 'KEPALA_OPD', 'tahunan', 'Desa', 1, 3, 15);

-- Periode yang sah menurut frekuensi langkah.
create function private.valid_period(frequency text, period text) returns boolean language sql immutable set search_path = '' as $$
  select case frequency when 'tahunan' then period = '' when 'semester' then period ~ '^S[12]$'
    when 'caturwulan' then period ~ '^C[1-3]$' when 'triwulan' then period ~ '^T[1-4]$'
    else period ~ '^(0[1-9]|1[0-2])$' end
$$;

-- Identitas langkah tetap. Cakupan, frekuensi, dan jenis objek menentukan arti catatan yang sudah ada,
-- sehingga tidak dapat diubah setelah langkahnya dicatat.
create function private.guard_instrument_step() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (new.id, new.dimension, new."groupId", new.sort) is distinct from (old.id, old.dimension, old."groupId", old.sort) then
    raise exception 'Identitas langkah instrumen tidak dapat diubah.' using errcode = '42501';
  end if;
  if (new.scope, new.frequency, new."objectLabel" = '', new."yearOffset") is distinct from (old.scope, old.frequency, old."objectLabel" = '', old."yearOffset")
    and exists(select 1 from public.instrument_records where "stepId" = old.id) then
    raise exception 'Cakupan, frekuensi, objek, dan siklus tahun tidak dapat diubah karena langkah ini sudah dicatat.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger guard_instrument_step before update on public.instrument_steps
  for each row execute function private.guard_instrument_step();

-- 2. Catatan realisasi.
create table public.instrument_records (
  id text primary key default gen_random_uuid()::text,
  "stepId" text not null references public.instrument_steps(id),
  year text not null check (year ~ '^[0-9]{4}$'),
  "opdId" text references public.opd(id),
  period text not null default '',
  object text not null default '' check (length(object) <= 200),
  "completedOn" date not null,
  document text not null check (length(trim(document)) between 1 and 500),
  note text not null default '' check (length(note) <= 2000),
  status text not null default 'Dilaporkan' check (status in ('Dilaporkan', 'Dikembalikan', 'Terverifikasi')),
  "reviewNote" text not null default '' check (length("reviewNote") <= 2000),
  "verifiedAt" timestamptz, "verifiedBy" uuid references auth.users(id) on delete set null,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
comment on column public.instrument_records.period is 'Kosong (tahunan), S1–S2, C1–C3, T1–T4, atau 01–12 menurut frekuensi langkah.';
create unique index instrument_records_slot on public.instrument_records
  ("stepId", year, coalesce("opdId", ''), period, lower(object));
create index instrument_records_opd on public.instrument_records("opdId");

alter table public.evidence add column "instrumentRecordId" text references public.instrument_records(id);
alter table public.evidence
  drop constraint evidence_parent,
  drop constraint evidence_path,
  add constraint evidence_parent check (
    num_nonnulls("activityId", "lhpId", "documentId", "reportId", "decisionId", "villageProgressId", "instrumentRecordId") = 1),
  add constraint evidence_path check (
    coalesce(path = 'activities/' || "activityId" || '/' || id, false) or coalesce(path = 'lhp/' || replace("lhpId", '/', '_') || '/' || id, false)
    or coalesce(path = 'documents/' || "documentId" || '/' || id, false) or coalesce(path = 'reports/' || "reportId" || '/' || id, false)
    or coalesce(path = 'decisions/' || "decisionId" || '/' || id, false)
    or coalesce(path = 'villages/' || "villageProgressId" || '/' || id, false)
    or coalesce(path = 'instruments/' || "instrumentRecordId" || '/' || id, false));
create index evidence_instrument_record on public.evidence("instrumentRecordId");

-- Administrator (has_stage_role bernilai benar untuk semua peran) juga dapat mengoreksi dan menghapus catatan
-- yang sudah terverifikasi; koreksinya masuk riwayat catatan dan audit log.
create function private.guard_instrument_record() returns trigger language plpgsql set search_path = '' as $$
declare s public.instrument_steps; unit text; review text; event text := ''; author boolean; approver boolean; admin boolean;
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  select * into s from public.instrument_steps where id = coalesce(new."stepId", old."stepId");
  unit := coalesce(new."opdId", old."opdId");
  author := private.has_stage_role(s.author, unit);
  approver := private.has_stage_role(s.approver, unit);
  admin := private.current_role() = 'Admin KSKK';
  if tg_op = 'DELETE' then
    if not author or (old.status = 'Terverifikasi' and not admin) then
      raise exception 'Catatan yang sudah terverifikasi hanya dapat dihapus Administrator.' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if (new."stepId", new.year, new."opdId") is distinct from (old."stepId", old.year, old."opdId") then
      raise exception 'Langkah, tahun, dan perangkat daerah catatan tidak dapat diubah.' using errcode = '42501';
    end if;
  else
    if s.id is null or not s.active then raise exception 'Langkah instrumen ini tidak digunakan.' using errcode = '23514'; end if;
    if (s.scope = 'opd') <> (new."opdId" is not null) then
      raise exception 'Perangkat daerah catatan tidak sesuai dengan cakupan langkahnya.' using errcode = '23514';
    end if;
  end if;
  new.object := trim(new.object); new.document := trim(new.document);
  if not private.valid_period(s.frequency, new.period) then
    raise exception 'Periode tidak sesuai dengan frekuensi langkah.' using errcode = '23514';
  end if;
  if (s."objectLabel" = '') <> (new.object = '') then
    raise exception 'Isian objek tidak sesuai dengan langkahnya.' using errcode = '23514';
  end if;
  if new."completedOn" > (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Realisasi waktu tidak boleh melewati hari ini.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if not author then raise exception 'Catatan diisi oleh penanggung jawab langkah ini.' using errcode = '42501'; end if;
    if new.status <> 'Dilaporkan' then raise exception 'Catatan baru harus berstatus Dilaporkan.' using errcode = '23514'; end if;
    new."reviewNote" := ''; new."verifiedAt" := null; new."verifiedBy" := null;
    new.history := jsonb_build_array(private.history_entry('Dilaporkan', null, ''));
    return new;
  end if;
  review := trim(new."reviewNote");
  new."reviewNote" := old."reviewNote"; new."verifiedAt" := old."verifiedAt"; new."verifiedBy" := old."verifiedBy";
  new.history := old.history;
  if new.status = old.status or (old.status = 'Dikembalikan' and new.status = 'Dilaporkan') then
    if not author or (old.status = 'Terverifikasi' and not admin) then
      raise exception 'Catatan hanya dapat diubah penanggung jawabnya sebelum terverifikasi.' using errcode = '42501';
    end if;
    if new.status = old.status then
      if old.status <> 'Terverifikasi' then return new; end if;
      event := 'Isi catatan dikoreksi Administrator.';
    else
      new."reviewNote" := '';
    end if;
  else
    if not approver then raise exception 'Catatan diverifikasi oleh pemeriksa langkah ini.' using errcode = '42501'; end if;
    if (new.period, new.object, new."completedOn", new.document, new.note)
      is distinct from (old.period, old.object, old."completedOn", old.document, old.note) then
      raise exception 'Isi catatan tidak dapat diubah saat diverifikasi.' using errcode = '42501';
    end if;
    if new.status = 'Terverifikasi' and old.status = 'Dilaporkan' then
      if not exists(select 1 from public.evidence where "instrumentRecordId" = old.id) then
        raise exception 'Unggah bukti sebelum memverifikasi.' using errcode = '23514';
      end if;
      new."verifiedAt" := now(); new."verifiedBy" := auth.uid(); new."reviewNote" := '';
    elsif new.status = 'Dikembalikan' and old.status in ('Dilaporkan', 'Terverifikasi') then
      if review = '' then raise exception 'Catatan pengembalian wajib diisi.' using errcode = '23514'; end if;
      new."reviewNote" := review; new."verifiedAt" := null; new."verifiedBy" := null; event := review;
    else
      raise exception 'Perpindahan status catatan dari % ke % tidak diizinkan.', old.status, new.status using errcode = '23514';
    end if;
  end if;
  new.history := old.history || private.history_entry(new.status, old.status, event);
  return new;
end $$;
create trigger guard_instrument_record before insert or update or delete on public.instrument_records
  for each row execute function private.guard_instrument_record();

-- Pengembalian diberitahukan kepada PD-nya; catatan baru cukup tampil di kotak masuk pemeriksa. Pengembalian
-- untuk langkah se-kabupaten tidak dikirim sebagai notifikasi karena akan diterima seluruh akun.
create function private.notify_instrument_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'Dikembalikan' or old.status = 'Dikembalikan' or new."opdId" is null then return null; end if;
  perform private.notify('DIKEMBALIKAN', s.name || ' TA ' || new.year || ' dikembalikan: ' || new."reviewNote", '/kotak-masuk', new."opdId")
  from public.instrument_steps s where s.id = new."stepId";
  return null;
end $$;
create trigger notify_instrument_record after update of status on public.instrument_records
  for each row execute function private.notify_instrument_record();

-- 3. Hak akses. Master dibaca semua akun aktif dan hanya diubah Administrator; catatan mengikuti batas OPD.
create function private.can_access_instrument_record(record_id text, writing boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.instrument_records r join public.instrument_steps s on s.id = r."stepId"
    where r.id = record_id and case when writing
      then private.current_role() = 'Admin KSKK' or (r.status <> 'Terverifikasi'
        and (private.has_stage_role(s.author, r."opdId") or private.has_stage_role(s.approver, r."opdId")))
      else private.current_role() is not null and (r."opdId" is null or private.can_read_opd(r."opdId")) end)
$$;
do $$ declare t text; begin
  foreach t in array array['instrument_steps','instrument_records'] loop
    execute format('create trigger version_record before update on public.%I for each row execute function private.bump_version()', t);
    execute format('create trigger audit_record after insert or update or delete on public.%I for each row execute function private.audit_change()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
grant select, update on public.instrument_steps to authenticated;
grant select, insert, update, delete on public.instrument_records to authenticated;
create policy instrument_step_read on public.instrument_steps for select to authenticated using (private.current_role() is not null);
create policy instrument_step_write on public.instrument_steps for update to authenticated
  using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');
create policy instrument_record_access on public.instrument_records for all to authenticated
  using (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")))
  with check (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")));

-- Satu pintu pemeriksaan berkas untuk semua jenis induk.
create function private.can_access_file(e public.evidence, writing boolean default false) returns boolean language sql stable set search_path = '' as $$
  select case
    when e."instrumentRecordId" is not null then private.can_access_instrument_record(e."instrumentRecordId", writing)
    when e."villageProgressId" is not null then private.can_access_village_progress(e."villageProgressId", writing)
    else private.can_access_attachment(e."activityId", e."lhpId", e."documentId", e."reportId", e."decisionId", writing) end
$$;
drop policy evidence_read on public.evidence;
drop policy evidence_insert on public.evidence;
drop policy evidence_delete on public.evidence;
create policy evidence_read on public.evidence for select to authenticated using (private.can_access_file(evidence));
create policy evidence_insert on public.evidence for insert to authenticated
  with check (created_by = auth.uid() and private.can_access_file(evidence, true));
create policy evidence_delete on public.evidence for delete to authenticated using (private.can_access_file(evidence, true));
drop policy kskk_file_insert on storage.objects;
drop policy kskk_file_delete on storage.objects;
create policy kskk_file_insert on storage.objects for insert to authenticated with check (bucket_id = 'kskk-evidence' and exists(
  select 1 from public.evidence e where e.path = storage.objects.name and e.created_by = auth.uid() and private.can_access_file(e, true)));
create policy kskk_file_delete on storage.objects for delete to authenticated using (bucket_id = 'kskk-evidence' and exists(
  select 1 from public.evidence e where e.path = storage.objects.name and private.can_access_file(e, true)));

-- 4. Penyimpanan atomik (selain daftar tabelnya, sama dengan 202612120002). Daftar tabel dipisahkan agar tabel
--    berikutnya cukup menggantinya tanpa menyalin seluruh fungsi.
create function private.savable_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['activities','milestones','warnings','procurement','lhp','settings','section_rows',
    'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','villages','village_progress',
    'instrument_steps','instrument_records']
$$;

revoke all on function private.guard_instrument_step(), private.guard_instrument_record(), private.notify_instrument_record(),
  private.valid_period(text, text), private.savable_tables(),
  private.can_access_instrument_record(text, boolean), private.can_access_file(public.evidence, boolean) from public, anon;
grant execute on function private.valid_period(text, text), private.savable_tables(),
  private.can_access_instrument_record(text, boolean), private.can_access_file(public.evidence, boolean) to authenticated;

create or replace function public.kskk_apply_changes(changes jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare change jsonb; t text; payload jsonb; cols text; vals text; assignments text; affected integer;
begin
  if private.current_role() is null then raise exception 'Akun tidak aktif.' using errcode = '42501'; end if;
  if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 500 then raise exception 'Perubahan tidak valid.'; end if;
  for change in select value from jsonb_array_elements(changes) loop
    t := change->>'table'; payload := change->'record';
    if t = 'notification_reads' then
      insert into public.notification_reads(notification_id) values (change->>'id') on conflict do nothing;
      continue;
    end if;
    if t is null or t <> all(private.savable_tables()) then
      raise exception 'Tabel tidak diizinkan.' using errcode = '42501';
    end if;
    if t = 'stage_unlocks' and change->>'operation' <> 'insert' then
      raise exception 'Pembukaan tahapan tidak dapat diubah atau dihapus.' using errcode = '42501';
    end if;
    if change->>'operation' = 'delete' then
      execute format('delete from public.%I where id = $1 and version = $2', t) using change->>'id', (change->>'version')::integer;
    elsif change->>'operation' in ('insert','update') then
      if jsonb_typeof(payload) <> 'object' or payload->>'id' is distinct from change->>'id' or payload ?| array['version','created_at','updated_at'] then raise exception 'Record tidak valid.'; end if;
      if exists(select 1 from jsonb_object_keys(payload) k where not exists(select 1 from pg_catalog.pg_attribute a where a.attrelid = format('public.%I',t)::regclass and a.attname = k and a.attnum > 0 and not a.attisdropped)) then raise exception 'Kolom tidak valid.'; end if;
      select string_agg(format('%I',k),', '), string_agg(format('r.%I',k),', '), string_agg(format('%I = r.%I',k,k),', ')
        into cols, vals, assignments from jsonb_object_keys(payload) k;
      if change->>'operation' = 'insert' then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r',t,cols,vals,t) using payload;
      else
        execute format('update public.%I as target set %s from jsonb_populate_record(null::public.%I,$1) r where target.id = $2 and target.version = $3',t,assignments,t) using payload,change->>'id',(change->>'version')::integer;
      end if;
    else raise exception 'Operasi tidak valid.'; end if;
    get diagnostics affected = row_count;
    if affected <> 1 then raise exception 'Data berubah atau akses ditolak. Muat ulang sebelum menyimpan.' using errcode = '40001'; end if;
  end loop;
end $$;

-- 5. Pembaruan otomatis lewat Supabase Realtime.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['instrument_steps', 'instrument_records'] loop
    if not exists (select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
