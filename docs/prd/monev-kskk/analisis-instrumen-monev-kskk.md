# Analisis Instrumen Monev KSKK untuk Acuan PRD dan Database

**Versi:** 0.2 · **Tanggal:** 10 Desember 2026 · **Status:** rancangan untuk pembahasan dan penetapan aturan bisnis.

**Pembaruan berdasarkan pedoman:** baca [Analisis Pedoman Teknis dan Kesiapan Proyek](analisis-pedoman-dan-kesiapan-proyek.md) sebagai pasangan dokumen ini. Pedoman memuat 37 proses/211 tahapan, sedangkan Excel memuat 173 indikator. Register P01–P15 pada analisis lanjutan melengkapi Q01–Q12 di bawah. Cakupan SPIP, konflik tenggat dan rumus agregasi masih memerlukan penetapan. Kamus data Bagian 10 menjelaskan perluasan model proses dan sumber.

**Kesimpulan utama:** tambahkan modul penilaian Monev berbasis instrumen ke backend Supabase yang sudah tersedia. Pertahankan kegiatan, anggaran, pengadaan dan LHP sebagai data operasional. Nilai KSKK instrumen harus bersumber dari realisasi dan verifikasi **173 indikator dalam 9 dimensi**, bukan langsung dari persentase progres kegiatan atau jumlah file yang diunggah.

Dokumen ini menjadi acuan tim pengendali, pemilik produk dan pengembang untuk menetapkan model data, proses verifikasi, perhitungan, migrasi serta kriteria penerimaan. Ketentuan yang disebut **fakta instrumen** berasal dari Excel; bagian **usulan** merupakan keputusan desain yang belum menjadi kebijakan resmi. Analisis kondisi aplikasi berdasarkan kode dan migrasi dalam repository, bukan pemeriksaan isi database hosted. Tidak ada perubahan skema atau data operasional yang diterapkan.

## 1. Cakupan sumber

Sumber utama adalah `Instrumen Monev KSKK_OPD.xlsx`, dengan SHA-256 `05f301474e478e2f5cf3e4a5491896c4971b41d6d10de1a64a1a0b7c38296154`. Workbook berisi **11 sheet: Sampul, Rekap Nilai KSKK dan 9 sheet dimensi**. Nomor Peraturan Bupati masih berupa `Nomor ... Tahun 2026`; referensi ini belum dapat diperlakukan sebagai regulasi final.

| Dimensi | Nama pada instrumen | Jumlah indikator | Kelompok proses |
| --- | --- | --- | --- |
| 1 | Perencanaan dan Data | 38 | 6 |
| 2 | Penganggaran | 23 | 5 |
| 3 | Pengadaan Barang dan Jasa | 22 | 6 |
| 4 | Pelayanan Publik | 13 | 3 |
| 5 | Manajemen ASN | 8 | 2 |
| 6 | Pengelolaan BMD | 6 | 1 |
| 7 | Optimalisasi PAD | 12 | 4 |
| 8 | APIP dan Pencegahan | 28 | 3 |
| 9 | Pelaporan dan Pertanggungjawaban | 23 | 6 |
| Total | 9 dimensi | 173 | 36 |

Perhitungan memakai baris yang memiliki isi langkah dan substansi indikator, bukan nilai maksimum nomor urut. Baris 14 pada Dimensi 7 tetap dihitung meskipun nomor urutnya kosong. Nomor berulang pada Dimensi 2 dan 8 juga tidak menghapus indikator yang substansinya berbeda. Semua **519 sel realisasi dan tindak lanjut G–I pada 173 indikator masih kosong**: file ini merupakan katalog/formulir, belum menjadi hasil penilaian suatu OPD.

## 2. Temuan yang harus diselesaikan sebelum penilaian resmi

| ID | Temuan dan lokasi sumber | Dampak terhadap rancangan |
| --- | --- | --- |
| Q01 | `Sampul!B14` menyebut 10 sheet/8 dimensi, sedangkan workbook memiliki 11 sheet/9 dimensi. | Master awal mengikuti 9 sheet dimensi; pemilik instrumen perlu mengesahkan cakupan. |
| Q02 | `Rekap Nilai KSKK!C7:E15` berisi 27 formula dengan referensi langsung `#REF!`. Nilai tersimpan pada 36 sel rekap merupakan error, termasuk kategori turunannya. | Formula dan cache Excel tidak boleh diimpor sebagai nilai resmi. Bangun perhitungan baru dari input yang tervalidasi. |
| Q03 | Seluruh sheet dimensi hanya memiliki kolom A–I; tidak terdapat kolom atau formula skor kecepatan/ketepatan per indikator. | Rubrik penilaian harus dimodelkan secara eksplisit. Kolom G/H adalah realisasi, bukan skor. |
| Q04 | `Sampul!B18` menyebut rata-rata seluruh indikator; `Rekap Nilai KSKK!E16` merata-ratakan sembilan nilai dimensi. | Dua metode menghasilkan pembobotan berbeda. Pilihan metode wajib ditetapkan sebelum publikasi. |
| Q05 | `Dim.2 Penganggaran!A27:A28` sama-sama bernomor 19. Baris 27 berisi langkah “OPD menyusun RKA”, tetapi `E27` dan `F27` kosong. | Kedua baris tetap disimpan. Baris 27 diberi status membutuhkan klarifikasi tenggat dan target substansi. |
| Q06 | `Dim.7 Optimalisasi PAD!A14` berisi spasi; B14–F14 memuat “Identifikasi & Pemetaan Potensi PAD Baru”. | Simpan sebagai indikator ke-7 dalam urutan ekstraksi dimensi tersebut; jangan membuangnya karena nomor kosong. |
| Q07 | Dimensi 8 mengulang nomor pada kelompok berbeda; kelompok SPIP berada pada A12/B12, sedangkan kelompok tindak lanjut LHP kembali berlabel B di A31. | Gunakan ID internal dan kode stabil; simpan nomor/label sumber sebagai atribut jejak asal. |
| Q08 | `Sampul!B21` menjanjikan referensi pasal, tetapi referensi pasal per indikator tidak disertakan dalam kolom data. | Sediakan kolom dasar hukum yang boleh kosong dalam draft; jangan mengarang nomor pasal. |
| Q09 | Tenggat mencakup N-1, setelah TA, kejadian, hari kerja, periodik, terus-menerus dan beberapa tahapan dalam satu indikator. | Satu kolom tanggal deadline tanpa aturan dan konteks tidak cukup. |
| Q10 | `Dim.8 APIP&Pencegahan!E29` memuat rencana TL ≤14 hari kerja; E32 memuat rencana aksi LHP ≤10 hari kerja. | Perlakukan sebagai indikator/konteks berbeda. Konfirmasi hubungan keduanya sebelum menyatukan atau menurunkan satu aturan dari aturan lain. |
| Q11 | RPJMD, APBDes, keputusan Bupati, pajak, paket pengadaan dan tugas APIP mencakup subjek yang berbeda. | Jangan otomatis mewajibkan semua 173 indikator kepada setiap OPD. Perlu matriks penanggung jawab dan keberlakuan. |
| Q12 | Penilaian indikator gabungan, kewajiban berulang, tidak berlaku dan belum jatuh tempo belum dirumuskan dalam file. | Kebijakan agregasi dan penyebut nilai harus diberi versi, disetujui dan ikut tersimpan pada laporan. |

