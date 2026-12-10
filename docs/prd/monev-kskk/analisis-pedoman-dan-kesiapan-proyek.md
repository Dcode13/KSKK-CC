# Analisis Pedoman Teknis KSKK dan Kesiapan Proyek

**Versi 0.2 · 10 Desember 2026 · Draft acuan PRD dan database**

**Kesimpulan:** KSKK Command Center sudah mempunyai fondasi aplikasi dan backend yang dapat dikembangkan. Agar sesuai dengan kedua dokumen, pengembangannya perlu menghubungkan **proses pemerintahan, kewajiban per penanggung jawab, bukti pelaksanaan, dan penilaian yang diverifikasi**. Menambah kolom pada tabel kegiatan atau mengimpor Excel saja belum mencukupi.

Pedoman memuat **9 dimensi, 37 proses/subbab operasional dan 211 tahapan tabel**. Excel memuat **9 dimensi, 36 kelompok dan 173 indikator**. Angka tersebut mengukur unit yang berbeda. Satu indikator dapat merangkum beberapa tahapan; beberapa tahapan pedoman belum mempunyai pasangan langsung dalam Excel; SPIP dalam Excel jauh lebih rinci daripada pedoman. Database perlu menyimpan hubungan banyak-ke-banyak antara tahapan dan indikator.

Dokumen ini melanjutkan [analisis instrumen Excel](analisis-instrumen-monev-kskk.md) dan memperbarui arah [kamus data usulan](kamus-data-usulan.md). Pedoman membantu menjelaskan proses dan kewenangan, tetapi belum menyelesaikan seluruh keputusan skor. Tidak ada migrasi, perubahan aplikasi, atau perubahan data operasional yang dilakukan dalam pekerjaan analisis ini.

## 1. Dasar analisis dan cara membaca rujukan

| Sumber | Yang diperiksa | Batas kesimpulan |
| --- | --- | --- |
| Pedoman Teknis KSKK.pdf | Seluruh 134 halaman; narasi, 37 tabel proses beserta sambungannya, penanggung jawab, keluaran dan waktu | Rujukan operasional yang diberikan pengguna. Nomor/tahun Perbup serta status pengesahan belum teridentifikasi secara lengkap dalam paket sumber. |
| Instrumen Monev KSKK_OPD.xlsx | Katalog 173 baris, petunjuk, kolom input dan formula rekap | Formulir dan rubrik yang diberikan pengguna; 519 sel G–I masih kosong dan 27 formula rekap mempunyai referensi langsung rusak. |
| Repository KSKK Command Center | Migrasi SQL, repository Supabase, perhitungan dashboard, form/modul, navigasi dan dokumen proyek; HEAD `006608f` | Audit struktur kode lokal tanggal analisis. Bukan pemeriksaan data, migrasi yang sudah diterapkan, akun aktif, atau konfigurasi database hosted. |

Rujukan **PDF 118 / cetak 115** berarti halaman ke-118 pada pembaca PDF, yang menampilkan nomor 115 pada halaman. Mulai Bab I, nomor PDF = nomor cetak + 3. Sampul dan daftar isi menjelaskan selisih ini. Rujukan Excel memakai nama sheet dan sel/baris asli.

Istilah **fakta sumber** berarti isi dokumen/kode yang dapat ditelusuri; **interpretasi** adalah hasil perbandingan; **usulan** adalah desain yang belum ditetapkan pemilik proses. Pemetaan tidak menyatakan bahwa seluruh rincian indikator sama dengan seluruh isi tahap pedoman. Rujukan pasal yang tercetak di pedoman dicatat sebagai kutipan referensi dokumen, belum sebagai validasi peraturan yang berlaku.

SHA-256 sumber PDF: `e9603fec964d8766a72985f0444c08154359a7e69b3b3ddd5612b1d068ae4082`.

SHA-256 sumber Excel: `05f301474e478e2f5cf3e4a5491896c4971b41d6d10de1a64a1a0b7c38296154`.

## 2. Model bisnis yang ditunjukkan pedoman

### 2.1 Siklus pengendalian melampaui kegiatan beranggaran

Bab I menjelaskan kecepatan sebagai pemenuhan target waktu dan ketepatan sebagai kesesuaian pelaksanaan/hasil terhadap perencanaan. Tim Pengendali memantau capaian, kendala, rekomendasi dan potensi penyimpangan. Ruang lingkupnya mencakup perencanaan sampai pertanggungjawaban APBD (PDF 4–7 / cetak 1–4).

Implikasinya, kegiatan beranggaran tetap menjadi sumber penting, tetapi kewajiban seperti penerbitan SOP, reviu Renstra, respons pengaduan, penetapan RKPDes, atau laporan tahunan tidak boleh dipaksa menjadi kegiatan anggaran fiktif.

### 2.2 Proses, indikator, dan menu memiliki fungsi berbeda

| Lapisan | Contoh | Fungsi database |
| --- | --- | --- |
| Proses pedoman | Integrasi Pokir DPRD, subbab 2.7 | Menjelaskan alur kerja dan pemilik kewenangan. |
| Tahap proses | Input Pokir, lalu verifikasi/penguncian | Menyimpan keluaran, dependensi, aktor dan tenggat masing-masing. |
| Indikator Excel | Dimensi 1 baris 41: input dan penguncian | Unit pengukuran; menggabungkan dua tahapan menjadi satu indikator. |
| Pelaksanaan nyata | Input Pokir untuk TA 2027 | Tanggal, objek, penanggung jawab aktual dan bukti. |
| Menu aplikasi | RPJMD & RKPD, Scorecard OPD | Tampilan atas data; bukan dasar jumlah tabel atau penyebut skor. |

