-- Perda Kabupaten Gorontalo Utara No. 1 Tahun 2026, Pasal I angka 1.
-- Nomor dan tipe mengikuti daftar 22 PD di luar kecamatan. ID lama dipertahankan
-- agar laporan, bukti, riwayat, serta batas akses berdasarkan opdId tetap berlaku.
alter table public.opd
  add column if not exists "sotkNo" smallint unique check ("sotkNo" > 0),
  add column if not exists type text check (type in ('A', 'B', 'C'));

insert into public.opd ("sotkNo", id, type, name, short) values
  ( 1, 'setda',        'B', 'Sekretariat Daerah', 'Setda'),
  ( 2, 'setwan',       'C', 'Sekretariat DPRD', 'Sekretariat DPRD'),
  ( 3, 'inspektorat',  'B', 'Inspektorat', 'Inspektorat'),
  ( 4, 'pendidikan',   'A', 'Dinas Pendidikan dan Kebudayaan', 'Dinas Pendidikan'),
  ( 5, 'kesehatan',    'A', 'Dinas Kesehatan, Pengendalian Penduduk, Keluarga Berencana, Pemberdayaan Perempuan dan Perlindungan Anak', 'Dinas Kesehatan, PPKB dan PPPA'),
  ( 6, 'pupr',         'A', 'Dinas Pekerjaan Umum, Penataan Ruang, Perumahan Rakyat, Kawasan Permukiman dan Pertanahan', 'Dinas PUPR'),
  ( 7, 'satpolpp',     'B', 'Dinas Satuan Polisi Pamong Praja', 'Satpol PP'),
  ( 8, 'sosial',       'A', 'Dinas Sosial, Pemberdayaan Masyarakat dan Desa', 'Dinas Sosial dan PMD'),
  ( 9, 'dukcapil',     'B', 'Dinas Kependudukan dan Pencatatan Sipil', 'Dukcapil'),
  (10, 'arsip',        'C', 'Dinas Kearsipan dan Perpustakaan', 'Dinas Kearsipan dan Perpustakaan'),
  (11, 'poraparekraf','A', 'Dinas Kepemudaan, Olahraga, Pariwisata dan Ekonomi Kreatif', 'Dinas Pora dan Parekraf'),
  (12, 'perhubungan',  'A', 'Dinas Lingkungan Hidup, Perikanan dan Perhubungan', 'Dinas LH, Perikanan dan Perhubungan'),
  (13, 'pertanian',    'A', 'Dinas Pertanian dan Ketahanan Pangan', 'Dinas Pertanian dan Ketahanan Pangan'),
  (14, 'transnaker',   'B', 'Dinas Transmigrasi dan Tenaga Kerja', 'Dinas Transmigrasi dan Tenaga Kerja'),
  (15, 'perindagkop',  'B', 'Dinas Perdagangan, Perindustrian, Koperasi dan Usaha Kecil Menengah', 'Dinas Perindagkop dan UKM'),
  (16, 'kominfo',      'B', 'Dinas Komunikasi dan Informatika', 'Dinas Kominfo'),
  (17, 'dpmptsp',      'B', 'Dinas Penanaman Modal dan Pelayanan Terpadu Satu Pintu', 'DPMPTSP'),
  (18, 'bappeda',      'A', 'Badan Perencanaan, Pembangunan, Riset dan Inovasi Daerah', 'Bapperida'),
  (19, 'bpkad',        'A', 'Badan Keuangan', 'Badan Keuangan'),
  (20, 'bkpsdm',       'C', 'Badan Kepegawaian dan Pengembangan Sumber Daya Manusia', 'BKPSDM'),
  (21, 'kesbangpol',   'B', 'Badan Kesatuan Bangsa dan Politik', 'Badan Kesbangpol'),
  (22, 'bpbd',         'A', 'Badan Penanggulangan Bencana Daerah', 'BPBD')
on conflict (id) do update set
  name = excluded.name, short = excluded.short, type = excluded.type, "sotkNo" = excluded."sotkNo"
where (opd.name, opd.short, opd.type, opd."sotkNo") is distinct from
      (excluded.name, excluded.short, excluded.type, excluded."sotkNo");

-- Ubah hanya label bawaan. Nama pribadi, jabatan khusus, role, dan aktivasi
-- akun lama tidak disentuh. Akun kabupaten tetap terpisah dari akun PD.
update public.profiles p
set name = case
  when p.role = 'Kepala OPD' and o.id = 'inspektorat' then 'Inspektur Daerah'
  when p.role = 'Kepala OPD' then 'Kepala ' || o.short
  else 'Operator ' || o.short end
from public.opd o join (values
  ('inspektorat','Inspektorat'), ('kesehatan','Dinas Kesehatan'),
  ('perhubungan','Dinas Perhubungan'), ('bappeda','Bappeda'), ('bpkad','BPKAD')
) as lama(id, label) on lama.id = o.id
where p."opdId" = o.id and (
  (p.role = 'Kepala OPD' and p.name = 'Kepala ' || lama.label) or
  (p.role = 'Operator OPD' and p.name = 'Operator ' || lama.label and o.short <> lama.label)
);

update public.profiles p set name = r.baru
from (values
  ('Bappeda',       'Bappeda',        'Bapperida'),
  ('BPKAD/TAPD',    'BPKAD/TAPD',     'Badan Keuangan / TAPD'),
  ('Pemeriksa D01', 'Kepala Bappeda', 'Kepala Bapperida'),
  ('Pemeriksa D02', 'Kaban Keuangan', 'Kepala Badan Keuangan'),
  ('Pemeriksa D05', 'Kepala BKPP',    'Kepala BKPSDM'),
  ('Pemeriksa D06', 'Kaban Keuangan', 'Kepala Badan Keuangan'),
  ('Pemeriksa D09', 'Kepala Bappeda', 'Kepala Bapperida')
) as r(peran, lama, baru)
where p."opdId" is null and p.role::text = r.peran and p.name = r.lama;