Warna sel tidak digunakan sebagai penentu input: sel G–I yang diperiksa tidak mempunyai fill kuning langsung, meskipun petunjuk menyebut warna kuning. Pemetaan memakai judul kolom dan lokasi sel.

## 3. Kesenjangan dengan aplikasi saat ini

Repository telah mempunyai Supabase Auth, PostgreSQL, RLS, Storage privat, audit log dan transaksi perubahan dengan pemeriksaan versi. Infrastruktur ini dapat dipakai kembali. Tabel dan perhitungan yang tersedia belum merepresentasikan instrumen secara utuh.

| Kebutuhan instrumen | Kondisi pada repository | Perubahan yang diusulkan |
| --- | --- | --- |
| Master versi, 9 dimensi, kelompok dan 173 indikator | `section_definitions` mengelompokkan 77 submenu UI. | Tambahkan katalog instrumen tersendiri. Submenu adalah navigasi, bukan unit penilaian. |
| Kecepatan berdasarkan tanggal realisasi terhadap tenggat | `activities` memiliki `start`, `deadline`, progres dan status; tidak memiliki tanggal selesai terverifikasi khusus penilaian. | Simpan kejadian acuan, aturan tenggat, tenggat hasil perhitungan, realisasi tanggal dan verifikasinya. |
| Ketepatan berdasarkan kelengkapan dan kesesuaian substansi | `evidence` menyimpan metadata file untuk kegiatan atau LHP. | Tambahkan kriteria pemeriksaan, hubungan bukti ke respons indikator, hasil review dan alasan penilaian. |
| Skor 100/50/0 untuk dua aspek | `organizationScores()` memakai empat komponen: anggaran, fisik, kepatuhan deadline dan keberadaan evidence. | Pisahkan nilai operasional dari nilai instrumen; gunakan kalkulasi server untuk hasil resmi. |
| Kategori pada ambang 85/70/55/40 | Kategori dashboard memakai 90/75/60 dan label berbeda. | Gunakan kategori instrumen untuk modul/rekap Monev. |
| Siklus TA, periode dan revisi laporan | `settings.year` memilih tahun aktif; `section_rows.period` berupa teks. | Tambahkan siklus, periode, cutoff, pengajuan versi dan snapshot hasil. |
| Pengawasan/penilaian per OPD dengan lintas penanggung jawab | `profiles` mempunyai enam role dan satu OPD per pengguna. | Pakai role yang ada, tambah penugasan verifier serta akses objek bersama yang terbatas. |
| Tindak lanjut indikator tanpa kegiatan | `warnings` wajib menunjuk `activityId`. | Tambahkan tindak lanjut Monev; early warning indikator dihasilkan dari occurrence dan tenggatnya. |
| Status verifikasi yang memengaruhi skor | Status pada `section_rows` hanya teks umum. | Penilaian resmi harus mempunyai transisi proses dan keputusan verifier yang tervalidasi. |

Sumber implementasi: [migrasi backend](../../../supabase/migrations/202612100001_kskk_backend.sql), [repository dan perhitungan OPD](../../../src/lib/supabase/repository.ts), serta [dashboard](../../../src/components/sites/kskk/dashboard.tsx). `settings.weights` saat ini dibatasi tepat empat elemen berjumlah 100; field tersebut tidak cocok dipakai sebagai bobot sembilan dimensi.

Realisasi anggaran dan fisik tetap diperlukan. `Dim.9 Pelaporan!C6` menyebut laporan empat komponen: anggaran, fisik, skor kecepatan dan skor ketepatan. Hal itu tidak menetapkan bahwa empat komponen harus dijumlahkan dengan bobot 25% menjadi nilai instrumen.

## 4. Unit data dan alur yang diusulkan

Unit penilaian paling kecil adalah **satu pelaksanaan kewajiban dari satu indikator, pada satu objek, dalam satu siklus**, dengan komponen tenggat bila indikator mempunyai beberapa tahapan.

Contoh: indikator laporan penyedia tidak cukup disimpan sekali untuk satu OPD. Satu paket bisa mempunyai beberapa laporan bulanan. Setiap laporan merupakan occurrence (satu kewajiban pelaksanaan) terpisah; jumlah paket/laporan tidak otomatis memperbesar bobot indikator terhadap indikator lain.

Alur utama:

1. Admin menyiapkan versi instrumen, kriteria dan aturan penilaian; Tim Pengendali mengesahkan cakupan serta aturan bisnis.
2. Tetapkan siklus TA dan periode monitoring, objek yang dinilai serta penanggung jawab indikator.
3. Bentuk kewajiban terjadwal atau berbasis kejadian. Tenggat ambigu tetap berstatus belum ditetapkan sampai dikonfirmasi.
4. Operator mengisi realisasi dan bukti; Kepala OPD menelaah pengajuan.
5. Verifier yang ditugaskan memeriksa tanggal, kelengkapan dan substansi. Sistem menghitung skor dari hasil verifikasi.
6. Pejabat yang berwenang mengesahkan hasil; sistem membekukan snapshot, yaitu salinan hasil pada saat pengesahan, yang memuat nilai, penyebut, bukti, versi aturan dan cutoff (batas tanggal kondisi yang dinilai).
7. Koreksi setelah pengesahan membuat revisi baru yang menunjuk versi sebelumnya. Hasil lama tetap dapat ditelusuri.

`Draft → Diajukan → Dalam Verifikasi → Dikembalikan / Terverifikasi → Disahkan`. Pengajuan yang dikembalikan dilanjutkan melalui revisi baru. Versi yang sudah diajukan tidak diedit diam-diam; perbaikan isi merupakan versi baru dan membatalkan penggunaan review lama pada versi baru.

## 5. Pemetaan Excel ke field

| Sumber | Makna | Tujuan data usulan |
| --- | --- | --- |
| Sampul, Instansi/OPD | Identitas OPD yang dinilai | `monev_assessments.opd_id` → `opd.id` |
| Sampul, periode dan TA | Konteks laporan | `monev_cycles.fiscal_year`, `monev_periods` |
| Sampul, tim dan tanggal pengisian | Pelaksana pengisian | Penugasan pengajuan, `created_by`, `prepared_on`; bukan identitas pemilik file Excel |
| Sheet dimensi dan judul kelompok | Hierarki instrumen | `monev_dimensions`, `monev_indicator_groups` |
| A, No. | Nomor tampilan sumber | `monev_indicators.source_number_raw`; bukan PK |
| B, Langkah KSKK | Nama indikator | `monev_indicators.title` |
| C, Variabel/Sub-Indikator | Definisi yang diperiksa | `monev_indicators.variable_text` dan kriteria terstruktur |
| D, Sumber Bukti/Dokumen | Bukti yang diminta | `evidence_requirement_text`, `monev_criteria`, hubungan dokumen ke item |
| E, Batas Waktu | Teks aturan | `deadline_text` dan `monev_deadline_rules`; keduanya disimpan |
| F, Target Ketepatan | Rubrik substansi | `accuracy_target_text` dan `monev_criteria` |
| G, Realisasi Waktu | Tanggal atau keterangan pelaksanaan | `monev_submission_items.completed_on`, `observed_on`, `realization_time_text` |
| H, Realisasi Dokumen/Bukti | Pernyataan dan dokumen aktual | `realization_evidence_text` dan `monev_item_documents` |
| I, Keterangan/Tindak Lanjut | Catatan dan rencana koreksi | `notes`, `monev_followups` |
| Rekap C/D/E/F | Skor aspek, nilai dimensi, kategori | Kalkulasi dari review; keluaran `monev_score_snapshots`, bukan input bebas |

Teks asli dipertahankan walaupun aturan sudah diubah menjadi data terstruktur. Setiap indikator menyimpan nama sheet, baris, versi sumber dan hash file. Kode katalog usulan `KSKK-D01-001` berbeda dari nomor Excel; UUID digunakan sebagai primary key. Kode tidak dibuat ulang karena posisi baris berubah pada unggahan berikutnya: pencocokan versi baru harus ditinjau.

## 6. Aturan penilaian

### 6.1 Fakta instrumen

`Sampul!B16`: kecepatan 100 apabila selesai sebelum/tepat tenggat; 50 jika terlambat sampai 7 hari; 0 jika terlambat lebih dari 7 hari. `Sampul!B17`: ketepatan 100 jika bukti lengkap dan sesuai substansi; 50 jika sebagian; 0 jika tidak ada.

Kategori mengikuti formula `Rekap Nilai KSKK!F7:F16`:

| Rentang nilai | Kategori |
| --- | --- |
| 85 ≤ nilai ≤ 100 | Sangat Baik |
| 70 ≤ nilai < 85 | Baik |
| 55 ≤ nilai < 70 | Cukup |
| 40 ≤ nilai < 55 | Kurang |
| 0 ≤ nilai < 40 | Sangat Kurang |
| Tidak tersedia nilai | Belum Dinilai; tidak disamakan dengan nol |

Interval menggunakan angka desimal, sehingga nilai 84,9 tetap termasuk Baik.

### 6.2 Usulan perhitungan yang perlu disahkan

**Kecepatan:** hitung keterlambatan dari tanggal realisasi yang telah diverifikasi terhadap tenggat yang telah ditetapkan. Tanggal upload tidak otomatis menjadi tanggal selesai pekerjaan. Satuan keterlambatan 7 hari belum dijelaskan sebagai hari kalender atau hari kerja pada sampul; usulan awal memakai hari kalender, terpisah dari aturan pembentukan tenggat yang bisa memakai hari kerja.

**Ketepatan:** verifier memilih hasil `lengkap_sesuai`, `sebagian`, atau `tidak_ada`, disertai checklist dan alasan. File yang ada tetapi tidak relevan atau sepenuhnya tidak sesuai belum diatur eksplisit; usulan diperlakukan sebagai `tidak_ada_bukti_sah` dengan skor 0 setelah ditetapkan pemilik instrumen. Jangan memberi 100 hanya karena upload berhasil. Target seperti ≥90% peserta, ≥20 JP per ASN, dan maturitas SPIP minimal 3 memerlukan nilai aktual/pembilang-penyebut atau bukti verifikasi, bukan sekadar judul file.

**Skor satu pelaksanaan:** usulan bobot awal 50% kecepatan + 50% ketepatan. File tidak memberikan rumus gabungan ini secara eksplisit; bobot harus disahkan dan diberi versi. Dengan bobot tersebut, pasangan aspek 100/50 menghasilkan 75.

**Indikator dengan beberapa tahapan:** usulan kecepatan pelaksanaan memakai skor terendah dari komponen tenggat wajib. Ketepatan pelaksanaan memakai hasil gabungan checklist substansi untuk kewajiban tersebut. Review komponen harus menentukan kriteria mana yang diperiksa, agar kriteria tidak dihitung dua kali. Implementasi dapat menyimpan hasil aspek per komponen dan memakai nilai minimum, dengan rubrik agregasi komponen disahkan terlebih dahulu.