Contoh Pokir memperlihatkan dua tenggat dan dua aktor: input paling akhir 20 April N-1 oleh anggota DPRD/staf pendukung, serta penguncian paling lambat 30 April N-1 oleh Bappeda (PDF 27 / cetak 24). Satu status “selesai” pada satu baris tidak dapat menjelaskan tahap mana yang terlambat.

### 2.3 Pelaporan empat komponen mempunyai dasar, bobotnya belum

Pedoman subbab 10.1 meminta laporan memuat realisasi anggaran, realisasi fisik, capaian syarat kecepatan dan capaian syarat ketepatan. Kepala PD menyampaikan laporan, Tim Pengendali mengevaluasi, dan penghargaan/sanksi ditetapkan melalui keputusan yang berwenang (PDF 117–118 / cetak 114–115).

Ini mendukung keberadaan empat panel pada aplikasi. Namun **tidak ditemukan rumus yang menetapkan bobot 25% masing-masing komponen**, bobot gabungan dua aspek, ambang kategori, atau cara menyelesaikan perbedaan rata-rata indikator versus rata-rata dimensi. Rubrik 100/50/0 dan kategori 85/70/55/40 berasal dari Excel. Perhitungan aplikasi sekarang tidak dapat dinyatakan sebagai nilai resmi berdasarkan pedoman ini.

## 3. Hasil pencocokan pedoman dan Excel

### 3.1 Ringkasan sembilan dimensi

| Dimensi | Proses / tahap pedoman | Indikator Excel | Implikasi utama |
| --- | --- | --- | --- |
| Perencanaan dan Data | 9 / 53 | 38 | Pisahkan dokumen daerah, dokumen OPD dan dokumen desa; banyak tahapan persiapan/verifikasi tidak menjadi indikator tersendiri. |
| Penganggaran | 5 / 32 | 23 | Reguler dan perubahan memerlukan konteks berbeda; beberapa jadwal narasi dan tabel bertentangan. |
| Pengadaan Barang/Jasa | 8 / 34 | 22 | Tahapan per paket, jadwal kontrak, laporan berulang, termin dan serah terima perlu ditautkan. |
| Pelayanan Publik | 3 / 14 | 13 | Bedakan kanal layanan, unit layanan, kasus pengaduan dan respons kasus. |
| Manajemen ASN | 2 / 10 | 8 | Bukti per OPD dan ukuran per ASN; angka 20 JP tidak cukup diperiksa dari keberadaan satu dokumen. |
| BMD | 1 / 6 | 6 | Inventarisasi lima tahunan, penilaian dan transaksi aset mempunyai jenis periode berbeda. |
| Optimalisasi PAD | 1 / 13 | 12 | Empat kelompok Excel berada dalam satu subbab; satu indikator aset didukung narasi dan berkaitan dengan BMD. |
| APIP dan Pencegahan | 2 / 11 | 28 | Excel menambahkan 18 indikator rinci SPIP; pedoman hanya memberi dukungan SPIP secara umum. |
| Pelaporan | 6 / 38 | 23 | Laporan OPD menjadi masukan laporan daerah; tenggat sesudah akhir TA tidak boleh pindah konteks TA. |
| Total | 37 / 211 | 173 | Jumlah tahap tidak sama dengan jumlah indikator yang dinilai. |

Hitungan tahapan memakai nomor baris dalam tabel proses, termasuk tabel yang bersambung halaman; bukan menghitung semua kalimat kewajiban dalam narasi. Rincian 37 proses tersedia di [peta proses](peta-proses-pedoman.csv).

### 3.2 Pemetaan 173 indikator

Hasil pemetaan analitis pertama: **132 indikator berpasangan dengan satu tahap tabel; 22 indikator menggabungkan beberapa tahap; 1 indikator didukung narasi dan keterkaitan lintas dimensi; 18 indikator SPIP didukung pembahasan umum**. Ada 178 relasi langsung indikator–tahap dalam pemetaan ini, mencakup 178 dari 211 tahap tabel.

**33 tahap belum dipetakan langsung.** Ini tidak otomatis berarti 33 indikator hilang: suatu tahap mungkin merupakan prasyarat atau terwakili secara tidak langsung oleh substansi/bukti indikator lain. Jangan menambahkannya ke penyebut skor sebelum pemilik instrumen menetapkan cakupan. Contoh yang perlu ditinjau:

- Renstra tahap penyusunan rancangan setelah SE KDH; RKPD Perubahan tahap usulan OPD, konsultasi publik dan input SIPD (PDF 15 dan 21).
- PBJ tahap koordinasi, evaluasi termin, keadaan kahar dan validasi penerima oleh Dinas Sosial (PDF 62–63 dan 73).
- APIP tahap pemantauan tender melalui SPSE (PDF 111).
- LKPD tahap inventarisasi aset, penyusunan Ranperda, persetujuan DPRD dan evaluasi Gubernur (PDF 123–124).

