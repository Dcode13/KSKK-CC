# KSKK Command Center

Aplikasi monitoring kinerja pemerintah daerah dengan Next.js, React, TypeScript, **Supabase Auth, PostgreSQL, dan Supabase Storage**.

Login menggunakan email/password akun yang telah diaktifkan administrator. Kegiatan, milestone, early warning, pengadaan, LHP, pengaturan, notifikasi, dan 77 submenu disimpan di database. Berkas evidence disimpan dalam bucket privat. Tidak ada lagi login bebas atau penyimpanan data operasional di localStorage.

## Menjalankan aplikasi

Gunakan Node.js 24 sesuai `.nvmrc`.

```bash
npm ci
cp .env.example .env.local
```

Isi `.env.local` dari **Project Settings → API** pada proyek Supabase Anda:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

`NEXT_PUBLIC_SUPABASE_URL` harus berupa URL API HTTPS proyek, bukan connection string PostgreSQL atau alamat pooler. Jika diperlukan untuk migrasi, simpan connection string PostgreSQL dalam `SUPABASE_DB_URL` di `.env.local` tanpa awalan `NEXT_PUBLIC_`. `.env.example` tetap berisi placeholder.

Kunci `anon` lama juga didukung melalui `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Aplikasi hanya membutuhkan publishable/anon key; **jangan memasukkan service-role key atau password database ke variabel `NEXT_PUBLIC_*`**.

Setelah database dan akun siap:

```bash
npm run dev
```

Buka http://localhost:3000. Mulai ulang server setelah mengubah environment. Build produksi memerlukan environment yang sama karena Next.js menyertakan variabel publik pada saat build.

Tanpa konfigurasi, halaman login menampilkan status koneksi belum diatur dan menonaktifkan login. Aplikasi tidak beralih ke data demo secara otomatis.

### Login cepat untuk demo

Khusus demo, atur `NEXT_PUBLIC_DEMO_LOGIN_SUFFIX` untuk menampilkan seluruh 59 akun dan mengisi email serta kata sandinya. Gunakan `.env.development.local` untuk pengembangan. **Kosongkan variabel ini di produksi. Semua pengunjung yang dapat membuka demo dapat memakai akun yang ditampilkan, termasuk administrator.**

Pilih akun di **Login cepat**, lalu tekan **Masuk**. Sesudah masuk, gunakan **Ganti akun demo** di bawah profil kiri atau menu avatar. Pemilih menampilkan 6 akun kabupaten, 9 pemeriksa Instrumen Monev, 22 Kepala PD, dan 22 Operator PD. Pemeriksa tampil dengan nomor Monev dan nama jabatannya, misalnya **Monev 1 · Kepala Bapperida**. Akun pemeriksa terpisah dari akun Kepala PD, walaupun pejabatnya sama. Login dan hak akses tetap diperiksa oleh Supabase.

Dasbor Operator dan Kepala PD menampilkan lima pembaruan terbaru dari Supabase sesuai hak akses akun. Klik laporan untuk membuka periode dan perangkat daerah yang sesuai. Draf tercatat sebagai draf sampai Kepala PD mengirim laporan.

Jalankan `npm run test:live` saat server pengembangan berhenti untuk menguji kedua kelompok akun. Tes memeriksa laporan Kominfo dari akun Operator dan Bupati, lalu membandingkan cakupan akses Sekretaris DPRD dan Operator BPBD. Tes menjalankan login dan pemeriksaan EWS harian tanpa membuat atau mengirim laporan.

## Menyiapkan proyek Supabase

1. Buat proyek Supabase PostgreSQL.
2. Jalankan file berikut secara berurutan melalui **SQL Editor**, masing-masing sebagai satu eksekusi terpisah:
   - `supabase/migrations/202612100001_kskk_backend.sql`
   - `supabase/migrations/202612100002_section_catalog.sql`
   - `supabase/migrations/202612100003_workflow_roles.sql` (menambah role Bappeda dan BPKAD/TAPD; harus selesai sebelum file berikutnya)
   - `supabase/migrations/202612100004_workflow.sql` (alur kerja, kalender tahapan, Laporan KSKK PD, penghargaan/sanksi, mesin EWS)
   - `supabase/migrations/202612110001_sekda_role.sql` (menambah role Sekretaris Daerah; harus selesai sebelum file berikutnya)
   - `supabase/migrations/202612110002_sekda_workflow.sql` (hak baca Sekda dan penetapan SOP penyusunan RKPD/Renja PD)
   - `supabase/migrations/202612110003_renja_pedoman.sql` (enam langkah Renja PD sesuai pedoman: SOP disusun dan ditetapkan Sekda, tahap Forum Konsultasi Publik & Musrenbang)
   - `supabase/migrations/202612110004_tahun_kerja.sql` (membuka ROK dan dokumen pemilihan TA aktif, karena Renja PD dan RUP-nya ditetapkan di luar sistem)
   - `supabase/migrations/202612110005_teks_indonesia.sql` (riwayat peringatan dan notifikasi mesin EWS dalam bahasa Indonesia; kode status tidak berubah)
   - `supabase/migrations/202612110006_tim_penyusun_role.sql` (menambah role Tim Penyusun Renja; harus selesai sebelum file berikutnya)
   - `supabase/migrations/202612110007_tim_penyusun_renja.sql` (Rancangan Awal Renja PD disusun Tim Penyusun Renja, ditetapkan Kepala PD)
   - `supabase/migrations/202612110008_operator_tim_penyusun.sql` (Operator OPD menjadi Tim Penyusun Renja PD-nya)
   - `supabase/migrations/202612110009_renja_pengunggah.sql` (SK Tim dan Rancangan Akhir diunggah Kepala PD)
   - `supabase/migrations/202612110010_renja_diajukan_bappeda.sql` (Bappeda memverifikasi Rancangan Akhir dan mengajukannya kepada Bupati; Bupati membuka berkasnya dan menetapkan Renja PD tanpa mengunggah)
   - `supabase/migrations/202612110011_renja_ditetapkan_bupati.sql` (Bappeda hanya memverifikasi Rancangan Akhir; Rancangan Akhir dan Renja PD ditetapkan Bupati dengan Keputusan Bupati yang sama, dan dokumen yang dikembalikan Bupati kembali ke Kepala PD)
   - `supabase/migrations/202612110012_pembaruan_otomatis.sql` (mendaftarkan tabel aplikasi ke Supabase Realtime untuk pembaruan otomatis)
   - `supabase/migrations/202612120001_tahapan_periode_dan_perubahan.sql` (tahapan RPJMD, Renstra PD, Data Sektoral, SSH Perubahan, dan APBD Perubahan; tanggal pelantikan KDH dan tenggat relatif)
   - `supabase/migrations/202612120002_pemantauan_desa.sql` (daftar desa serta laporan Musdes, RKPDes, dan APBDes per desa). Aplikasi membaca tabel dari migrasi ini saat memuat data, sehingga kedua migrasi harus dijalankan **sebelum** versi aplikasi ini dipasang
   - `supabase/migrations/202612140001_instrumen_monev.sql` (master 90 langkah Instrumen Monev dan catatan realisasinya). Jalankan **sebelum** versi aplikasi ini dipasang karena tabelnya dibaca saat memuat data
   - `supabase/migrations/202612140002_skor_instrumen.sql` (skor 100/50/0 Instrumen Monev), juga **sebelum** versi aplikasi ini dipasang
   - `supabase/migrations/202612160001_peran_pemeriksa.sql` (sembilan peran baru, jalankan secara terpisah)
   - `supabase/migrations/202612160002_pemeriksaan_dimensi.sql` (pemeriksa, izin baca dokumen, penilaian, dan penonaktifan profil Tim Pengendali KSKK)
   - `supabase/migrations/202612170001_hapus_tim_pengendali.sql` (Tim Pengendali KSKK dihapus dari aturan akses, fungsi, pesan galat, dan data contoh; tugasnya dijalankan Administrator)
   - `supabase/migrations/202612170002_keterangan_tenggat_rpjmd.sql` (keterangan tenggat Penyempurnaan RPJMD: tanggal diisi Administrator)
   - `supabase/migrations/202612220001_tahapan_instrumen.sql` (738 tahapan KSKK 2027) dan `202612220002_isian_tahapan.sql` (isian tahapan), **sebelum** versi aplikasi ini dipasang karena aplikasi membaca kedua tabelnya saat memuat data
   - `supabase/migrations/202612270001_sotk_gorontalo_utara.sql` (nama, tipe dan nomor 22 PD serta penyesuaian label profil bawaan)
   - `supabase/migrations/202612300001_tahapan_apbd.sql` (isian per PD, bukti privat dan pemeriksaan siklus APBD). Sebelum migrasi, formulir tersedia untuk pratinjau saja.
   - `supabase/migrations/202612300002_pemeriksa_satu_akun.sql` (satu akun Kepala PD dapat bertugas memeriksa satu dimensi atau lebih lewat kolom `profiles."reviewDimensions"`)
   - `supabase/migrations/202612300003_draf_persetujuan.sql` (menu Draf Persetujuan Dokumen: tabel `approval_drafts`, izin, berkas, dan notifikasinya). Sebelum migrasi, halamannya hanya menampilkan dokumen tahapan.
3. Untuk lingkungan demonstrasi, jalankan `supabase/seed.sql` setelah seluruh migrasi. Ini opsional; data contoh tidak dimasukkan otomatis ke proyek hosted.
   Setelah migrasi (dan seed, bila dipakai), jalankan skrip di `supabase/setup/` secara berurutan:
   - `01_periksa_migrasi.sql`: memastikan migrasi lengkap (semua kolom `true`) dan menampilkan jumlah kegiatan berprogres tanpa berkas per OPD, yang akan mendapat warning "Evidence tidak lengkap" pada pemeriksaan EWS pertama.
   - `02_akun_peran.sql`: menetapkan role akun Bupati, Sekretaris Daerah, Bappeda, dan BPKAD/TAPD berdasarkan email. Isi email terlebih dahulu.
   - `03_ews_terjadwal.sql` (opsional): mengaktifkan Supabase Cron dan menjadwalkan EWS harian pukul 00.05 WITA.
   - `04_akun_tim_penyusun.sql` (opsional): menetapkan akun anggota Tim Penyusun Renja tambahan di luar operator untuk masing-masing PD. Isi email per PD terlebih dahulu.
   - `05_akun_pd.sql` menampilkan jumlah Kepala dan Operator setiap PD. Untuk menetapkan akun, buat pengguna di Auth dahulu dan isi email yang sesuai.
   - `06_pisah_akun_pemeriksa.sql` (hanya bila akun Kepala PD pernah diberi tugas memeriksa): mencabut tugas itu untuk dimensi yang sudah memiliki akun pemeriksa aktif. Tidak ada akun yang dihapus.
4. Di **Authentication → Providers → Email**, aktifkan login email/password. Nonaktifkan pendaftaran publik untuk aplikasi internal ini.
5. Buat pengguna lewat **Authentication → Users → Add user → Create new user**. Gunakan email dan password sendiri, dengan email terkonfirmasi.
6. Aktifkan profil dan tetapkan role melalui SQL Editor seperti contoh di bawah.

Alternatif migrasi menggunakan Supabase CLI (jangan menerapkan ulang SQL yang sudah dijalankan manual):

```bash
npx supabase@3.5.0 login
npx supabase@3.5.0 link --project-ref PROJECT_REF
npx supabase@3.5.0 db push --remote
```

`db push --remote` menerapkan skema dan katalog submenu ke proyek yang telah ditautkan; data contoh tetap opsional. Pada CLI versi 3, `db push` tanpa `--remote` menargetkan database lokal.

### Akun administrator pertama

Setelah akun dibuat di Supabase Auth, ganti email pada query berikut:

```sql
update public.profiles
set name = 'Administrator KSKK', role = 'Admin KSKK', active = true
where id = (select id from auth.users where email = 'admin@instansi.go.id');
```

Untuk akun Operator OPD:

```sql
update public.profiles
set name = 'Operator PUPR', role = 'Operator OPD', "opdId" = 'pupr', active = true
where id = (select id from auth.users where email = 'operator@instansi.go.id');
```

### Tim Penyusun Renja per perangkat daerah

Akun **Operator OPD** adalah Tim Penyusun Renja PD-nya, sehingga tidak perlu akun baru: setelah Kepala PD mengunggah dan menetapkan SK Tim Penyusun (langkah 3), operator menyusun dan mengajukan Rancangan Awal Renja PD (langkah 4), lalu Kepala PD menetapkannya. Kepala PD tidak menyusun langkah 4, dan operator tidak mengunggah SK Tim maupun Rancangan Akhir.

Bila PD ingin menambah anggota tim di luar operator, buat akunnya di Supabase Auth, isi emailnya per PD di `supabase/setup/04_akun_tim_penyusun.sql`, lalu jalankan skrip itu. Akun ber-role `Tim Penyusun Renja` hanya menyusun Rancangan Awal, tidak mengubah data operasional, dan menunya hanya Dasbor, Kotak Masuk, Alur Kerja KSKK, Kalender KSKK, submenu Renja PD & Perubahan, dan Dokumen Perencanaan. Skrip menolak email yang belum terdaftar dan akun yang sudah aktif dengan role lain (misalnya Kepala OPD), dan tidak mengubah apa pun bila ada yang ditolak. Untuk satu akun:

```sql
update public.profiles
set name = 'Tim Renja PUPR', role = 'Tim Penyusun Renja', "opdId" = 'pupr', active = true
where id = (select id from auth.users where email = 'renja.pupr@instansi.go.id');
```

Akun Bupati memakai role `Pimpinan Daerah` (ditampilkan sebagai **Bupati**), karena hanya role ini yang menetapkan Renja PD, LKPD, dan Keputusan Bupati tentang penghargaan/sanksi. Akun Sekda, Bappeda, dan BPKAD/TAPD memakai role `Sekretaris Daerah`, `Bappeda`, dan `BPKAD/TAPD` tanpa `opdId`.

### SOTK Kabupaten Gorontalo Utara

Migrasi SOTK memuat 22 perangkat daerah dari daftar Perda Kabupaten Gorontalo Utara Nomor 1 Tahun 2026, di luar 11 kecamatan. Tabel `opd` memuat nama lengkap, nomor urut (`sotkNo`), tipe (`type`), dan nama pendek untuk tampilan. ID lama dipertahankan agar data terkait tetap terhubung. Misalnya, `perhubungan` kini merujuk ke Dinas Lingkungan Hidup, Perikanan dan Perhubungan. Singkatan Bapperida dipakai untuk Badan Perencanaan, Pembangunan, Riset dan Inovasi Daerah.

Untuk setiap PD, gunakan peran `Kepala OPD` dan `Operator OPD` dengan `opdId` yang sesuai. Peran kabupaten memiliki penugasan terpisah. Misalnya, Kepala PD Setda hanya menangani data Setda, sedangkan Sekretaris Daerah tingkat kabupaten dapat membaca seluruh PD. Peran perencanaan dan keuangan tetap menggunakan kode `Bappeda` dan `BPKAD/TAPD` untuk menjaga aturan RLS dan riwayat alur kerja.

Migrasi dan seed tidak membuat akun Auth. Untuk menghubungkan akun yang sudah dibuat, isi email pada `supabase/setup/05_akun_pd.sql`. Jika suatu email tidak ditemukan atau sudah aktif pada penugasan lain, semua perubahan dalam skrip itu dibatalkan. Administrator dapat memeriksa penugasan di **Data Induk → Perangkat Daerah**. Halaman **Pengguna**, **Manajemen Pengguna**, dan **Peran & Hak Akses** membaca profil dan status aktual dari Supabase.

Gunakan SQL Editor untuk mengganti role, OPD, atau status aktivasi. Pengguna hanya dapat mengganti nama profil sendiri dari aplikasi. Akun baru selalu **nonaktif**; metadata yang dikirim saat pendaftaran tidak dapat memberikan hak administrator.

## Hak akses

| Role | Akses |
| --- | --- |
| Admin KSKK (Administrator Sistem) | Akun teknis: seluruh OPD dan data, master OPD, dan dapat bertindak untuk peran mana pun; mengubah isi, penanggung jawab, frekuensi, dan tenggat langkah instrumen, serta mengoreksi atau menghapus catatannya walaupun sudah terverifikasi. Setiap tindakan tercatat atas nama akun tersebut |
| Pemeriksa D01 sampai D09, atau Kepala OPD dengan `reviewDimensions` | Memeriksa bukti dan catatan lintas OPD serta menetapkan nilai sesuai dimensi. Pemeriksa D09 juga mengevaluasi Laporan KSKK PD. |
| Pimpinan Daerah (Bupati) | Membaca data seluruh OPD; mengunggah dan menetapkan SE Penyusunan Renja; membuka Rancangan Akhir Renja PD yang diajukan Bapperida lalu menetapkannya sebagai Renja PD dengan nomor Keputusan Bupati, atau mengembalikannya kepada Kepala PD untuk diperbaiki (tanpa mengunggah berkas); menetapkan dokumen tahapan lain yang ditetapkan Bupati (Perbup, LKPD, dsb.) dan menetapkan atau menolak usulan penghargaan/sanksi dengan nomor Keputusan Bupati |
| Sekretaris Daerah | Membaca seluruh OPD serta hasil evaluasi, penghargaan, dan sanksi; tidak mengubah data operasional; menyusun dan menetapkan SOP penyusunan Renja PD setelah SE Bupati terbit |
| Bapperida | Membaca seluruh OPD; menyusun dokumen perencanaan dan pelaporan kinerja daerah (RPJMD, RKPD, LPPD, LAKIP, LKPJ); memverifikasi Renstra PD dan menyiapkan Perbupnya; menerima Data Sektoral PD; memverifikasi Rancangan Akhir Renja PD hasil Forum Konsultasi Publik & Musrenbang lalu mengajukannya kepada Bupati, atau mengembalikannya kepada Kepala PD untuk revisi. Bapperida tidak menetapkan Rancangan Akhir maupun Renja PD |
| Badan Keuangan / TAPD | Membaca seluruh OPD; menyusun dokumen penganggaran dan pelaporan keuangan daerah (SSH, KUA-PPAS, APBD, LKPD); menetapkan RKA PD dan DPA PD; menyusun SSH Perubahan, KUPA-PPAS Perubahan, dan Perda Perubahan APBD, serta menetapkan RKA Perubahan; memverifikasi LK OPD |
| Kepala OPD / Operator OPD | Membaca dan mengubah data operasional OPD sendiri; menyusun dokumen tahapan OPD; menindaklanjuti LHP dan mengisi tindakan korektif warning sendiri. Hanya Kepala OPD yang mengirim Laporan KSKK PD dan menetapkan dokumen yang penetapnya Kepala PD. Pada alur Renja, Kepala OPD mengunggah dan menetapkan SK Tim Penyusun serta mengunggah Rancangan Akhir; Operator OPD sekaligus Tim Penyusun Renja PD-nya: menyusun dan mengajukan Rancangan Awal Renja PD. Bila menjadi PD pembina desa, keduanya mencatat laporan Musdes dan APBDes, dan Kepala OPD memverifikasinya |
| Tim Penyusun Renja | Terikat pada satu OPD dan hanya membaca data OPD tersebut; tidak mengubah data operasional atau Laporan KSKK PD; menyusun dan mengajukan Rancangan Awal Renja PD setelah SK Tim Penyusun ditetapkan, sedangkan penetapannya oleh Kepala OPD. Role opsional untuk anggota tim di luar operator |
| Inspektorat/APIP | Membaca data seluruh OPD dan audit log; mengelola temuan/LHP dan submenu APIP; mereviu RPJMD dan Renstra PD; memverifikasi RKA PD, RKA Perubahan, RUP, dokumen pemilihan, LPPD, dan LAKIP |

Hanya Admin/APIP yang dapat membuat, mengubah substansi, menghapus, atau menyatakan temuan LHP selesai. Temuan baru dicatat lewat **Tambah temuan** di halaman APIP; tenggatnya dihitung dari jenisnya (Administratif 30 hari, TGR 60 hari, Rencana Aksi 10 hari kerja tanpa memperhitungkan libur nasional) dan dapat diubah. Paket pengadaan (**Tambah paket** di Pengadaan) dan tonggak capaian (**Tambah tonggak** pada rincian kegiatan) ditambahkan oleh role yang dapat mengubah kegiatannya; paket selalu terkait dengan satu ROK, dan jumlah bobot tonggak satu kegiatan maksimal 100%. Pengaturan daerah, bobot, dan parameter EWS dapat diubah Admin. Status notifikasi dibaca disimpan terpisah untuk setiap pengguna.

### Pemeriksa dokumen Instrumen Monev

Setiap dimensi memiliki satu akun pemeriksa dengan role pada tabel berikut dan `"opdId" = null`. Akun ini terpisah dari akun Kepala PD, walaupun pejabatnya sama: Kepala Bapperida memakai satu akun untuk urusan Bapperida, satu akun untuk memeriksa Perencanaan dan Data, dan satu akun untuk memeriksa Pelaporan. Kode D01 sampai D09 hanya dipakai di basis data; aplikasi menampilkan nama jabatan dan bidangnya. Untuk penugasan baru, buat pengguna di Auth lalu aktifkan profil dengan peran yang sesuai.

Basis data juga mendukung satu akun Kepala PD dengan tugas memeriksa lewat kolom `profiles."reviewDimensions"`. Akun seperti itu memilih tugasnya lewat **Bertugas sebagai** di atas halaman. Kolom ini kosong pada akun demo.

| Peran | Dimensi | Koordinator |
| --- | --- | --- |
| Pemeriksa D01 | Perencanaan dan Data | Kepala Bapperida |
| Pemeriksa D02 | Penganggaran | Kepala Badan Keuangan |
| Pemeriksa D03 | Pengadaan Barang dan Jasa | Kabag PBJ |
| Pemeriksa D04 | Pelayanan Publik | Asisten Pemerintahan dan Kesra |
| Pemeriksa D05 | Manajemen ASN | Kepala BKPSDM |
| Pemeriksa D06 | Pengelolaan Barang Milik Daerah | Kepala Badan Keuangan |
| Pemeriksa D07 | Optimalisasi Pendapatan Asli Daerah | Asisten Administrasi dan Umum |
| Pemeriksa D08 | Optimalisasi APIP pada Pencegahan | Inspektur Daerah |
| Pemeriksa D09 | Pelaporan | Kepala Bapperida |

Dasbor pemeriksa menjawab tiga hal: siapa yang sudah mengirim, bagaimana hasil pemeriksaannya, dan berkas apa yang dikirim.

- **Angka ringkas**: kiriman masuk, selesai diperiksa, menunggu pemeriksaan, dan perlu perbaikan.
- **Pengiriman data PD** (lingkaran) beserta daftar PD yang sudah dan belum mengirim.
- **Dokumen terkirim per PD** (batang) untuk tahap P1–P6 dan L1–L6 yang dipantau dimensinya.
- **Kiriman per bulan** (kolom) untuk 12 bulan.
- **Kiriman per kelompok instrumen** (batang).
- **Hasil pemeriksaan per PD** (batang bertumpuk). Pilih satu PD untuk langsung membuka dokumen dan buktinya.
- **Persetujuan dokumen** yang menunggu keputusan pemeriksa.
- **Dokumen dan bukti per PD**: judul dokumen, status, tanggal kirim, dan berkas yang dapat dibuka atau diunduh. Daftar dapat disaring menurut status pengiriman atau dicari.

Dasbor Bupati memuat **Pengiriman data PD**, **Dokumen terkirim per PD**, dan **Persetujuan dokumen**, dengan saringan sembilan dimensi. Pemeriksa hanya melihat dimensi tugasnya. Menu sampingnya memuat Dasbor, Draf Persetujuan Dokumen, dan kelompok instrumen dimensi tersebut. Tautan ke dimensi lain kembali ke kelompok pertama penugasannya.

Grafik memakai tahun kerja aktif saat dibuka. Pilih tahun kerja 2027 untuk menyaring kiriman APBD per tahap P1–P6 atau L1–L6 yang terkait dengan dimensi. PD dihitung sekali setelah ada minimal satu kiriman pada cakupan pilihan. Kiriman yang dikembalikan tetap dihitung. Draf yang belum dikirim, dokumen tingkat kabupaten, dan nilai pemeriksa tidak dihitung. Grafik menunjukkan pengiriman awal. Hasil verifikasi dapat dilihat di Instrumen Monev.

**Dokumen terkirim per PD** menghitung 31 titik pantau siklus APBD 2027 untuk setiap PD. Satu titik dihitung terkirim sejak ada satu subkegiatan yang bukan draf, termasuk yang dikembalikan. Pilih satu PD untuk melihat batang tiap tahap serta daftar dokumen yang sudah dan belum dikirim, lalu **Lihat bukti** untuk membuka berkasnya. Pemeriksa hanya menghitung titik pada dimensinya. Dimensi Pelayanan Publik dan Manajemen ASN tidak memantau titik pada siklus ini. Semua titik dihitung untuk semua PD karena pembagian dokumen per PD belum ditetapkan.

Daftar persetujuan mencakup semua tahun kerja. Pilih **Tinjau** untuk memeriksa bukti dan menjalankan tindakan sesuai kewenangan. Contohnya, Bupati dapat menetapkan dokumen dengan nomor keputusan atau mengembalikan dokumen untuk revisi. Untuk bukti APBD yang terkait beberapa dimensi, hanya pemeriksa pilihan PD yang dapat memverifikasi atau mengembalikannya.

Pilih **Unggahan PD** untuk melihat berkas dari seluruh kelompok dalam dimensi Anda. Buka nama PD untuk melihat dokumen asal, status, nama berkas, dan tanggal unggah. Gunakan **Buka** atau **Unduh** untuk memeriksa berkas. Anda dapat mencari nama berkas dan menyaring daftar menurut PD, tahun unggah, atau status unggahan. PD yang belum mengunggah berkas tetap tercantum. Dokumen tingkat kabupaten ditampilkan terpisah.

Pilih **Menunggu pemeriksaan** untuk membuka kotak masuk dimensi. Pilih **Penilaian dimensi** untuk melihat rekap per unit dan mengunduh CSV khusus dimensi itu. Buka bukti lalu pilih **Verifikasi** atau **Kembalikan** dengan alasan. Pemeriksa tidak dapat mengganti berkas penyusun. Untuk langkah yang memakai dokumen dari tahapan lain, periksa dokumen terkait lalu beri nilai di **Penilaian dimensi**. Persetujuan dan penetapan dokumen sumber mengikuti alur tahapan tersebut.

Administrator menangani jadwal, parameter EWS, daftar desa, pembukaan tahapan, penutupan peringatan, dan usulan penghargaan atau sanksi. Peran Tim Pengendali KSKK tidak dipakai lagi: migrasi menonaktifkan profilnya, mencegah aktivasi ulang, dan menghapusnya dari aturan akses. Penghapusan pengguna Auth dilakukan terpisah per proyek.

Aturan ini diterapkan oleh **Row Level Security PostgreSQL**, termasuk permintaan langsung ke Supabase Data API. Aplikasi browser tidak memegang kredensial istimewa. Halaman Next.js memuat antarmuka; seluruh pembacaan dan penulisan data dilindungi oleh Auth dan RLS.

## Menu dan Instrumen Monev

Menu samping dibagi menjadi **Ruang Kerja** (Dasbor, Kotak Masuk, Alur Kerja KSKK, Kalender KSKK), **Tahapan Kegiatan**, **Instrumen Monev**, **Monitoring & Evaluasi**, dan **Sistem**. Instrumen Monev berisi sembilan dimensi. Setiap dimensi membuka submenu kelompok langkahnya, 36 kelompok seluruhnya (`/monev/<dimensi>/<kelompok>`, misalnya `/monev/perencanaan-data/renja-pd`), disusul halaman data yang sudah ada di bawah judul **Data pendukung**: dokumen perencanaan di dimensi 01, SSH sampai APBD Perubahan di 02, pengadaan di 03, PAD/BERPADU di 07, LHP di 08, dan seterusnya. Alamat halaman data tidak berubah.

Menu samping hanya memuat halaman utama. Halaman data sejenis di satu dimensi menjadi satu tautan (misalnya **Pengadaan Barang/Jasa** untuk RUP, KAK & HPS, Tender, Kontrak, Mobilisasi, dan Pemantauan PBJ), dan setiap butir Monitoring & Evaluasi serta Sistem langsung membuka halaman pertamanya. Halaman lainnya dibuka dari tab di atas halaman, yang mengikuti menu role tersebut; Evaluasi & Penghargaan memakai tab di halamannya sendiri. Dengan begitu menu administrator memuat 60 tautan, sedangkan ke-128 halamannya tetap terjangkau. **Cari menu** tetap menemukan halaman yang dibuka dari tab.

Administrator melihat seluruh menu. Role lain hanya melihat pekerjaannya: kelompok instrumen dan halaman dokumen tampil bila role itu menjadi penyusun, verifikator, atau penetap tahapannya (tabel `stages`), atau penanggung jawab/pemeriksa langkahnya (tabel `instrument_steps`), sehingga menu ikut berubah bila administrator mengganti penanggung jawab. Modul di luar instrumen per role ditetapkan pada `roleModules` di `src/components/sites/kskk/menu.ts`. Menu hanya menyaring tampilan; hak baca dan tulis tetap ditegakkan RLS. Untuk pemeriksa, menu profil menampilkan identitas, peran, dan tombol keluar.

Halaman kelompok menampilkan langkah instrumen dengan nomor asli, variabel/sub-indikator, bukti, batas waktu, dan target ketepatannya. Dari 173 langkah:

| Langkah | Jumlah | Kolom Status |
| --- | --- | --- |
| Dokumennya dicatat pada tahapan pedoman | 58 | Status, tenggat, dan tombol unggah. Dokumennya sama dengan yang tampil di Kalender KSKK dan halaman dokumen, sehingga tidak diunggah dua kali |
| Tercakup dalam tahapan lain | 18 | "Dicatat bersama tahapan …" dan tautan ke tahapan itu; bukti dan tanggalnya belum dicatat sendiri |
| Dikerjakan di halaman modulnya | 7 | Tautan ke APIP & LHP atau Evaluasi & Penghargaan |
| Dicatat pada halaman instrumen | 90 | Status catatan dan tombol **Catat realisasi** |

Sembilan puluh langkah terakhir dicatat pada tabel `instrument_records` mengikuti tiga kolom isian instrumen: realisasi waktu pelaksanaan, realisasi dokumen/bukti, dan keterangan/tindak lanjut, beserta berkasnya. Alurnya Dilaporkan → Terverifikasi, atau Dikembalikan dengan catatan wajib. Penanggung jawab mencatat dan pemeriksa memverifikasi setelah buktinya diunggah sesuai dimensi masing-masing. Langkah triwulan, semester, caturwulan, dan bulanan dicatat per periode; langkah PBJ per paket pekerjaan dan Pertanggungjawaban APBDes per desa. Catatan yang menunggu pemeriksaan, dikembalikan, atau mendekati tenggat tampil di Kotak Masuk.

Isi 90 langkah itu disimpan di tabel `instrument_steps` dan diubah Administrator lewat tombol **Ubah** pada barisnya: nama, variabel, bukti, target, batas waktu, penanggung jawab, cakupan, frekuensi, objek, dan tanggal tenggat. Langkah yang tidak berlaku dapat dinonaktifkan. Cakupan, frekuensi, objek, dan siklus terkunci setelah langkahnya dicatat. Penanggung jawab awal mengikuti kolom Penanggung Jawab pada pedoman; pemeriksanya ditentukan oleh tiga karakter awal ID langkah. Tanggal tenggat hanya diisi bila instrumen menyebut tanggal dan tahunnya dengan pasti; tenggat SPIP, misalnya, tidak menyebut tahun sehingga belum dihitung terlambat.

Pilihan **Perangkat Daerah** berlaku bersama di **Tahapan Kegiatan**, **Monitoring**, **Evaluasi**, dan **Instrumen Monev**, termasuk tabel, ringkasan, unggahan, antrean pemeriksaan, dan ekspor CSV. Misalnya, pilih **Dinas Kominfo** untuk meninjau data Kominfo saja. Pilihan tetap aktif saat berpindah menu atau memuat ulang tab yang sama dan dihapus saat keluar. Untuk beralih, pilih PD lain atau kembali ke ringkasan seluruh PD. Akun PD hanya melihat PD-nya sendiri. Dokumen yang berlaku untuk seluruh kabupaten tetap tersedia sebagai acuan bersama.

Tahapan pedoman di luar instrumen tampil sebagai **Tahapan pendukung**. Nomor asli tidak unik (nomor 19 ganda pada APBD Perubahan, satu langkah PAD tanpa nomor, penomoran ulang di APIP), sehingga relasi data memakai ID seperti `D02.04.04`. Batas waktu dan target yang kosong pada lembar Excel ditandai "Perlu konfirmasi".

### Tahapan Kegiatan dan pemantauan APBD tahun kerja 2027

Di **Tahapan Kegiatan**, buka **Tahapan Perencanaan** (P1–P6, APBD 2028 yang disusun pada 2027) atau **Tahapan Pelaksanaan** (L1–L6, APBD 2027). L2.4 memantau pengiriman LKPJ dan LKjIP TA 2026. Setiap tahap menampilkan periode, tanggal pantau, pelaksana, pengawas, validator, indikator dan contoh bukti.

1. Kepala atau Operator setiap PD memilih **Isi subkegiatan**. Akun PD hanya dapat mengisi untuk PD sendiri. Administrator dapat membantu setelah memilih PD. Satu titik pantau dapat memuat beberapa subkegiatan.
2. Pilih atau ketik nama subkegiatan, isi tanggal dan capaian, lalu pilih pemeriksa dari dimensi yang terkait. Simpan draf atau pilih berkas dan tekan **Kirim bukti**. Draf bisa dilanjutkan untuk menambah berkas. Unggahan menerima PDF, JPG, PNG, DOCX atau XLSX hingga 10 MB per berkas.
3. Tautan **Instrumen Monev** pada titik pantau membuka langkah terkait dengan filter PD yang sama. Pemeriksa dari dimensi terkait dapat melihat bukti. Hanya pemeriksa yang ditunjuk dapat memverifikasi atau mengembalikan dengan catatan wajib. Kotak Masuk menampilkan pengajuan untuk pemeriksa dan permintaan perbaikan untuk PD.
4. Setelah dikembalikan, gunakan **Perbaiki** untuk memperbarui isian atau lampiran lalu kirim kembali. Riwayat mencatat nama akun, peran, waktu dan catatan pemeriksaan. Tampilan seluruh PD menunjukkan daftar PD yang belum mengirim.

Isian disimpan di `apbd_entries` dan lampiran di bucket privat `kskk-evidence`. Langkah terkait menampilkan panduan siklus ketika tahun kerja aktif 2027. Pengajuan dan tautan langsung tetap membuka pemantauan berlabel tahun kerja 2027 bila tahun aktif berbeda. Tanggal pantau dan verifikasi bukti APBD tidak mengubah tenggat, status dokumen resmi atau skor langkah instrumen.

[Ringkasan siklus (PDF)](docs/prd/monev-kskk/Ringkasan-Siklus-APBD.pdf) dan [instrumen OPD (Excel)](docs/prd/monev-kskk/Instrumen-Monev-KSKK-APBD-2027-2028.xlsx) memuat pemetaan yang sama. Gunakan lembar **Siklus 2027** untuk membuka 31 pemeriksaan atau lihat kolom J–K pada 49 langkah terkait. Isian Excel tersimpan di berkas masing-masing. Kode seperti P2.3 mengikuti urutan pemeriksaan dalam setiap fase di `src/lib/kskk/siklus-apbd-2027.json`.

### Skor dan rekap sembilan dimensi

Tab **Rekap Instrumen Monev** pada Evaluasi (`/evaluasi?tab=rekap`) menampilkan nilai setiap perangkat daerah pada tahun kerja aktif. Bagi pemeriksa, memilih satu unit langsung membuka lembar penilaian dimensi penugasannya. Bagi peran lain, memilih satu unit membuka rekap sembilan dimensinya (rata-rata kecepatan, rata-rata ketepatan, nilai dimensi, kategori, dan jumlah indikator yang sudah dinilai), dan memilih satu dimensi membuka lembar penilaiannya. Rekap dapat diunduh sebagai CSV.

- Pemeriksa dimensi dan Administrator menetapkan skornya; PD membaca skornya sendiri, Bupati dan Sekda membaca semuanya. Skor disimpan di tabel `instrument_scores` beserta riwayatnya.
- **Kecepatan**: 100 tepat waktu, 50 terlambat sampai 7 hari kalender, 0 lebih dari itu. **Ketepatan**: 100 bukti lengkap dan sesuai, 50 sebagian, 0 tidak ada; di bawah 100 wajib bercatatan.
- **Isi dari saran** mengisi skor yang dapat dihitung dari tanggal penetapan dokumen atau realisasi terverifikasi terhadap tenggat yang pasti, dan 0 untuk dokumen yang belum ada lebih dari 7 hari setelah tenggat. Ketepatan tidak pernah disarankan 100 hanya karena berkas sudah diunggah. Saran baru tersimpan setelah pemeriksa menekan **Simpan penilaian**.
- Langkah berkala dinilai per periode dan langkah PBJ atau desa per catatannya; rata-ratanya dihitung sebagai satu indikator. Langkah yang tidak berlaku dikeluarkan dari penyebut dengan alasan wajib.
- 47 langkah se-kabupaten (RPJMD, RKPD, APBD, LKPD, dan sebagainya) dinilai sekali pada unit **Kabupaten** dan tidak masuk nilai PD; 126 langkah lainnya dinilai per PD.
- Kategori: ≥85 Sangat Baik, ≥70 Baik, ≥55 Cukup, ≥40 Kurang, di bawahnya Sangat Kurang. Yang belum dinilai ditulis **Belum Dinilai**, bukan nol, dan nilai dengan indikator yang belum lengkap diberi keterangan sementara.

Tiga hal belum ditetapkan instrumen dan menunggu keputusan Administrator: bobot kecepatan dan ketepatan (sementara 50:50), satuan 7 hari (sementara hari kalender), dan cara menghitung nilai keseluruhan. Lembar Sampul menyebut rata-rata seluruh indikator (metode A), sedangkan lembar Rekap merata-ratakan sembilan dimensi (metode B), sehingga keduanya ditampilkan. Nilai ini terpisah dari Nilai KSKK pada Laporan KSKK PD dan tidak otomatis menjadi dasar penghargaan atau sanksi. Perhitungannya berada di `src/lib/kskk/monev-score.ts`.

Teks asli 173 langkah berada di `src/lib/kskk/monev-steps.json` (untuk 90 langkah di atas, isi pada database yang ditampilkan); dimensi, kelompok, dan kaitannya dengan tahapan berada di `src/lib/kskk/monev-catalog.ts`.

### Tahapan kerja KSKK 2027

`docs/prd/monev-kskk/tahapan-kskk-2027.json` berisi 738 tahapan kerja di bawah 173 langkah, diambil dari Excel sumber PDF KSKK 2027 Evaluasi dan Perencanaan (**TEMPLATE KSKK RINCI LENGKAP (Mode Evaluasi-Perencanaan).xlsm**, draf untuk koreksi Tim). Setiap langkah dicocokkan dengan ID di `monev-steps.json` dan punya tepat satu tahap hasil akhir (Dasar: Instrumen). Setiap tahapan memuat hasil tahap, penanggung jawab, dasar, tanggal usulan, penanda "bila", dan aturan tanggal batasnya. Aturan itu dihitung dari tahun pengisian, tanggal pelantikan, tanggal paket PBJ, atau tanggal LHP diterima. Berkas yang sama memuat 39 Temuan, Arti Istilah, aturan status dan Nilai Kecepatan menurut rumus Excel, serta tanggal batas dan status hasil perhitungan terakhir Excel sebagai pembanding.

Berkas ini dibuat ulang dari Excel dengan `npm run tahapan:import -- "<berkas .xlsm>"`. Skrip hanya membaca XML di dalam berkas, tanpa menjalankan makronya, dan berhenti bila rumus atau jumlah di Excel berubah dari yang sudah diperiksa.

Tahapan yang sama disimpan di tabel `instrument_stages` (migrasi `202612220001_tahapan_instrumen.sql`). Tabel ini dibaca semua akun aktif dan hanya diubah Administrator, misalnya tanggal batas sesudah Tim menjawab Temuan. Nomor, urutan, dan tahap hasil akhir tidak dapat diubah, dan aturan tanggal yang tidak dikenal ditolak. Bila Excel dikoreksi Tim, jalankan ulang skrip lalu tambahkan migrasi baru yang mengubah barisnya; pengujian membandingkan tabel dengan JSON-nya.

`src/lib/kskk/tahapan.ts` menghitung tanggal batas, status tahap (Selesai, Selesai terlambat, Lewat batas, Belum diisi, Belum), status langkah (Selesai, Berjalan, Lewat batas, Belum mulai, Belum diisi), "x dari y tahap", tahap yang sedang dikerjakan, dan Nilai Kecepatan. Aturannya sama dengan rumus Excel, kecuali bahwa yang dinilai hanya hasil akhir, sesuai petunjuk Excel dan PDF. Status dan nilai langkah dihitung dari tahap pertama sampai tahap hasil akhir. Tahap sesudahnya, misalnya 23.5 input SIPD setelah Perbup RKPD Perubahan, tetap dihitung dalam jumlah tahap tetapi tidak menentukan Selesai maupun nilainya. Ini berlaku pada tujuh langkah. Pengujian memastikan tanggal batas dan status ke-738 tahap serta 173 langkah sama dengan perhitungan terakhir Excel, termasuk 161 Belum mulai dan 12 Belum diisi pada PDF hlm. 6.

Di setiap halaman kelompok Instrumen Monev (`/monev/<dimensi>/<kelompok>`), baris langkah hanya menampilkan nama langkah, tanggal batas waktu, dan tombol dokumennya. Bila diklik, barisnya berwarna dan ketujuh kolom instrumen (nomor, langkah, variabel, bukti, batas waktu, target ketepatan, status) muncul di bawahnya beserta tombol **Lihat N tahapan**. Tombol itu membuka daftar tahapan di tempat yang sama, tanpa jendela baru: nomor, nama tahap, hasil tahap, penanggung jawab, dasar, dan batas waktu. Tahap hasil akhir ditandai "Hasil akhir · dinilai", dan tahap sesudahnya "Sesudah hasil akhir · tidak dinilai". Batas waktu berupa tanggal bila dapat dihitung, yaitu tanggal tetap di Tahun Kerja (Pengaturan) atau tanggal yang dihitung dari Tanggal Pelantikan Kepala Daerah. Tanggal usulan diberi tanda "usulan". Tahap yang bergantung pada tanggal paket PBJ atau LHP diterima menampilkan teks batas waktunya, misalnya "7 hari sebelum tanda tangan kontrak". Begitu pula tahap berbasis pelantikan selama tanggalnya belum diisi. Pada layar sempit, ketujuh kolom disusun ke bawah sehingga tidak perlu digeser ke samping. Daftar ini hanya dibaca dan belum menampilkan status per tahap.

Isian setiap tahap disimpan di tabel `instrument_stage_entries` (migrasi `202612220002_isian_tahapan.sql`): tanggal selesai, bukti (nama atau nomor dokumen), dan kendala, sama dengan kolom J, K, dan L Excel. Isian dicatat per tahun kerja, per PD untuk langkah tingkat PD, dan per paket atau desa untuk langkah yang dicatat per objek. Status tahap, status langkah, dan Nilai Kecepatan tidak disimpan; semuanya dihitung dari tanggal selesai oleh `stepProgress`, dengan `entriesFor` sebagai pengambil isian satu pelaksanaan langkah.

Pengisinya adalah penanggung jawab langkah, dan untuk langkah tingkat PD juga Kepala dan Operator PD itu. Penanggung jawab diambil dari master instrumen (`instrument_steps.author`) atau dari penyusun tahapan pedoman tempat langkah itu dicatat, sama dengan dasar menu per role. Untuk tujuh langkah modul, penanggung jawabnya PD (rencana aksi LHP dan Laporan KSKK PD) atau Administrator (evaluasi periodik dan usulan penghargaan serta sanksi). Administrator dapat mengisi dan mengoreksi semuanya. `canFillStage` dan `canReviewStage` di `src/lib/kskk/tahapan.ts` mencerminkan aturan database, dan pengujian membandingkan keduanya untuk 173 langkah dan setiap role.

Pemeriksa dimensi hanya memeriksa tahap hasil akhir. Isian hasil akhir wajib berisi bukti dan baru dapat dilaporkan setelah semua tahap sebelumnya bertanggal. Alurnya Dilaporkan → Terverifikasi, atau Dikembalikan dengan catatan wajib yang diberitahukan kepada PD-nya. Pemeriksa tidak dapat mengubah isinya. Isian tahap lain tidak berstatus dan tidak diperiksa. Setelah hasil akhir terverifikasi, isian hasil akhir dan tahap sebelumnya terkunci kecuali bagi Administrator. Tahap sesudah hasil akhir tetap dapat diisi karena hanya dipantau. Tahap bertanda "bila" yang tidak terjadi tetap diberi tanggal dengan kendala "Tidak ada".

Tahapan dokumen pedoman (`stages`, `stage_documents`) dan catatan instrumen (`instrument_records`) belum disatukan dengan isian tahapan dan tetap berjalan seperti sebelumnya. Halaman pengisian tahapan belum dibuat.

## Alur kerja KSKK

Halaman `/alur-kerja` diawali enam kartu tahap: **Perencanaan & Data → Penganggaran → Pelaksanaan & PBJ → Monev & Early Warning → Evaluasi & Keputusan → Pelaporan & Pertanggungjawaban**. Setiap kartu menampilkan ikon, status, waktu (rentang tenggat dokumennya pada tahun kerja, atau keterangan berkala untuk tahap yang berjalan terus), dan ringkasan capaian. Klik kartu untuk membuka alur langkahnya: ikon berpanah dengan lencana status, waktu, dan penanda "Tugas Anda"; klik langkah untuk melihat penanggung jawab, waktu pelaksanaan, dokumen yang sudah tersedia, dan halaman PDF acuannya. Langkah tanpa dokumen tahapan tampil tanpa lencana karena statusnya dicatat di menu terkait. Pilihan tahap dan langkah tersimpan di `?phase=...&step=...`. Cabang revisi kembali ke penyusunan, tindakan korektif kembali ke pelaksanaan, dan hasil pelaporan menjadi masukan perencanaan berikutnya. Monev berlangsung sepanjang pelaksanaan; empat jalur LKPD, LAKIP, LPPD, dan LKPJ memiliki jadwal masing-masing, bukan prasyarat berurutan satu sama lain.

Peta memakai **tahun kerja aktif** seperti kalender: perencanaan/penganggaran untuk TA berikutnya, pelaksanaan TA berjalan (termasuk persiapan SK/RUP untuk TA berikutnya), serta pertanggungjawaban TA sebelumnya. Dokumen dibuka langsung melalui jendela dokumen/per-PD yang sudah ada, dengan pemeriksaan peran dan gerbang yang sama. Ringkasan monev dan evaluasi berasal dari kegiatan, peringatan, laporan, dan keputusan yang tercatat pada tahun/PD terkait; tidak menganggap data kosong sebagai selesai. Akun Tim Penyusun Renja hanya mendapat alur perencanaan. Peta ini tidak menambah syarat pembukaan antar-modul atau otomatis menetapkan keputusan.

Acuan ringkasan adalah **Pedoman Teknis KSKK.pdf** yang diberikan, disertakan di `public/sites/kskk/pedoman-teknis-kskk.pdf`; tautan menggunakan nomor halaman PDF (nomor cetak berbeda tiga halaman). Definisi alur ada di `src/lib/kskk/journey.ts`. Tenggat SK pelaksana/pengelola mengikuti tabel pedoman halaman PDF 51: **25 Desember N-1**, bukan 25 Januari pada gambar alur. Jadwal berbasis minggu/periodik tetap dijelaskan sesuai pedoman. Pedoman menyebut empat aspek penilaian tanpa menentukan bobot wajib 25%; skor aplikasi tetap mengikuti Pengaturan dan bukti dukung merupakan indikator bantu kepatuhan, bukan penilaian seluruh persyaratan prosedural. Langkah ringkasan yang belum punya pencatatan tersendiri dijelaskan sebagai panduan dan diarahkan ke modul terkait; status dokumen hanya merujuk tahapan yang memang tersedia.

Ikon bulan/matahari di samping ikon notifikasi mengganti **mode malam** dan mode terang. Pilihannya tersimpan di browser (`localStorage`, kunci `kskk-theme`), bawaannya terang, dan hasil cetak selalu terang. Warna baru di CSS ditulis `light-dark(terang, malam)` supaya mengikuti kedua mode.

Menu **Draf Persetujuan Dokumen** (`/persetujuan`) dipakai untuk meminta persetujuan Kepala PD, Bapperida, Badan Keuangan / TAPD, Inspektorat, Sekda, atau Bupati atas dokumen di luar tahapan, misalnya rancangan SK. Pengusul mengisi judul, memilih satu pejabat atau lebih, dan mengunggah berkas. Persetujuan berjalan berurutan menurut jenjang, dan draf baru berstatus **Disetujui** setelah pejabat terakhir menyetujui. Pejabat yang mengembalikan draf wajib menulis alasan; pengusul memperbaikinya lalu mengajukan lagi dari awal alur. Draf yang belum dikirim hanya terlihat oleh pengusul. Halaman ini juga menampilkan dokumen tahapan yang ditetapkan Bupati atau Sekda, dan draf yang menunggu keputusan ikut tampil di Kotak Masuk. Persetujuan ini dicatat sebagai riwayat akun, bukan tanda tangan elektronik.

Menu **Alur Kerja KSKK** berisi tahap dan timeline pengerjaan, ditutup satu tautan ke **Kotak Masuk** (`/kotak-masuk`), yang memuat daftar tugas per peran. Bupati dan pemeriksa juga dapat membuka persetujuan langsung dari Dasbor. Tautan dokumen di Kotak Masuk memakai `/kotak-masuk?doc=`. Tautan lama `/alur-kerja?doc=`, termasuk dari notifikasi, diteruskan ke sana. Tiga kartu **Timeline Perencanaan** (Renja PD), **Timeline Penganggaran** dan **Timeline Pelaksanaan** merangkum langkah yang selesai dan terlambat. Pelaksanaan mengurutkan dokumen berdasarkan tenggat tahun kerja, mulai dari dokumen pemilihan TA berjalan sampai persiapan SK pengelola dan RUP TA berikutnya. Setiap langkah mencantumkan TA dokumennya. Klik kartu untuk melihat ikon, lencana status (selesai, sedang berjalan, siap dikerjakan, terlambat, menunggu langkah sebelumnya), jendela waktu dari tenggat prasyarat hingga tenggat langkah, dan penanda "Tugas Anda". Langkah aktif bertanda "Selengkapnya". Saat toggle **Informasi** mati (bawaan), setiap langkah membuka tempat unggah dokumennya di Dokumen Perencanaan (Renja) atau Kalender KSKK (penganggaran dan pelaksanaan); saat menyala, langkah menampilkan penjelasannya (uraian, output, penanggung jawab, waktu, prasyarat) tanpa berpindah halaman. Kartu yang terbuka dan posisi toggle tersimpan di URL (`?timeline=perencanaan&info=1`). Role lintas OPD melihat rekap seluruh PD, sedangkan Kepala/Operator OPD dan akun Tim Penyusun Renja melihat PD-nya sendiri. Akun Tim Penyusun Renja tambahan hanya melihat timeline perencanaan. Menu **Kalender KSKK** (`/kalender`) terpisah dan memuat timeline tahapan pedoman (perencanaan, penganggaran, pelaksanaan, pelaporan); tautan lama `/alur-kerja?tab=kalender` diteruskan ke sana. Tenggat dihitung dari siklus tahun anggaran: N-1 untuk perencanaan dan penganggaran, N untuk pelaksanaan, N+1 untuk pelaporan.

Menu **Perencanaan dan Data** pada setiap role memuat halaman **Dokumen Perencanaan** (`/perencanaan?section=dokumen-perencanaan`). Halaman ini menampilkan tabel "Rencana Kerja Perangkat Daerah" pedoman (No., Tahapan Pelaksanaan, Uraian Kegiatan, Waktu Pelaksanaan, Output/Hasil, Penanggung Jawab, Keterangan) beserta status dan tombol unggah PDF bagi penanggung jawab tiap langkah: Bupati mengunggah SE, Sekda SOP, Kepala PD SK Tim Penyusun, operator PD sebagai Tim Penyusun Renja Rancangan Awal, dan Kepala PD Rancangan Akhir. Bapperida hanya memverifikasi Rancangan Akhir dengan tombol "Verifikasi & ajukan ke Bupati" (status Diverifikasi); sistem lalu membuat dokumen Penetapan Renja PD berstatus Diajukan yang membawa berkas Rancangan Akhir dan memberi notifikasi kepada Bupati. Penetapan hanya oleh Bupati: Bupati membuka berkas itu (tombol "Buka") lalu menetapkannya dengan nomor Keputusan Bupati, dan Rancangan Akhir ikut ditetapkan dengan nomor yang sama. Bila Bupati mengembalikannya, Rancangan Akhir kembali ke Kepala PD dengan catatan Bupati; setelah diperbaiki dan diverifikasi ulang Bapperida, Penetapan Renja PD diajukan kembali otomatis. Langkah Rancangan Akhir dihitung tepat waktu menurut tanggal verifikasi Bapperida. Judul dokumen bawaan mengikuti kolom Output/Hasil pedoman. Akun PD melihat kartu "Yang perlu Anda kerjakan" di atas halaman dengan satu tombol menuju langkah yang menunggunya. Jendela dokumen menampilkan batas waktu, perjalanan dokumen (Unggah berkas → Ajukan → Diverifikasi → Ditetapkan beserta pelakunya), panduan tindakan berikutnya, dan satu tombol utama; judul, catatan, dan riwayat dapat dibuka bila diperlukan. Berkas dipilih dengan klik atau diseret; berkas yang tidak sesuai dijelaskan di tempat beserta cara memperbaikinya. Berkas hanya dapat ditambah atau dihapus oleh pihak yang sedang memegang dokumen, dan penghapusannya dikonfirmasi. Setiap aksi dokumen (Ajukan ke pemeriksa, Verifikasi, Tetapkan, Kembalikan untuk revisi, Hapus draf) dikonfirmasi lewat popup di atas jendela dokumen yang merangkum judul, perubahan status, jumlah berkas, dan penerima berikutnya, beserta isian catatan atau nomor penetapan bila diperlukan; pengajuan dan penetapan tanpa berkas dicegah sejak popup. Baris yang menjadi tanggung jawab akun ditandai "Tugas Anda". Kotak masuk dan dashboard Renja membuka langkah Renja di halaman ini; tahapan lain dibuka dari Kalender KSKK.

Halaman dokumen berikut memakai jendela dokumen dan gerbang yang sama. APBD Perubahan berada di menu **Penganggaran**, yang lain di **Perencanaan dan Data**:

- **Dokumen RPJMD & Renstra** (`section=rpjmd-renstra`): 7 langkah RPJMD dan 9 langkah Renstra PD, disusun sekali per masa jabatan kepala daerah. Siklusnya "Periode KDH <tahun pelantikan>", bukan tahun anggaran. Administrator lebih dulu mengisi **Tanggal Pelantikan Kepala Daerah** di Pengaturan; tanpa tanggal itu dokumen belum dapat diunggah. Tenggat dihitung dari tanggal pelantikan atau dari tanggal penetapan dokumen acuannya (misalnya Perbup Renstra 1 bulan setelah Perda RPJMD ditetapkan). SE Bupati tentang penyusunan Rancangan Renstra menjadi langkah tersendiri karena tenggat Rancangan Renstra dihitung dari tanggal terbitnya. Pada verifikasi Bapperida dan reviu Inspektorat, Kepala PD (atau Bapperida untuk RPJMD) mengajukan dokumen dan pemeriksa menetapkan atau mengembalikannya dengan catatan. Tahapan ini hanya tampil di kalender pada tahun tenggatnya dan tidak mengunci RKPD, Renja, atau APBD.
- **Dokumen APBD Perubahan** (`section=apbd-perubahan`): 3 langkah SSH Perubahan dan 6 langkah KUPA, PPAS Perubahan, RKA Perubahan, sampai Perda Perubahan APBD, untuk tahun anggaran berjalan. KUPA menunggu usulan seluruh PD dan Perda menunggu RKA Perubahan seluruh PD; bila ada PD tanpa perubahan, Administrator membuka tahapan dengan alasan. Dua tanggal pedoman saling bertentangan (kesepakatan KUPA-PPAS dan reviu RKA Perubahan); yang dipakai adalah yang menjaga urutan langkah, dan keduanya dicantumkan pada keterangan.
- **Dokumen Data Sektoral** (`section=data-sektoral`): 7 langkah dari rencana dan metadata sampai penyerahan dataset ke Bapperida dan Kominfo, untuk tahun anggaran berjalan.
- **Musdes & APBDes** (`section=desa`): matriks desa × 7 langkah (Musdes, RKPDes, rancangan APBDes, pembahasan BPD, evaluasi Camat, Perdes, Perkades). Pemerintah desa tidak memiliki akun. Administrator mengisi daftar desa (dapat ditempel dari Excel, satu desa per baris "Nama desa, Kecamatan") beserta PD pembinanya. Kepala/Operator PD pembina mencatat tanggal, nomor dokumen, dan bukti tiap langkah secara berurutan; Kepala PD memverifikasi atau mengembalikannya dengan catatan. Keterlambatan dihitung dari tanggal pelaksanaan, bukan tanggal pencatatan. Kalender, kotak masuk, dan daftar tenggat meringkasnya per langkah ("12/30 desa dilaporkan"). Data dapat diekspor ke CSV.

Dokumen pada halaman ini dapat berupa PDF, JPG, PNG, DOCX, atau XLSX. Timeline Penganggaran di Alur Kerja tetap berisi SSH, KUA-PPAS, RKA, APBD, dan DPA tahun berikutnya. Langkah RKPD Perubahan, Renja Perubahan, dan Pertanggungjawaban APBDes dicatat di submenu instrumennya masing-masing, bukan sebagai dokumen tahapan, sehingga tidak tampil di Kalender KSKK.

Kalender, kotak masuk, daftar tenggat, dan dashboard memakai **tahun kerja**, yaitu tahun saat pekerjaan dilakukan, dan hanya menampilkan tahun anggaran aktif di Pengaturan. Dashboard tahapan Renja PD, RKPD, dan penganggaran menampilkan TA berikutnya yang disusun pada tahun kerja tersebut; Evaluasi menampilkan periode tahun anggaran aktif. Pada tahun kerja 2027 seluruh tenggat jatuh di 2027: perencanaan dan penganggaran untuk TA 2028 (SE Bupati 1 Feb 2027 sampai Penetapan Renja PD 30 Jul 2027), pelaksanaan TA 2027, dan pelaporan TA 2026. Setiap baris kalender mencantumkan siklus TA-nya, dan judul dokumen memakai TA siklus tersebut.

- **Gerbang tahapan.** Tahapan terbuka setelah seluruh dokumen prasyarat berstatus Ditetapkan. Prasyarat tahapan kabupaten yang bersifat per OPD (misalnya LK OPD untuk LKPD) harus ditetapkan oleh semua OPD. Administrator dapat membuka paksa tahapan dengan alasan; catatan pembukaan tidak dapat diubah atau dihapus.
- **Alur dokumen.** Draf → Diajukan → Diverifikasi → Ditetapkan. Verifikator atau penetap dapat mengembalikan dokumen ke Revisi dengan catatan wajib. Pengajuan dan penetapan membutuhkan berkas; penetapan membutuhkan nomor dokumen/keputusan. Dokumen yang ditetapkan tidak dapat diubah. Riwayat perpindahan status diisi oleh database.
- **Renja PD.** Enam langkah berurutan sesuai pedoman, tiap langkah baru terbuka setelah langkah sebelumnya Ditetapkan:

  | No | Tahapan | Penanggung jawab | Tenggat |
  |---|---|---|---|
  | 1 | SE Bupati Penyusunan Renja PD | Bupati | 1 Feb N-1 |
  | 2 | Penetapan SOP Penyusunan Renja PD | Sekretaris Daerah (jika belum ada penetapan sebelumnya; bila SOP lama masih berlaku, Sekda menetapkan dengan merujuk nomornya) | 10 Feb N-1 |
  | 3 | Pembentukan Tim Penyusun Renja PD | Kepala PD mengunggah dan menetapkan SK Tim Penyusun Renja PD | 15 Feb N-1 |
  | 4 | Penyusunan Rancangan Awal Renja PD | Tim Penyusun Renja PD (Operator OPD, dapat dibantu akun anggota tambahan) menyusun dan mengajukan, Kepala PD menetapkan | 1 Mar N-1 |
  | 5 | Forum Konsultasi Publik & Musrenbang | Kepala PD mengunggah dan mengajukan Rancangan Akhir setelah forum; Bapperida memverifikasi lalu mengajukannya kepada Bupati (tanpa menetapkan) | bersamaan Musrenbang RKPD, maks. 15 Mei N-1 |
  | 6 | Penetapan Renja PD | Bupati membuka Rancangan Akhir yang diajukan Bapperida dan menetapkannya melalui Keputusan Bupati (Rancangan Akhir ikut ditetapkan), atau mengembalikannya kepada Kepala PD | 30 Jul N-1 |

  Sekda tidak dapat menetapkan SOP sebelum SE Bupati ditetapkan; database menolaknya.
- **Ringkasan kinerja.** Grafik **Capaian** membandingkan target dan realisasi anggaran serta fisik untuk kegiatan pada tahun anggaran aktif. Anggaran dihitung sesuai proporsi pagu dan progres fisik memakai rata-rata per kegiatan. **Bobot** menampilkan komposisi empat indikator dari Pengaturan. Jika belum ada kegiatan, dasbor langsung menampilkan grafik bobot. Kartu **Tahapan Perencanaan** dan **Tahapan Pelaksanaan** memakai progres dokumen yang sama dengan Alur Kerja. Klik kartu untuk membuka timeline. Pada tahun kerja 2027, tombol P1–P6 dan L1–L6 membuka tahap APBD yang dipilih.
- **Dashboard per peran.** Setiap dashboard dibuka dengan salam singkat, lalu daftar tindakan yang menunggu akun, ringkasan kinerja, dan paling banyak dua baris kartu sesuai tanggung jawab: Bupati melihat keputusan yang menunggu, pembaruan PD, dan peringkat OPD; Sekda melihat progres Renja, Laporan KSKK PD, dan peringkat; Bapperida melihat Renja dan RKPD; Badan Keuangan / TAPD melihat tahapan penganggaran dan realisasi; APIP melihat temuan LHP dan peringatan kritis; Kepala OPD melihat Laporan KSKK PD dan Renja PD-nya; Operator OPD melihat Renja PD dan peringatan kritis; Administrator melihat peringatan kritis, Laporan KSKK PD, dan peringkat. Pemeriksa melihat grafik kiriman dan bukti dimensinya. Akun Tim Penyusun Renja melihat daftar tindakannya dan progres Renja.
- **ROK.** Kepala/Operator OPD hanya dapat menambah ROK setelah Renja PD tahun tersebut ditetapkan. Migrasi membuka ROK (dan dokumen pemilihan, yang menunggu RUP) untuk tahun anggaran aktif saat migrasi dijalankan, karena Renja dan RUP tahun berjalan sudah ditetapkan di luar sistem. Pada database live terbuka untuk TA 2026 dan TA 2027. Mulai TA 2028, ROK mengikuti gerbang Renja PD yang disusun di sistem selama tahun kerja 2027, kecuali Administrator membukanya.
- **Early Warning.** Status kegiatan dihitung database dari deviasi fisik dan keuangan (ambang 5/10/20%), sisa hari menuju deadline (Warning ≤ 7 hari, Critical ≤ 2 hari, Overdue bila lewat), dan kelengkapan evidence. Pemeriksaan berjalan saat kegiatan atau evidence berubah, dan sekali sehari melalui RPC `kskk_run_ews` yang dipanggil aplikasi saat pengguna pertama masuk pada hari itu (WITA). Agar tetap berjalan tanpa pengguna, jalankan `supabase/setup/03_ews_terjadwal.sql`; job pg_cron memanggil `private.kskk_ews_daily()`, yang tidak dapat dipanggil langsung oleh pengguna aplikasi. Level warning hanya naik; OPD mengisi penyebab dan tindakan korektif, Administrator menutup warning setelah memverifikasinya.
- **Laporan KSKK PD.** Kepala OPD mengirim laporan bulanan paling lambat tanggal 10 bulan berikutnya (dapat diatur). Keempat indikator (Realisasi Anggaran, Realisasi Fisik, Capaian Syarat Kecepatan, Capaian Syarat Ketepatan) dan nilai berbobot diambil dari data sistem saat dikirim dan tidak dapat diubah. Pemeriksa Pelaporan mengevaluasi atau mengembalikan laporan dengan rekomendasi.
- **Penghargaan dan sanksi.** Administrator mengusulkan; Bupati menetapkan dengan nomor dan berkas Keputusan Bupati, atau menolak dengan catatan.

Pada basis data yang memakai data contoh, pemeriksaan EWS pertama akan membuat warning untuk kegiatan berprogres yang belum memiliki evidence.

## Data, API, dan penyimpanan

| Tabel | Fungsi |
| --- | --- |
| `opd`, `profiles` | Master OPD dan hak akses pengguna yang terhubung ke `auth.users` |
| `activities`, `milestones` | ROK, anggaran, progres fisik/keuangan, milestone, kendala, dan riwayat |
| `warnings`, `procurement`, `lhp` | Early warning, tahapan pengadaan, temuan dan tindak lanjut |
| `section_definitions`, `section_rows` | Katalog 77 submenu dan baris data masing-masing submenu |
| `settings` | Identitas daerah, tahun anggaran, tanggal pelantikan KDH, bobot scorecard, parameter EWS, batas kirim laporan |
| `stages`, `stage_documents`, `stage_unlocks` | Kalender tahapan pedoman, dokumen tahapan per tahun (atau periode KDH)/OPD beserta riwayatnya, dan pembukaan paksa |
| `villages`, `village_progress` | Daftar desa dengan PD pembinanya, dan laporan Musdes, RKPDes, serta APBDes per desa, langkah, dan tahun |
| `instrument_steps`, `instrument_records` | Master 90 langkah instrumen yang tidak memiliki tahapan sendiri, dan catatan realisasinya per PD, tahun, periode, dan objek |
| `instrument_scores` | Skor kecepatan dan ketepatan 173 langkah per unit dan tahun kerja |
| `instrument_stages` | 738 tahapan kerja 173 langkah dari Excel KSKK 2027: urutan, penanggung jawab, dasar, tahap hasil akhir, dan aturan tanggal batas |
| `instrument_stage_entries` | Isian tahapan: tanggal selesai, bukti, dan kendala per tahun kerja, PD, dan objek; status pemeriksaan hanya pada tahap hasil akhir |
| `approval_drafts` | Draf persetujuan dokumen: pejabat penyetuju berurutan, langkah saat ini, status, dan riwayat |
| `kskk_reports`, `kskk_decisions` | Laporan KSKK PD bulanan dan usulan/penetapan penghargaan atau sanksi |
| `ews_runs` | Penanda pemeriksaan EWS harian |
| `notifications`, `notification_reads` | Notifikasi dan status dibaca per akun |
| `evidence` | Metadata berkas yang merujuk pada kegiatan, LHP, dokumen tahapan, laporan, keputusan, laporan desa, catatan instrumen, atau draf persetujuan |
| `audit_logs` | Catatan perubahan dengan identitas pelaku, waktu, dan nilai sebelum/sesudah |

Supabase menyediakan REST API `/rest/v1/<tabel>`. Aplikasi menggunakan SDK pada `src/lib/supabase/repository.ts` dan RPC `kskk_apply_changes` untuk menyimpan perubahan secara atomik. RPC berjalan sebagai pengguna pemanggil sehingga RLS tetap berlaku. Kolom `version` mendeteksi konflik penyimpanan; bila konflik terjadi, muat ulang data sebelum mencoba lagi. Penulisan, validasi rentang persentase/tanggal/anggaran, dan audit berada di database.

Bucket privat `kskk-evidence` menerima PDF, JPG, PNG, DOCX, XLSX berukuran maksimal 10 MB. File hanya dapat diunggah/dihapus oleh pengguna yang dapat mengubah induknya. Unduhan memakai URL bertanda tangan yang berlaku 60 detik. Upload gagal membersihkan metadata; bila pembersihan ikut gagal, aplikasi meminta pengguna memuat ulang dan menghapus metadata tersebut.

Dashboard dan scorecard dihitung dari kegiatan tahun anggaran aktif yang dapat dibaca pengguna. Anggaran menggunakan rata-rata tertimbang pagu; fisik menggunakan rata-rata per kegiatan; Capaian Syarat Kecepatan menghitung kegiatan selesai atau belum melewati deadline; Capaian Syarat Ketepatan menghitung kegiatan yang memiliki berkas. Rumus ini dipakai sampai definisi resmi ditetapkan Administrator dan bukan merupakan verifikasi isi dokumen. Grafik menampilkan realisasi terkini per OPD; tren memakai nilai Laporan KSKK PD yang telah dikirim.

Submenu menyimpan data umum secara terpisah dari tabel kegiatan/PBJ/LHP. Baris pada submenu seperti manajemen pengguna tidak mengubah akun Auth atau hak akses `profiles`. Laporan CSV mengikuti data dan filter; ekspor PDF tetap menggunakan dialog cetak browser. Data diperbarui otomatis tanpa memuat ulang halaman:

- **Supabase Realtime:** perubahan dari akun lain memicu pemuatan ulang data sekitar satu detik kemudian. Realtime menerapkan RLS, dan isi pesannya tidak dipakai; data tetap dibaca ulang lewat REST dengan RLS biasa.
- **Cadangan berkala:** saat Realtime terputus, data dimuat setiap 30 detik; saat tersambung, setiap 2 menit sebagai pengaman.
- **Tab aktif kembali:** data dimuat saat tab atau jendela kembali aktif, atau saat koneksi internet pulih.

Pemuatan otomatis berjalan di latar belakang tanpa layar memuat, menunggu penyimpanan yang sedang berjalan, dan hanya menggambar ulang halaman bila datanya berubah. Tombol **Muat ulang data** tetap tersedia di menu profil (avatar kanan atas), bersama **Mode presentasi**. Pembaruan otomatis memerlukan migrasi `202612110012`; tanpanya aplikasi memakai cadangan berkala.

## Pengembangan lokal

Supabase CLI lokal membutuhkan Docker:

```bash
npx supabase start
```

Salin URL dan publishable/anon key lokal ke `.env.local`. `supabase/config.toml` mengaktifkan migrasi dan seed untuk lingkungan lokal. Untuk membangun ulang database **lokal** beserta data contoh, gunakan `npx supabase db reset` (menghapus isi database lokal).

Master SOTK berisi 22 PD. Seed demo menambahkan contoh nama kepala dan anggaran untuk 8 PD, 156 kegiatan, 468 milestone, serta 308 baris untuk 77 submenu. Tidak ada akun/password contoh. Generator seed dapat dijalankan kembali bila fixture JSON berubah:

```bash
npm run db:seed:generate
```

## Pemeriksaan

```bash
npm test
npm run check
npm start
```

`npm run check` menjalankan lint, TypeScript, pengujian, dan build produksi. Pengujian menjalankan migrasi asli di PostgreSQL embedded (PGlite), dengan fixture untuk skema milik Supabase (`auth` dan `storage`). Cakupannya mencakup isolasi OPD, penolakan eskalasi role, constraint, transaksi atomik, konflik versi, akses evidence, notifikasi per akun, audit, gerbang tahapan, alur dokumen dan hak tiap peran, siklus RPJMD/Renstra per masa jabatan, APBD Perubahan, laporan desa per PD pembina, Laporan KSKK PD, keputusan Bupati, penutupan warning, dan mesin EWS. Perhitungan indikator di SQL dibandingkan langsung dengan perhitungan di aplikasi. Isi submenu Instrumen Monev dibandingkan dengan `docs/prd/monev-kskk/katalog-indikator.json`, dan tenggatnya dengan tenggat tahapan yang mencatatnya. Tahapan kerja KSKK 2027 dibandingkan dengan katalog 173 langkah dan angka di PDF. Isian tahapan diuji untuk hak isi setiap role, pemeriksaan hasil akhir, kunci setelah terverifikasi, dan isian per paket.

Pengujian antarmuka dengan Chromium tersedia terpisah:

```bash
npx playwright install chromium
npm run test:ui
```

Pengujian browser memeriksa login gagal/berhasil, penyimpanan ROK dan pemuatan ulang, respons penolakan database, update progres, upload evidence, penyimpanan submenu, kalender tahapan, penerusan tautan kalender lama, pembuatan draf SE Bupati dari Dokumen Perencanaan, status langkah SE pada timeline Alur Kerja, kartu timeline dan toggle Informasi, unggahan Rancangan Awal oleh Tim Penyusun Renja, pengajuan Rancangan Akhir oleh Bapperida kepada Bupati, serta pembukaan berkas dan penetapan Renja PD oleh Bupati, pengisian tanggal pelantikan dan unggahan dokumen RPJMD, Data Sektoral, penempelan daftar desa, pencatatan dan verifikasi laporan desa, menu per role, submenu Instrumen Monev beserta unggahan dari sana, daftar tahapan per langkah beserta tanggal batasnya, Kotak Masuk, dan pembaruan otomatis tanpa memuat ulang halaman. Respons HTTP Supabase disimulasikan khusus untuk pengujian; tidak ada proyek hosted yang diubah.

Pengujian lokal tersebut tidak menjalankan layanan HTTP Supabase Auth/Storage. Login, upload, dan unduhan end-to-end ke proyek hosted perlu diperiksa setelah URL/key proyek diisi dan migrasi diterapkan.

## Struktur

```text
src/app/                       Rute, layout, stylesheet
src/components/sites/kskk/      UI dan store terintegrasi Supabase
src/lib/supabase/               Client, model data, repository database/storage
src/lib/kskk/                   Aturan alur kerja di sisi aplikasi (gerbang, kotak masuk, tenggat) dan katalog Instrumen Monev
supabase/migrations/           Skema PostgreSQL, RLS, RPC, katalog submenu
supabase/seed.sql              Data demonstrasi opsional
supabase/setup/                Skrip SQL Editor setelah migrasi: pemeriksaan, role akun, jadwal EWS
scripts/generate-seed.mjs       Generator seed dan katalog dari fixture
tests/                         Pengujian SQL dan repository
e2e/                           Pengujian alur browser
public/sites/kskk/              Aset visual
```

Referensi implementasi: [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control).