**Indikator berulang atau beberapa objek:** usulan nilai indikator adalah rata-rata nilai seluruh pelaksanaan relevan yang wajib dinilai dalam lingkup OPD/periode, setelah komponen digabung. Menambah jumlah file, komponen atau paket tidak menambah jumlah indikator dalam penyebut OPD. Nilai tahunan dihitung ulang dari himpunan pelaksanaan unik; jangan langsung merata-ratakan nilai triwulanan yang mungkin bersifat kumulatif.

**Dimensi:** rata-rata nilai indikator yang berlaku dan masuk cakupan penilaian pada dimensi tersebut. Dimensi tanpa indikator yang berlaku menghasilkan `NULL`, bukan nol atau 100.

### 6.3 Keputusan tentang nilai keseluruhan

Terdapat dua pilihan yang sama-sama mempunyai rujukan dalam file:

| Metode | Cara menghitung | Implikasi |
| --- | --- | --- |
| A, indikator setara | Rata-rata nilai semua indikator yang berlaku | Sesuai kalimat `Sampul!B18`; dimensi dengan indikator lebih banyak mempunyai kontribusi lebih besar. |
| B, dimensi setara | Rata-rata nilai dimensi yang mempunyai indikator berlaku | Sesuai struktur formula `Rekap!E16`; setiap dimensi mempunyai kontribusi setara walau jumlah indikator berbeda. |

**Usulan versi 0.2 untuk pembahasan:** tampilkan simulasi A dan B; belum memilih default produksi karena pedoman tambahan tidak menyelesaikan perbedaan tersebut. Jangan mengaktifkan publikasi resmi sebelum pemilik instrumen memilih metode. Sistem menyimpan `aggregation_method` pada versi kebijakan; hasil historis tidak mengikuti perubahan pengaturan terbaru.

Contoh ilustratif, seluruh 38 indikator Dimensi 1 bernilai 100 dan 135 indikator lain bernilai 50: metode A menghasilkan **60,98**, metode B **55,56**. Bobot Dimensi 1 adalah 38/173 = **21,97%** pada A dan **11,11%** pada B. Perbedaan ini bukan kesalahan pembulatan.

### 6.4 Keberlakuan, kelengkapan dan pembekuan

| Kondisi | Perlakuan usulan |
| --- | --- |
| Belum diisi | `NULL`; tampilkan pada daftar kekurangan. Tidak diam-diam dihilangkan agar nilai tampak tinggi. |
| Belum jatuh tempo | Tampil sebagai belum jatuh tempo; tidak otomatis 100. Kebijakan cakupan periode menentukan apakah masuk penyebut. |
| Tidak berlaku | Dikeluarkan dari penyebut hanya setelah alasan, bukti dan persetujuan penanggung jawab tercatat. |
| Bersyarat, kejadian belum terjadi | Status belum terpicu dengan pernyataan terverifikasi; berbeda dari terlambat atau tidak diisi. |
| Tenggat/substansi belum jelas | Tetap tercatat sebagai aturan belum ditetapkan; blokir finalisasi cakupan terkait, bukan otomatis N/A. |
| Wajib, sudah jatuh tempo, belum selesai | Peringatan tetap aktif. Usulan pada penutupan: skor kecepatan 0 setelah verifier menyatakan belum selesai; perlakuan ini belum diatur sampul dan harus disahkan. |
| Wajib, bukti tidak disampaikan | Verifier dapat menetapkan tidak ada bukti = 0; bedakan keputusan ini dari belum diperiksa. |
| Semua indikator dikecualikan | Tidak ada nilai; jangan menerbitkan kategori/ranking dari nilai 0 atau 100. |

Tampilkan `jumlah_ditugaskan`, `jumlah_wajib_dinilai`, `jumlah_terverifikasi`, `jumlah_dikecualikan`, `jumlah_belum_terpicu` dan persentase kelengkapan. Nilai draft boleh dihitung sementara dengan label yang jelas, tetapi tidak dipakai sebagai peringkat resmi. Pengesahan memerlukan seluruh kewajiban dalam cakupan memiliki keputusan; tidak boleh tersisa skor kosong yang belum dijelaskan.

Perhitungan dilakukan di server menggunakan numeric; pembulatan hanya untuk tampilan. Kategori ditentukan dari nilai perhitungan sebelum pembulatan tampilan. Snapshot menyimpan nilai, kategori, denominator, daftar input/review, versi aturan dan cutoff; perubahan data atau kalender berikutnya tidak mengubah laporan yang telah disahkan.

## 7. Model tenggat dan kejadian

| Pola | Contoh sumber | Bentuk data/usulan perlakuan |
| --- | --- | --- |
| Tanggal terhadap TA | Dimensi 1 E21: 31 Januari N-1 | `fixed_date`, bulan/hari dan offset TA -1. Untuk TA 2026 hasilnya 31 Januari 2025. |
| Setelah TA | Dimensi 9 E15: 10 Januari setelah TA berakhir | Offset TA +1. Untuk TA 2026 tenggat 10 Januari 2027. |
| Relatif terhadap kejadian | Dimensi 1 E7: 45 hari setelah pelantikan KDH | Jenis event, tanggal event terverifikasi, offset 45, satuan hari dan kebijakan inklusivitas. |
| Hari kerja | Dimensi 8 E32: 10 hari kerja setelah LHP diterima | Gunakan tanggal penerimaan LHP, bukan otomatis `lhp.date`; kalender kerja berversi. |
| Minggu/bulan kalender | Dimensi 1 E11: 6 bulan setelah pelantikan | Simpan satuan bulan; jangan mengubahnya menjadi 180 hari. Konfirmasi aturan akhir bulan dan minggu ke-n. |
| Berulang | Dimensi 7 E19: setiap caturwulan | Bentuk pelaksanaan per empat bulan; jangan disamakan dengan triwulan. Tanggal jatuh tempo perlu penetapan bila tidak disebut. |
| Berulang dengan tenggat jelas | Dimensi 8 E21: tanggal 10 setelah triwulan berakhir | Untuk triwulan I yang berakhir 31 Maret, tenggat 10 April. |
| Sebelum/sesudah kejadian tanpa offset | Dimensi 3 E23 dan E27 | Simpan dependensi event dan hubungan sebelum/sesudah. Tanggal pasti perlu jadwal yang disetujui. |
| Berkelanjutan/bersyarat | Dimensi 4 E7; Dimensi 8 E9 | Observasi berkala atau pemicu kejadian; jangan menciptakan tanggal selesai fiktif. |
| Gabungan | Dimensi 1 E41: input 20 April dan lock 30 April N-1 | Dua komponen tenggat, satu indikator. Masing-masing mempunyai tanggal realisasi. |
| Tenggat di dalam variabel/substansi | Dimensi 4 C20: TL pengaduan ≤3 hari kerja, sementara E20 berkelanjutan | Pisahkan SLA kasus dari jadwal observasi indikator; simpan ukuran kepatuhan atau daftar kasus pendukung. Pedoman memakai “minimal 3 hari kerja”; lihat konflik P01 sebelum aktivasi aturan. |