Daftar yang dapat difilter tersedia dalam [pemetaan 173 indikator](pemetaan-pedoman-excel.csv), dengan lokasi Excel, subbab/tahap PDF, jenis pemetaan dan ID masalah; [relasi indikator–tahapan](relasi-indikator-tahapan.csv) memisahkan setiap pasangan agar dapat dipakai untuk penyiapan katalog database. Semua berstatus draft review.

## 4. Register perbedaan yang memengaruhi aturan sistem

### 4.1 Tenggat dan dependensi

| ID | Bukti perbedaan | Perlakuan dalam PRD |
| --- | --- | --- |
| P01 | Pengaduan: Excel `Dim.4 Pelayanan Publik!C20` memakai ≤3 hari kerja; narasi PDF 84/cetak 81 dan tabel PDF 86/cetak 83 memakai **minimal** 3 hari kerja. Tabel juga menyebut penyelesaian sesuai SOP. | Bedakan tanggal diterima, respons awal dan penyelesaian. Jangan mengganti “minimal” menjadi “maksimal” tanpa keputusan. Aturan skor/SLA kasus menunggu penetapan. |
| P02 | KUA-PPAS: Excel Dimensi 2 E18 dan narasi PDF 40/cetak 37 memakai 25 Juni N-1; tabel PDF 41/cetak 38 memakai sebelum 1 Juli N-1. | Batas berbeda walaupun 25 Juni masih memenuhi batas yang lebih longgar. Simpan dua rujukan, tetapkan satu batas penilaian yang disahkan. |
| P03 | Penyampaian KUPA-PPAS Perubahan: Excel E26 dan narasi PDF 43/cetak 40 memakai 25 Juli; tabel PDF 44/cetak 41 tahap 4 memakai 1 Juli. | Jangan menentukan kalender dari urutan ekstraksi; pilih melalui keputusan pemilik proses. |
| P04 | Penjabaran APBD: Excel E22 hanya 15 September. Narasi subbab reguler PDF 40 menyebut tahun pelaksanaan; tabel PDF 42/cetak 39 memberi catatan jika ada Perubahan. | Klarifikasi apakah reguler atau perubahan dan offset tahun. Pisahkan versi proses serta aturan tanggal. |
| P05 | RKA Perubahan: Excel E27/F27 kosong. Narasi PDF 43 menyebut penyusunan sampai 15 Agustus dan reviu paling lambat 1 Agustus; tabel PDF 45/cetak 42 menyebut penyusunan setelah kesepakatan. | Pedoman memberi kandidat substansi/tenggat, belum menutup kekosongan secara aman. Tenggat tahap berikut lebih awal dari batas penyusunan; butuh penetapan urutan yang konsisten. |
| P06 | PDF 54/cetak 51: identifikasi kebutuhan pada awal TA; RUP paling lambat 30 Desember N-1. Excel Dimensi 3 E9/E10 mengikuti pola ini. | Tidak otomatis menautkan seluruh tahap sebagai rantai tahun yang sama. Klarifikasi proses persiapan N-1 dan pemutakhiran pada N. |
| P07 | Pertanggungjawaban APBDes: rancangan paling lambat 25 Maret pada PDF 132/cetak 129, sedangkan penetapan dan penyampaian paling lambat 15 Maret pada PDF 133/cetak 130. Narasi PDF 130 juga menyebut dua tanggal itu. | Batas tersebut tidak menjamin urutan rancangan → pembahasan → penetapan. Bisa selesai lebih awal, tetapi sistem tidak boleh membentuk jadwal otomatis yang terbalik. |
| P08 | Target PAD: Excel Dimensi 7 E6 menyebut sebelum 1 Juli N-1; tabel PDF 103/cetak 100 menyebut paling lambat 1 Juli N-1. | Simpan operator `<` atau `≤` secara eksplisit; penilaian pada 1 Juli dapat berbeda. |
| P09 | SOP RKPD/Renja berlaku “jika belum ada penetapan sebelumnya” pada PDF 18 dan 23/cetak 15 dan 20. Excel RKPD E22 tidak memuat kondisi ini. | Keberlakuan mempertimbangkan keberadaan/masa berlaku SOP; jangan menuntut penerbitan ulang tahunan secara otomatis. |

P01 diverifikasi langsung pada gambar tabel PDF. P02–P07 juga diperiksa melalui narasi dan tabel terkait. Register ini adalah daftar temuan material untuk desain, bukan pernyataan bahwa seluruh naskah peraturan telah diaudit secara hukum.

### 4.2 Cakupan, dasar rujukan dan skor