Aturan menyimpan teks sumber, tipe, event acuan, offset, satuan, kalender, operator batas (`sebelum` berbeda dengan `paling lambat`), pengulangan, komponen serta status persetujuan. Sebelum 1 Juli tidak otomatis berarti sampai dengan 1 Juli. Untuk tenggat “awal tahun”, “berkala”, atau “sesuai jadwal”, sistem meminta tanggal/jadwal yang disetujui.

Siklus TA tidak membatasi tanggal menjadi 1 Januari–31 Desember TA yang sama. Pelaksanaan persiapan N-1 dan pertanggungjawaban N+1 tetap terhubung ke TA yang dilaporkan. Waktu sistem memakai `timestamptz`; tanggal kewajiban memakai `date` dengan zona tampilan Asia/Makassar. Hari libur dan perubahan hari kerja dipelihara pada kalender yang ditetapkan, bukan ditebak oleh aplikasi.

## 8. Rancangan model data

Model berikut bersifat logis. Penamaan tabel baru memakai awalan `monev_` dan snake_case. ID baru UUID; foreign key ke `opd`, kegiatan, PBJ dan LHP tetap menggunakan tipe text sesuai skema sekarang.

| Kelompok | Entitas utama | Fungsi |
| --- | --- | --- |
| Katalog dan kebijakan | `monev_instrument_versions`, `monev_dimensions`, `monev_indicator_groups`, `monev_indicators` | Hierarki sumber berversi dan dasar hukum. |
| Rubrik dan waktu | `monev_criteria`, `monev_deadline_rules`, `monev_calendars`, `monev_calendar_days` | Kriteria substansi, komponen waktu, hari kerja/libur. |
| Siklus dan objek | `monev_cycles`, `monev_periods`, `monev_objects`, `monev_object_access` | TA/periode; OPD, paket, LHP, desa atau objek daerah; pemilik dan akses terbatas. |
| Penugasan dan kewajiban | `monev_assignments`, `monev_events`, `monev_occurrences` | Keberlakuan indikator, kejadian acuan dan pelaksanaan yang harus dipenuhi. |
| Laporan dan respons | `monev_assessments`, `monev_submissions`, `monev_submission_items` | Satu laporan OPD/periode, revisi pengajuan dan isian tiap kewajiban. |
| Verifikasi | `monev_criterion_results`, `monev_reviews` | Pengukuran/checklist dan keputusan verifier yang menghasilkan skor. |
| Dokumen | `monev_documents`, `monev_item_documents` | File privat berversi dan hubungan ke item/kriteria. |
| Koreksi dan keluaran | `monev_followups`, `monev_score_snapshots` | Tindak lanjut serta hasil pengesahan yang tidak berubah. |
| Integrasi lanjutan | `monev_source_links`, `monev_import_batches`, `monev_import_rows` | Rujukan data operasional dan staging impor; dapat dibangun setelah alur inti stabil. |

Objek memiliki satu OPD pemilik. Objek desa/paket/LHP tidak dijadikan OPD palsu. Akses atau pembagian kontribusi lintas OPD ditetapkan eksplisit; kepemilikan dan hak baca berbeda dari keputusan indikator masuk nilai OPD mana. Pada tahap awal, kewajiban daerah dapat dikelola OPD koordinator dan dihubungkan sebagai bukti pendukung bagi OPD lain, tanpa otomatis menggandakan skor.

```mermaid
erDiagram
  monev_instrument_versions ||--|{ monev_dimensions : memiliki
  monev_dimensions ||--|{ monev_indicator_groups : memiliki
  monev_indicator_groups ||--|{ monev_indicators : memiliki
  monev_indicators ||--o{ monev_criteria : menjelaskan
  monev_indicators ||--o{ monev_deadline_rules : menjadwalkan
  monev_instrument_versions ||--o{ monev_cycles : dipakai
  monev_cycles ||--|{ monev_periods : dibagi
  opd ||--o{ monev_objects : memiliki
  monev_objects ||--o{ monev_assignments : ditugaskan
  monev_indicators ||--o{ monev_assignments : berlaku
  monev_cycles ||--o{ monev_assignments : mencakup
  monev_assignments ||--o{ monev_occurrences : menghasilkan
  monev_events o|--o{ monev_occurrences : memicu
  opd ||--o{ monev_assessments : melapor
  monev_periods ||--o{ monev_assessments : membatasi
  monev_assessments ||--|{ monev_submissions : direvisi
  monev_submissions ||--o{ monev_submission_items : berisi
  monev_occurrences ||--o{ monev_submission_items : dilaporkan
  monev_submission_items ||--o{ monev_reviews : diperiksa
  monev_submission_items ||--o{ monev_item_documents : didukung
  monev_documents ||--o{ monev_item_documents : ditautkan
  monev_submissions ||--o{ monev_score_snapshots : dibekukan
```

Diagram menunjukkan relasi utama; [kamus data](kamus-data-usulan.md) memuat field, tipe, kunci, invariants dan pembatasan integritas.