| ID | Temuan | Perlakuan dalam PRD |
| --- | --- | --- |
| P10 | Excel Dimensi 8 baris 13–30 memuat 18 indikator SPIP. PDF 106/cetak 103 menyebut SPIP secara umum, tanpa tabel dan tenggat rinci yang sama. | Pertahankan seluruh indikator sebagai draft sumber Excel; minta penetapan cakupan/sumber rinci. Jangan menghapusnya atau menganggap semua ketentuannya sudah dikonfirmasi PDF. |
| P11 | Aset untuk PAD, Excel Dimensi 7 baris 15, didukung narasi PDF 101/cetak 98 dan terkait BMD tahap 3 pada PDF 97/cetak 94. | Satu bukti dapat digunakan lintas indikator dengan keputusan review masing-masing; jangan menggandakan transaksi PAD atau nilai tanpa aturan. |
| P12 | Pedoman meminta empat komponen laporan, tetapi tidak menetapkan bobot/kategori. Excel sendiri berbeda antara petunjuk rata-rata indikator dan formula rata-rata dimensi. | Laporkan komponen terpisah; bobot, agregasi, kategori dan perlakuan N/A mengikuti kebijakan berversi yang ditetapkan. |
| P13 | Sebagian tabel mencantumkan Psl. 32–35, 38–39, 41–42 (PDF 103–105, 118, 123–124). Nomor/tahun Perbup final belum teridentifikasi lengkap. | Isi rujukan hanya pada bagian yang benar-benar tercetak; jangan menyimpulkan nomor pasal untuk semua indikator dari urutan bab. |
| P14 | Rencana TL SPIP ≤14 hari kerja di Excel E29 berbeda konteks dengan rencana aksi LHP ≤10 hari kerja pada Excel E32 dan PDF 114/cetak 111. | Pisahkan jenis pemicu dan hasil yang ditindaklanjuti. Pedoman menguatkan aturan LHP 10 hari kerja, bukan membatalkan otomatis aturan SPIP. |
| P15 | Pelaporan KSKK periodik mengikuti jadwal Tim Pengendali, bukan tanggal bulanan/triwulanan universal (PDF 118/cetak 115). | Buat periode dan cutoff yang dapat ditetapkan; jadwal indikator berulang tetap dapat berbeda dari periode pelaporan. |

Tidak ada dasar dalam kedua dokumen untuk otomatis menjatuhkan sanksi atau memberikan penghargaan hanya karena skor/warna dashboard. Sistem menyiapkan hasil evaluasi, rekomendasi dan pencatatan keputusan; kewenangan penetapan mengikuti mandat yang berlaku (PDF 118).

## 5. Hubungan dengan kondisi proyek saat ini

### 5.1 Bagian yang dapat dipakai kembali

Kode sudah memakai Supabase Auth, PostgreSQL, RLS per OPD, Storage privat, audit perubahan dan pemeriksaan versi saat menyimpan transaksi. Master `opd` dan `profiles`, data `activities`, `milestones`, `procurement`, `lhp`, serta bukti terkait kegiatan/LHP merupakan fondasi yang relevan. Tidak perlu membangun ulang login, master OPD atau seluruh dashboard.

Terdapat 17 kelompok navigasi dan 77 submenu. Sejumlah submenu menampilkan form generik melalui `section_rows` dengan `value`, `period` dan `status` bertipe teks. Keberadaan menu “SPIP”, “SKM” atau “Indikator” belum membuktikan adanya model data domain dan validasi sesuai instrumen.

### 5.2 Kesenjangan nyata pada kode

| Area dan bukti kode | Kondisi sekarang | Perubahan yang dibutuhkan |
| --- | --- | --- |
| Skor, `repository.ts:50–82` | Anggaran berbobot pagu; fisik rata-rata kegiatan; waktu dihitung dari deadline belum lewat **atau** fisik ≥100%; ketepatan diproksikan keberadaan file. | Kecepatan memakai tanggal realisasi terverifikasi dan aturan tenggat; ketepatan memakai checklist substansi. Kegiatan selesai terlambat tidak otomatis tepat waktu. |
| Dashboard, `dashboard.tsx:102–180`; `store.tsx:37` | Empat komponen dibobot `settings.weights`; kategori 90/75/60. | Bedakan KPI operasional dan hasil instrumen. Kategori Excel 85/70/55/40 hanya untuk kebijakan instrumen yang disahkan. |
| `activities`, `milestones` | Ada target/progres, deadline dan histori JSON; belum ada struktur pengukuran output/outcome/mutu beserta satuan dan baseline. | Simpan hasil ukur per tanggal/periode dan baseline, atau tautkan dokumen baseline terverifikasi pada tahap awal. Jangan merekonstruksi tren resmi dari nilai terakhir. |
| `procurement` | Satu `stage` 0–7, satu deadline, wajib terkait kegiatan. | Hubungkan paket dengan pelaksanaan tahap: kontrak, MC0, laporan mingguan/bulanan, pemeriksaan, PHO/FHO. Persentase stage bukan skor mutu. |
| `lhp` | Satu tanggal, deadline, `rule`, status dan temuan/rekomendasi teks. | Bedakan tanggal terbit dan tanggal diterima per entitas; buat kewajiban rencana aksi, administrasi, dan setoran dengan tenggat masing-masing. |
| `evidence` | File harus terkait tepat satu kegiatan atau LHP; upload mempunyai metadata tetapi belum review substansi instrumen. | Tambahkan dokumen Monev dan hubungan ke item/kriteria, menjaga bucket privat serta akses pemilik. |
| `warnings` | `activityId` wajib. | Kewajiban SOP, pengaduan, data sektoral dan pelaporan perlu warning berbasis pelaksanaan kewajiban, tanpa kegiatan fiktif. |
| `section_rows`, `sections.tsx` | Status “Terverifikasi” adalah nilai record generik; tidak ada pengajuan/reviewer/snapshot penilaian terstruktur. | Status resmi berasal dari keputusan review dan transisi yang divalidasi server. |
| Laporan, `modules.tsx:1565–1655` | CSV berasal dari data saat ini; triwulan dipilih dari bulan deadline kegiatan/LHP. | Periode observasi/pelaporan dan batas data harus terpisah dari bulan deadline. Hasil disahkan memakai snapshot. |
| `settings` dan `kskk_apply_changes` | Bobot wajib empat elemen; RPC menyimpan tabel dalam daftar yang sudah ditentukan. | Kebijakan Monev disimpan terpisah; layanan pengajuan/review/pengesahan khusus. Menambah tabel saja tidak menghubungkannya ke store/RPC sekarang. |

Contoh masalah skor waktu sekarang: dua kegiatan sama-sama fisik 100%, satu selesai sebelum tenggat dan satu setelah tenggat, sama-sama masuk hitungan kepatuhan. Karena tidak ada tanggal selesai terverifikasi khusus penilaian, aplikasi tidak dapat membedakan skor 100/50/0 menurut Excel. Ini kesenjangan definisi data, bukan sekadar penggantian rumus.

Rujukan kode: [skema backend](../../../supabase/migrations/202612100001_kskk_backend.sql), [repository](../../../src/lib/supabase/repository.ts), [dashboard](../../../src/components/sites/kskk/dashboard.tsx), [modul operasional dan laporan](../../../src/components/sites/kskk/modules.tsx), [form submenu](../../../src/components/sites/kskk/sections.tsx), [navigasi](../../../src/components/sites/kskk/navigation.json).

## 6. Rancangan data yang disarankan

### 6.1 Pertahankan tiga lapisan yang terhubung

```mermaid
flowchart TD
  P[Pedoman: proses, tahap, aktor, keluaran] --> L[Relasi tahap dan indikator]
  X[Excel: indikator, kriteria, rubrik] --> L
  L --> K[Katalog berversi dan keputusan aturan]
  K --> T[Penugasan, objek, kejadian, kewajiban]
  O[Data sekarang: OPD, kegiatan, paket, LHP] --> T
  T --> R[Realisasi dan bukti]
  R --> V[Verifikasi dan pengesahan]
  V --> S[Snapshot skor serta laporan empat komponen]
  T --> W[Peringatan dan tindak lanjut]
```

Lapisan referensi menjelaskan apa yang seharusnya dilakukan; lapisan operasional mencatat pelaksanaan nyata; lapisan penilaian membekukan hasil yang sudah diperiksa. Data kegiatan yang sama dapat mendukung beberapa indikator melalui tautan yang dapat ditelusuri.

### 6.2 Perubahan terhadap kamus data 0.1

| Kelompok | Entitas/field usulan | Alasan |
| --- | --- | --- |
| Sumber dan keputusan | `monev_source_documents`, `monev_policy_decisions`; lokasi sumber terstruktur pada katalog/rule | Satu versi instrumen memakai PDF dan Excel; aturan yang berbeda memerlukan keputusan, alasan dan sumber persetujuan. |
| Katalog proses | `monev_processes`, `monev_process_steps`, `monev_indicator_steps` | Menyimpan 37 proses/211 tahap sebagai referensi draft dan hubungan dengan 173 indikator. Tahap tambahan tidak otomatis menambah bobot nilai. |
| Kriteria dan tenggat | Perluasan `monev_criteria`, `monev_deadline_rules` | Mendukung asal Excel/PDF, operator batas, kondisi keberlakuan, aktor dan lebih dari satu komponen. |
| Objek dan penugasan | Perluasan `monev_objects`, `monev_assignments` | Bedakan OPD pengelola, pelaksana, verifier, pihak eksternal dan OPD yang dinilai. Tambah jenis objek unit layanan, kasus dan masa jabatan bila dipakai. |
| Pelaksanaan proses | `monev_process_instances`, `monev_step_executions`, `monev_step_dependencies`, `monev_task_assignments` | Tahap pengembangan setelah pilot: pelaksanaan dan dependensi proses, termasuk tahap yang belum menjadi indikator penilaian. |
| Realisasi dan verifikasi | Gunakan `monev_occurrences`, `monev_submission_items`, `monev_reviews`, dokumen dan hasil kriteria pada rancangan awal | Menampung pengulangan, nilai terukur, tanggal aktual, revisi dan keputusan verifier. |
| Hasil dan pelaporan | Perluasan `monev_score_snapshots` dengan ringkasan empat komponen dan versi sumber | Kunci nilai, cutoff, cakupan dan asal data agar laporan historis dapat direproduksi. |

Rincian field dan integritas terdapat pada **Bagian 10 kamus data versi 0.2**. Ini rancangan logis; tidak mengharuskan seluruh tabel dibangun sekaligus. Tahap pertama dapat memakai katalog proses sebagai referensi dan mengoperasikan alur pengajuan indikator. Pengelolaan penuh seluruh tahap proses menyusul berdasarkan prioritas pilot.

### 6.3 Penanggung jawab berbeda dari role login

PDF menyebut Bupati, Sekda, Bappeda, TAPD, Inspektorat, Kepala PD, PPK, PPTK, UKPBJ, penyedia, Kepala Desa, BPD, Camat dan DPRD. Sebagian merupakan jabatan/tim/pihak luar, bukan OPD dan bukan pengguna aplikasi.

Gunakan enam role aplikasi yang ada sebagai hak akses dasar. Tambahkan mandat atau penugasan pada proses/objek: **siapa mengerjakan, siapa menelaah, siapa memverifikasi dan siapa mengesahkan**. Simpan pihak eksternal sebagai aktor referensi; akun eksternal tidak otomatis dibuat. Tanggal berlaku mandat dan bukti penunjukan diperlukan untuk pergantian pejabat.