### 8.1 Memakai kembali backend yang tersedia

- `opd`, `profiles`, Supabase Auth: tetap menjadi sumber identitas; tidak membuat akun/login kedua.
- `activities`, `milestones`, `procurement`, `lhp`: tetap menjadi sumber operasional. Hubungkan melalui foreign key/rujukan; jangan mengisi kegiatan fiktif demi melampirkan bukti indikator.
- `evidence`: tetap melayani kegiatan/LHP. Constraint saat ini mensyaratkan tepat satu dari `activityId`/`lhpId`, berikut pola path serta fungsi RLS khusus. Modul Monev diusulkan memakai `monev_documents` dan bucket privat baru `kskk-monev-evidence`, sehingga aturan lama tidak dilonggarkan.
- Bukti lama yang dipakai dalam Monev diimpor sebagai versi dokumen Monev dengan rujukan asal dan pemeriksaan akses. Menyalin atau menautkan file tidak boleh memperluas akses ke OPD lain tanpa persetujuan berbagi.
- `audit_logs`: perluas trigger audit ke tabel baru. Log perubahan teknis tetap dipisahkan dari keputusan review bisnis dan snapshot laporan.
- `notifications`: dapat dipakai untuk pengingat/koreksi; detail sensitif berada pada modul yang dilindungi akses. Early warning indikator tidak dipaksa masuk `warnings.activityId`.
- `section_rows`: pertahankan sampai ada pemetaan terverifikasi. Nilai teks, status dan periode submenu tidak otomatis menjadi realisasi atau skor indikator.

## 9. Integritas, akses dan layanan aplikasi

Setiap penugasan harus menunjuk indikator pada versi instrumen siklus yang sama. Setiap item harus berada pada siklus yang sama dengan periode laporan dan termasuk objek yang sah dalam cakupan OPD. Foreign key saja pada masing-masing ID belum menjamin konsistensi lintas versi; gunakan FK komposit, validasi transaksi atau trigger untuk hubungan tersebut.

Gunakan UNIQUE untuk identitas alami seperti versi+kode, siklus+indikator+objek+OPD yang dinilai, penugasan+instance+komponen, laporan+nomor revisi dan pengajuan+occurrence. Gunakan CHECK untuk rentang, skor aspek 0/50/100, struktur nilai dan keabsahan tanggal lokal. Aturan lintas baris seperti “semua item sudah diverifikasi” divalidasi dalam transaksi pengesahan dengan penguncian record, bukan CHECK yang membaca tabel lain. Dasar teknis: [PostgreSQL 17 Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html).

| Aktor | Hak yang diusulkan |
| --- | --- |
| Operator OPD | Mengisi draft, mengunggah bukti dan menindaklanjuti untuk OPD/objek yang ditugaskan. Tidak menulis skor final. |
| Kepala OPD | Menelaah dan menyetujui pengajuan OPD; mengusulkan pengecualian dengan alasan. |
| Tim Pengendali KSKK | Menetapkan penugasan dan memverifikasi sesuai penugasan; menutup periode/publikasi bila mandat diberikan. |
| Inspektorat/APIP | Review sesuai kewenangan dan penugasan, terutama dimensi APIP; membaca jejak audit yang relevan. |
| Admin KSKK | Mengelola katalog, siklus, akses dan koreksi administratif. Hak admin tidak menjadi pengesahan otomatis. |
| Pimpinan Daerah | Membaca rekap dan hasil yang disahkan; akses bukti rinci mengikuti klasifikasi dan kewenangan. |

Pemisahan pengisi, verifier dan pengesah merupakan usulan tata kelola. Pengguna tidak memverifikasi sendiri pengajuannya; pengecualian perlu penetapan organisasi dan audit. Daftar penugasan verifier perlu layanan khusus karena kebijakan `profiles` sekarang tidak membuka seluruh profil kepada semua pengguna.

Terapkan RLS pada semua tabel baru yang dapat diakses Data API, sampai ke join bukti, hasil review dan snapshot. View rekap yang diekspos harus mengikuti hak pengguna, misalnya `security_invoker = true` pada PostgreSQL 17. UI bukan satu-satunya pengaman. Dasar teknis: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

Bukti disimpan dalam bucket privat dengan path berbasis UUID, metadata versi, hash, ukuran, MIME dan status upload. File yang gagal upload tidak boleh dihitung tersedia; file yang sudah dipakai dalam laporan disahkan tidak boleh ditimpa/dihapus dari UI biasa. URL bertanda tangan hanya dibuat sesudah pemeriksaan hak akses. Bucket publik tidak sesuai untuk berkas ASN, pengaduan, pajak dan temuan. Dasar teknis: [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control). Retensi dan masa berlaku URL harus ditetapkan sebagai konfigurasi operasional.

Layanan/RPC usulan: `save_monev_draft`, `submit_monev`, `review_monev_item`, `return_monev`, `approve_monev`, `revise_monev` dan `get_monev_recap`. Masing-masing memvalidasi role, scope, transisi, versi record dan idempotency key. Skor ditulis oleh perhitungan server; cabut izin penulisan langsung kolom skor/status pengesahan. RPC lama `kskk_apply_changes` membatasi nama tabel dan belum mencakup modul ini; jangan menganggap tabel baru otomatis dapat disimpan lewat store lama.

## 10. Kebutuhan produk untuk PRD

| ID | Prioritas | Kebutuhan | Hasil yang dapat diperiksa |
| --- | --- | --- | --- |
| FR01 | P0 | Katalog instrumen berversi | 9 dimensi, 36 kelompok, 173 indikator lengkap dengan teks dan lokasi sumber; versi aktif tidak dapat diedit. |
| FR02 | P0 | Siklus, periode dan cakupan | TA terpisah dari tanggal pelaksanaan; keberlakuan per objek/OPD dapat ditinjau. |
| FR03 | P0 | Tenggat dan kalender | Mendukung N-1/N+1, event, hari kerja, berulang dan komponen; aturan ambigu terlihat sebagai belum ditetapkan. |
| FR04 | P0 | Form realisasi | G/H/I diterjemahkan ke isian tanggal/narasi/bukti/catatan; autosave draft memakai pemeriksaan versi. |
| FR05 | P0 | Verifikasi bukti | Hasil checklist, alasan dan pengambil keputusan dapat ditelusuri; upload bukan verifikasi. |
| FR06 | P0 | Skor dan kategori | Aspek 100/50/0, kategori 85/70/55/40, agregasi berversi dan denominator transparan. |
| FR07 | P0 | Pengajuan dan pengesahan | Transisi tervalidasi, revisi immutable dan laporan yang sudah disahkan tidak berubah. |
| FR08 | P0 | Rekap dan unduhan | Rekap OPD/periode/dimensi sesuai instrumen; laporan memperlihatkan kelengkapan, pengecualian, cutoff dan versi. |
| FR09 | P0 | Akses dan audit | Isolasi OPD/objek, pemisahan tugas, audit perubahan dan perlindungan file. |
| FR10 | P1 | Impor realisasi Excel | Preview, validasi per baris, pencocokan kode dan transaksi idempoten; tidak menelan error formula. |
| FR11 | P1 | Pengingat dan tindak lanjut | Notifikasi tenggat, pengembalian, keterlambatan dan tindak lanjut dengan penanggung jawab. |
| FR12 | P1 | Integrasi data operasional | Tautan terverifikasi ke ROK, paket/LHP dan sumber data; tidak menggantikan keputusan verifier. |
| FR13 | P2 | Integrasi sistem eksternal | SIPD, SiRUP, ASN, aset atau PAD hanya setelah sumber, akses dan pemetaan disepakati. |

P0 adalah kemampuan yang diperlukan untuk mulai memakai instrumen sebagai penilaian resmi. Katalog awal dapat dimasukkan melalui seed yang ditinjau; antarmuka impor massal generik tidak harus selesai lebih dahulu. Ukuran populasi OPD/objek, jumlah file dan volume pengulangan menentukan target kapasitas; angka produksi belum diberikan. Uji performa memakai pagination/filter server per siklus/OPD, bukan memuat seluruh histori melalui pola `loadState()` sekarang.

## 11. Strategi migrasi

**Tahap 1 — penetapan instrumen.** Tinjau katalog lampiran, perbaiki nomor kosong/berulang melalui pemetaan, lengkapi E27/F27 Dimensi 2 dan dasar hukum, lalu tetapkan keputusan pada Bagian 13. Simpan versi sumber asli; jangan menulis ulang file pengguna.

**Tahap 2 — perluasan skema.** Tambahkan tabel, constraint, fungsi, RLS, bucket dan audit secara aditif pada staging. Pertahankan tipe ID tabel lama. Siapkan fixture yang mencakup pengguna lintas OPD, kasus N/A dan kalender kerja. Tidak ada data lama yang dihapus.

**Tahap 3 — katalog dan penugasan.** Impor 173 indikator sebagai draft dengan provenance. Tinjau kriteria dan tenggat satu per satu. Buat matriks tanggung jawab; jangan langsung membuat 173 kewajiban untuk setiap OPD. Lengkapi daftar objek, event awal dan tanggal acuan.

**Tahap 4 — pilot paralel.** Uji contoh dari seluruh 9 dimensi dengan OPD koordinator terkait. Bandingkan hasil hitung manual yang sudah disepakati dengan hasil server. Jalankan dashboard operasional dan rekap instrumen berdampingan dengan nama berbeda sampai hasil disahkan.

**Tahap 5 — penerapan.** Aktifkan formulir, review dan rekap Monev. KPI anggaran/fisik tetap tersedia; label nilai KSKK resmi mengacu pada snapshot instrumen. Catat semua keputusan cutover dan hindari mencampur ranking metode lama dengan metode baru.

**Pemindahan data lama:** master OPD/pengguna dipakai langsung. Kegiatan/PBJ/LHP/bukti dapat ditautkan setelah pemetaan. Nilai `physical`, `financial`, status submenu atau keberadaan file tidak dikonversi menjadi skor Monev historis. Data yang tidak bisa dipetakan tetap berada pada modul asal dan masuk daftar pekerjaan migrasi.

**Pemulihan:** fitur Monev dapat dinonaktifkan tanpa menghapus tabel atau mengembalikan data lama secara destruktif. Ambil backup sebelum migrasi; arsipkan versi/skema dan hasil uji. Penghapusan tabel baru bukan mekanisme pembatalan setelah pengguna mulai mengisi.

## 12. Kriteria penerimaan