APIP dapat menjadi pelaksana reviu dan juga pihak yang dinilai atas kewajibannya. Karena itu, label role APIP saja tidak cukup untuk menentukan apakah ia boleh memverifikasi item tertentu. Larangan memverifikasi hasil sendiri dan penugasan verifier pengganti adalah usulan tata kelola yang perlu disahkan.

Untuk kewajiban daerah/desa, `owner_opd_id` berarti OPD pengelola data dalam aplikasi; bukan pernyataan bahwa OPD tersebut menggantikan kewenangan Bupati/DPRD/Kepala Desa. OPD yang menerima kontribusi skor ditetapkan terpisah. Akses membaca bukti lintas OPD juga tidak otomatis memberi hak mengubah atau kontribusi skor.

### 6.4 Waktu dan siklus

Simpan TA yang dilaporkan, periode observasi, tanggal cutoff, tanggal dokumen, tanggal diterima, tanggal pelaksanaan dan tanggal upload sebagai konsep berbeda. Tanggal N-1 dan N+1 tetap terkait dengan TA asal. Tenggat relatif membutuhkan event yang dapat diverifikasi; hari kerja membutuhkan kalender yang diberi versi.

RPJMD/Renstra adalah dokumen lima tahunan (PDF 10 dan 13), sehingga pelaksanaan proses perlu dapat dikaitkan dengan masa jabatan/periode perencanaan. Laporan tahunan dapat merujuk hasil yang sama tanpa menciptakan kewajiban penyusunan baru setiap tahun. Inventarisasi BMD minimal sekali dalam lima tahun (PDF 97) juga tidak boleh otomatis dibuat sebagai kewajiban tahunan. Adapun opname semesteran dalam kelompok SPIP Excel merupakan konteks lain yang perlu ditetapkan cakupannya.

Dependensi seperti “setelah persetujuan” berbeda dari deadline numerik. Sistem menyimpan hubungan prasyarat dan status pemenuhannya. “Segera”, “awal tahun”, “sesuai jadwal” dan “berkala” tidak diubah menjadi tanggal fiktif. Keputusan kalender harus mencakup arti minggu ke-n, akhir bulan, hari pertama perhitungan dan penanganan hari libur.

### 6.5 Bukti, baseline dan pengukuran

Pedoman meminta indikator output, outcome, waktu, biaya, mutu dan baseline sebelum pekerjaan dimulai (PDF 64–67 / cetak 61–64). Usulan tahap awal: tautkan dokumen baseline yang diverifikasi dan simpan hasil pengukuran bertipe dengan satuan. Jika analitik numerik dibutuhkan, tambahkan tabel pengukuran kegiatan tersendiri pada tahap berikutnya; histori JSON generik tidak menjadi sumber resmi secara otomatis.

Satu dokumen dapat mendukung beberapa indikator. Simpan versi file, pemilik, hubungan ke kriteria, dan hasil pemeriksaan terpisah. Bukti kegiatan/LHP yang sudah ada dapat dirujuk setelah pemeriksaan akses dan versi; jangan melonggarkan constraint `evidence` lama agar menampung seluruh dokumen tanpa pemilik yang jelas.

Untuk data ASN, pengaduan dan wajib pajak, tahap awal cukup menyimpan rekap/hasil verifikasi yang diperlukan serta referensi ke sumber. KSKK tidak otomatis harus menggandakan seluruh basis data transaksi layanan, kepegawaian, aset atau pajak. Integrasi SIPD, SiRUP/SPSE dan sistem sektoral memerlukan akses dan spesifikasi tersendiri; PDF tidak menyediakan API tersebut.

## 7. Kebijakan nilai dan laporan

**Yang diperjelas pedoman:** empat komponen laporan; tugas Tim Pengendali; konteks aktor; proses lintas OPD; rantai dokumen; dan tenggat LHP 10 hari kerja untuk rencana aksi, 30 hari untuk administrasi, serta 60 hari untuk penyetoran, sejak diterima (PDF 112–114).

**Yang tetap belum final:** bobot dua aspek, penggabungan empat komponen menjadi satu indeks, metode indikator/dimensi setara, toleransi tujuh hari kalender/kerja, rubrik “sebagian”, N/A, belum jatuh tempo, pengulangan, dan perbandingan OPD dengan cakupan berbeda. Angka 30/60 hari pada pedoman LHP tidak disebut sebagai hari kerja; jenis hari dan kebijakan penghitungan tetap harus dicatat secara eksplisit, tidak disamakan dengan aturan 10 hari kerja.

Rekomendasi versi 0.2: **jangan menetapkan metode agregasi A sebagai default produksi lebih dahulu**. Tampilkan simulasi A dan B untuk pembahasan. Simpan keputusan resmi pada versi kebijakan; bobot 50:50 hanya contoh simulasi. Penilaian resmi untuk cakupan yang belum diputuskan diblokir, sementara pengisian draft dan pengumpulan bukti tetap dapat berjalan.

Laporan yang disahkan sebaiknya memuat: OPD/objek, TA dan periode, cutoff, versi sumber/kebijakan, realisasi anggaran/fisik, skor dua aspek dan per dimensi, cakupan indikator, pengecualian, kekurangan, rekomendasi, serta riwayat pengajuan dan pengesahan. Ringkasan operasional ikut dibekukan bersama sumber perhitungan dan waktu pengambilannya.