| ID | Skenario | Hasil yang diharapkan |
| --- | --- | --- |
| AT01 | Ekstraksi workbook | Tepat 173 indikator; Dimensi 7 baris 14 masuk; Dimensi 2 baris 27 dan 28 tetap berbeda. |
| AT02 | Impor formula rusak | 27 referensi `#REF!` terdeteksi dan tidak menjadi nilai; file sumber tetap identik. |
| AT03 | Tenggat 31 Januari, selesai 31 Januari | Kecepatan 100. |
| AT04 | Tenggat 31 Januari, selesai 7 Februari | Terlambat 7 hari kalender → 50, jika kebijakan kalender disahkan. |
| AT05 | Tenggat 31 Januari, selesai 8 Februari | Terlambat 8 hari kalender → 0. |
| AT06 | Bukti ada tetapi belum direview | Tidak otomatis mendapat ketepatan 100 atau status terverifikasi. |
| AT07 | Aspek 100 dan 50 | Skor 75 jika kebijakan 50:50 disahkan. |
| AT08 | Nilai 39,99 / 40 / 54,99 / 55 / 69,99 / 70 / 84,99 / 85 | Kategori sesuai batas instrumen; tidak bergeser karena rounding UI. |
| AT09 | TA 2026, 31 Januari N-1 / 10 Januari setelah TA | Tenggat 31 Januari 2025 / 10 Januari 2027. |
| AT10 | Event 30 Januari 2026, tambah 3 hari kerja; Sabtu/Minggu libur, tanpa libur tambahan | Tenggat 4 Februari 2026 jika hari event tidak dihitung; kalender dan asumsi tercatat. |
| AT11 | Input dan lock Pokir mempunyai dua deadline | Dua komponen tersimpan, tetap satu indikator dalam penyebut. |
| AT12 | Laporan berulang dan lebih dari satu paket | Seluruh pelaksanaan wajib masuk cakupan; tidak menggandakan bobot indikator; tidak ada duplikasi occurrence. |
| AT13 | Semua indikator dikecualikan atau belum diisi | Nilai resmi tidak diterbitkan sebagai 0/100. Coverage dan alasan terlihat. |
| AT14 | Baris wajib belum diperiksa / aturan belum jelas | Pengesahan ditolak dengan daftar kekurangan yang spesifik. |
| AT15 | Operator mengirim skor sendiri atau mengakses OPD lain melalui API | Database/RPC menolak; bukan hanya tombol disembunyikan. |
| AT16 | Pengisi mencoba memverifikasi pengajuan sendiri | Ditolak sesuai kebijakan pemisahan tugas yang disahkan. |
| AT17 | Bukti direvisi setelah laporan disahkan | Versi dokumen/review baru dibuat; snapshot dan file lama tetap dapat ditelusuri. |
| AT18 | Dua pengguna menyimpan versi draft yang sama | Salah satu mendapat konflik; tidak menimpa perubahan tanpa pemberitahuan. |
| AT19 | Unggah gagal / file belum ready / file beda OPD | Tidak menjadi bukti sah; hak akses dan metadata tetap konsisten. |
| AT20 | Versi instrumen atau kalender berubah | Laporan lama tidak berubah; laporan baru menunjuk versi yang sesuai. |
| AT21 | Rekap tahunan dari laporan triwulanan kumulatif | Occurrence yang sama tidak dihitung dua kali. |
| AT22 | Pemeriksaan regresi | Login, ROK, pengadaan, LHP, evidence lama dan 77 submenu tetap berfungsi. |

## 13. Keputusan yang perlu ditetapkan pemilik proses

| Keputusan | Usulan awal | Penanggung jawab penetapan |
| --- | --- | --- |
| Cakupan final | 9 dimensi, 173 indikator berdasarkan isi aktual; perbaiki anomali katalog sebelum aktivasi | Tim Pengendali dan pemilik instrumen |
| Dasar hukum/pasal | Lengkapi nomor/tahun/dokumen serta pasal; simpan draft sampai tersedia | Pemilik instrumen dan unit hukum |
| Agregasi keseluruhan | Simulasikan metode A dan B; belum ada default produksi sebelum diputuskan | Tim Pengendali dan pejabat pengesah |
| Bobot kecepatan/ketepatan | 50:50 sebagai usulan, bukan ketentuan yang sudah ada | Tim Pengendali |
| Definisi sebagian/tidak sesuai dan bukti sah | Checklist serta rubrik spesifik; file tidak relevan tidak mendapat nilai kelengkapan | Tim Pengendali/APIP |
| Kalender dan keterlambatan | Tenggat mengikuti unit pada indikator; toleransi 7 hari kalender sebagai usulan | Tim Pengendali |
| Belum selesai, N/A dan belum terpicu | Aturan Bagian 6.4 dan persetujuan pengecualian | Tim Pengendali dan Kepala OPD |
| Komponen, pengulangan dan beberapa objek | Gabung komponen wajib, lalu rata-rata pelaksanaan per indikator | Tim Pengendali |
| Periode, cutoff dan rekap tahunan | Tetapkan kalender pelaporan dan apakah periodenya incremental atau kumulatif | Tim Pengendali |
| Pemilik indikator daerah/desa/APIP/PAD | Matriks tanggung jawab per indikator dan objek; jangan seluruh indikator untuk semua OPD | Sekretariat/Tim Pengendali bersama OPD |
| Verifier dan pengesah | Penugasan eksplisit; pemisahan pengisi dengan verifier | Pemilik proses |
| Tenggat tanpa angka dan E27/F27 kosong | Lengkapi sebelum kewajiban terkait boleh dinilai final | OPD pengampu indikator |
| Data sensitif dan retensi | Tetapkan akses rinci, masa simpan dan penghapusan yang dapat diaudit | Pemilik data dan pengelola sistem |
| Ranking lintas OPD | Tampilkan cakupan yang dinilai; tentukan kelompok OPD yang layak dibandingkan | Tim Pengendali |

Keputusan tersebut dapat dicatat bersama versi instrumen, tanggal berlaku, pengesah dan dokumen persetujuannya. Implementasi teknis tidak boleh menetapkan sendiri kebijakan penilaian yang berpengaruh terhadap peringkat OPD.

## 14. Lampiran dan rujukan

- [Analisis pedoman dan kesiapan proyek](analisis-pedoman-dan-kesiapan-proyek.md): pembaruan versi 0.2, peta proses, register konflik dan dampak pada implementasi.
- [Kamus data usulan](kamus-data-usulan.md): entitas, field, tipe dan integritas.
- [Katalog 173 indikator CSV](katalog-indikator.csv) dan [JSON](katalog-indikator.json): teks B–I, kelompok, nomor asli, lokasi baris serta penanda anomali. Ini bahan review, bukan seed produksi yang sudah disahkan.
- Sumber primer: workbook pengguna pada `/home/dcode13/Unduhan/Instrumen Monev KSKK_OPD.xlsx`; rujukan sel dicantumkan pada setiap temuan utama.
- Kondisi aplikasi: `supabase/migrations/202612100001_kskk_backend.sql`, `202612100002_section_catalog.sql`, `src/lib/supabase/repository.ts`, `src/components/sites/kskk/dashboard.tsx`, `store.tsx` dan `README.md` pada repository saat analisis.

Keputusan arsitektur yang diusulkan adalah **perluasan modul Monev dengan katalog dan hasil penilaian berversi**, menggunakan identitas serta data operasional yang sudah tersedia. Pengerjaan database dimulai setelah aturan nilai dan cakupan indikator disahkan, dengan migrasi aditif dan pilot yang dapat dibandingkan dengan perhitungan manual.