Hindari lingkaran penilaian: indikator laporan KSKK dapat mengukur ketepatan pengiriman dan kelengkapan isi laporan, tetapi nilainya tidak disyaratkan oleh nilai final dari laporan yang sama. Penghargaan/sanksi yang terjadi setelah evaluasi dicatat pada tahap keputusan atau siklus evaluasi berikutnya sesuai kebijakan cutoff, sehingga tidak menghambat penerbitan hasil yang menjadi dasar keputusan itu sendiri.

## 8. Contoh alur untuk menguji rancangan

### A. LHP diterima OPD

1. Catat objek LHP, tanggal terbit dan event penerimaan per OPD dengan bukti tanda terima.
2. Bentuk kewajiban rencana aksi 10 hari kerja. Bentuk kewajiban administrasi 30 hari dan/atau setoran 60 hari hanya sesuai jenis temuan yang berlaku.
3. Tautkan rencana, PIC, bukti penyelesaian dan pelaporan ke Inspektorat/BPK. Review dilakukan pada kewajiban masing-masing.
4. Status satu temuan tidak menutup otomatis semua kewajiban LHP. Jika satu LHP memuat banyak temuan, fase lanjutan memisahkan dokumen pemeriksaan, temuan dan rekomendasi; record `lhp` lama dipetakan terlebih dahulu.

### B. Pelaporan keuangan TA 2026

Penutupan buku OPD paling lambat 10 Januari 2027, rekonsiliasi 20 Januari 2027 dan laporan keuangan OPD 28 Februari 2027 tetap masuk siklus TA 2026 (PDF 123/cetak 120). Badan Keuangan mengonsolidasikan LKPD setelah menerima masukan OPD. Dokumen OPD dan dokumen daerah terhubung, tetapi tanggung jawab serta kontribusi skornya tetap dibedakan.

### C. Pengaduan pelayanan

Simpan kanal/unit dan waktu kasus diterima, respons awal, tindak lanjut serta penyelesaian. Karena P01 belum diputuskan, sistem dapat merekam kasus dan bukti, tetapi belum memberi skor resmi “tepat waktu” berdasarkan operator batas yang masih berbeda. Setelah keputusan terbit, aturan diberi versi dan diterapkan pada cakupan berlaku yang ditetapkan.

## 9. Urutan implementasi yang realistis

| Tahap | Hasil yang dituju | Syarat selesai |
| --- | --- | --- |
| 0 — Penetapan acuan | Katalog sumber, pemetaan, daftar konflik dan matriks kewenangan | Tim Pengendali/pemilik proses menyetujui cakupan pilot dan aturan yang dipakai. P01–P15 memiliki status serta pemilik keputusan. |
| 1 — Inti Monev | Katalog berversi, objek/penugasan, kejadian/tenggat, form realisasi, bukti privat, review dan snapshot | Pilot dapat diselesaikan dari pengisian sampai hasil terverifikasi dengan kontrol akses. Aturan yang belum final tidak menghasilkan skor resmi. |
| 2 — Hubungan modul lama | Tautan kegiatan/paket/LHP, pengingat indikator, laporan empat komponen, pemetaan submenu | Pengguna tidak perlu menginput bukti yang sama berulang; data asal dan snapshot dapat ditelusuri. |
| 3 — Alur proses lengkap | Pelaksanaan 211 tahap yang relevan, dependensi, mandat lintas pihak, baseline/pengukuran | Tahap di luar indikator dapat dipantau tanpa mengubah penyebut nilai secara otomatis. |
| 4 — Integrasi dan analitik | Impor, koneksi sistem sektoral, tren yang dapat direproduksi | Sumber/API/izin tersedia, pemetaan diuji, dan indikator historis tidak berubah karena pembaruan data terbaru. |

Pilot disarankan pada rantai **Renja/RKPD**, **satu paket PBJ**, dan **satu LHP** karena menguji lintas penanggung jawab, banyak tenggat, bukti dan pengulangan. Setelah itu perluas uji ke layanan, ASN, BMD, PAD, SPIP dan pelaporan agar semua dimensi terwakili sebelum penerapan penuh.

Migrasi bersifat aditif: master dan data operasional tetap dipakai; tabel penilaian diperkenalkan melalui staging dan migrasi baru. Isi `section_rows` dipetakan dengan preview, pemilik data dan asal sumber, bukan langsung dikonversi menjadi skor. Peringkat lama tidak dicampur ke tren resmi metode baru. Pengembalian fitur dilakukan dengan menonaktifkan fitur baru, bukan menghapus data pengguna.

## 10. Kebutuhan tambahan dan kriteria penerimaan PRD

| ID | Kebutuhan / skenario | Hasil yang dapat diperiksa |
| --- | --- | --- |
| PT01 | Katalog dua sumber | 37 proses, 211 tahap dan 173 indikator tersimpan sebagai draft; hubungan sumber dan status review dapat ditelusuri. |
| PT02 | Indikator gabungan | Input dan lock Pokir menyimpan dua tanggal, aktor dan bukti; tetap satu indikator saat agregasi yang disahkan. |
| PT03 | Konflik P01/P03/P07 | Admin melihat kedua sumber dan keputusan; sistem tidak memilih aturan berdasarkan file terakhir diimpor. |
| PT04 | SPIP | 18 indikator mempertahankan sumber Excel; tidak mendapat label dikonfirmasi rinci oleh pedoman. |
| PT05 | Selesai terlambat, fisik 100% | Skor kecepatan memakai tanggal terverifikasi, tidak menjadi 100 karena progres penuh. |
| PT06 | LHP | Penerimaan membentuk kewajiban berbeda untuk rencana aksi/administrasi/setoran; kalender kerja hanya diterapkan sesuai rule. |
| PT07 | N-1, N+1 dan lima tahunan | TA pelaporan tetap benar; proses RPJMD yang sama tidak dibuat ulang untuk setiap laporan tahunan. |
| PT08 | Delegasi dan lintas OPD | Hak baca tidak memberi hak ubah/skor; mandat aktor dipisahkan dari OPD pengelola dan OPD yang dinilai. |
| PT09 | Cutoff laporan | Pengukuran triwulan tidak hanya dipilih dari bulan deadline. Perubahan data berikutnya tidak mengubah laporan disahkan. |
| PT10 | Dokumen bersama | Dokumen yang sama dapat mendukung dua item tanpa menduplikasi file/transaksi; setiap item tetap direview. |
| PT11 | Tahap tanpa indikator | Dapat dipantau sebagai pekerjaan; penambahannya tidak mengubah denominator skor. |
| PT12 | Keputusan setelah evaluasi | Penghargaan/sanksi tidak dijatuhkan otomatis dan tidak menjadi prasyarat sirkular penerbitan evaluasi yang mendasarinya. |
| PT13 | Regresi aplikasi | Login, kegiatan, PBJ, LHP, unggah bukti lama dan submenu tetap berfungsi setelah migrasi. |

Kriteria ini melengkapi AT01–AT22 dalam analisis Excel. Target performa perlu ditetapkan setelah jumlah OPD, objek, kasus, pengulangan dan file produksi diketahui; jumlah menu tidak dipakai sebagai ukuran kapasitas.

## 11. Keputusan yang dibawa ke pembahasan PRD

| Keputusan | Pemilik yang disarankan | Bahan yang sudah tersedia |
| --- | --- | --- |
| Dokumen acuan final, versi dan rujukan hukum | Pemilik kebijakan/Tim Pengendali bersama unit hukum | Dua sumber asli, hash dan lokasi temuan P01–P15. |
| Tahap yang dipantau versus indikator yang dinilai | Tim Pengendali bersama OPD pengampu | Peta 37 proses dan pemetaan 173 indikator; 33 tahap tanpa pasangan langsung. |
| Aturan waktu yang bertentangan/ambigu | OPD pemilik proses bersama Tim Pengendali | Register P01–P09 dan P14–P15. |
| Cakupan rinci SPIP | Inspektorat dan pemilik instrumen | 18 baris Excel dan dukungan umum PDF; belum ada sumber rinci yang menyamakan keduanya. |
| Penanggung jawab, pengisi, verifier, pengesah | Tim Pengendali dan pimpinan terkait | Aktor dalam tabel pedoman serta batas enam role aplikasi saat ini. |
| Rubrik, agregasi dan publikasi hasil | Tim Pengendali/pejabat yang diberi mandat | Perbandingan metode A/B pada analisis Excel dan penjelasan empat komponen pada PDF 118. |
| Scope pilot dan akses data/bukti | Pemilik produk dan OPD pilot | Tiga alur contoh, rancangan data dan PT01–PT13. |

Keputusan teknis yang sudah cukup jelas untuk acuan PRD adalah memakai kembali Supabase dan data operasional, menambah katalog proses–indikator berversi, memisahkan pelaksanaan dari penilaian, serta membangun pengajuan/review/snapshot. Keputusan angka penilaian, jadwal yang berbeda, dan kewenangan pengesahan tetap dicatat sebagai keputusan bisnis sebelum fitur terkait dipakai untuk hasil resmi.

## 12. Berkas pendukung dan revisi analisis

- [Kamus data usulan versi 0.2](kamus-data-usulan.md), terutama Bagian 10: perluasan berdasarkan pedoman.
- [Analisis Excel versi 0.2](analisis-instrumen-monev-kskk.md): rubrik, contoh perhitungan, rancangan awal dan kriteria penerimaan dasar.
- [Peta proses pedoman](peta-proses-pedoman.csv): 37 proses, jumlah tahap, halaman dan nomor tahap yang belum dipetakan.
- [Pemetaan pedoman–Excel](pemetaan-pedoman-excel.csv): 173 indikator dengan lokasi kedua sumber dan catatan review.
- [Relasi indikator–tahapan](relasi-indikator-tahapan.csv): 178 pasangan langsung untuk penyiapan tabel relasi.
- [Katalog Excel asli hasil ekstraksi](katalog-indikator.json): tetap mempertahankan teks sumber, termasuk isian yang kosong dan nomor yang tidak konsisten.

Perubahan pokok dari versi 0.1: menambah lapisan proses pedoman; memperjelas empat komponen laporan dan mandat; menandai SPIP yang belum terkonfirmasi rinci; menambahkan register konflik antar-sumber; memperluas model periode dan dependensi; serta menahan pemilihan metode agregasi sampai ada keputusan. Rujukan SLA pengaduan pada analisis lama dikoreksi dari **F20 menjadi C20** sesuai isi workbook.
