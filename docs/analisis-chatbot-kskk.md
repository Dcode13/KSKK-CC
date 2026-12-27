# Chatbot KSKK lokal

Setelah masuk, tekan ikon di kanan bawah untuk menanyakan menu, alur unggah, format berkas, revisi, verifikasi, atau penilaian. Bot juga bisa mencari langkah instrumen berdasarkan nama lengkap atau kode. Semua pertanyaan diproses di peramban.

## Bantuan Perencanaan dan Data

Di desktop, buka **Perencanaan dan Data** dari menu samping. Chatbot langsung menawarkan pertanyaan sesuai peran. Tekan **Esc** untuk menutup chat dan tetap melihat submenu. Di ponsel, ketik pertanyaan di bawah nama menu atau tekan **Tanya Chatbot KSKK** untuk melihat contoh pertanyaan.

Saat sebuah submenu terbuka, prompt mengikuti submenu itu. Misalnya, halaman Renja PD menampilkan “Ada pertanyaan tentang Renja PD?” dengan contoh pertanyaan tentang Renja.

| Yang ditanyakan | Contoh | Sumber jawaban |
| --- | --- | --- |
| Penanggung jawab | Siapa yang tanda tangan SK Tim Renja? | Kolom penanggung jawab pedoman dan pelaksana tiap tahap |
| Tenggat | Kapan Musrenbang? | Batas waktu instrumen. N-1 dijelaskan memakai tahun kerja di Pengaturan |
| Bukti dan target | Bukti apa saja untuk Pokir? | Kolom bukti dan target instrumen |
| Urutan | Setelah Rancangan Awal Renja apa? | Urutan langkah pedoman |
| Istilah dan perbedaan | Apa itu RKPDes? Beda RKPD dan Renja? | Penjelasan singkat di `chatbot-instrument.ts` |
| Tugas akun | Apa tugas saya di menu ini? | Penyusun, verifikator, dan penetap tahapan |
| Rujukan | Dasar hukum Renja? | Halaman pedoman. Nomor peraturan belum tercatat di aplikasi |

Setelah sebuah langkah dibahas, pertanyaan singkat seperti “Kapan tenggatnya?” merujuk ke langkah itu. Dokumen yang tidak ada di menu akun tetap dijelaskan, tetapi tanpa tautan. Data yang kosong ditulis “Perlu konfirmasi”.

Pilih **Apa saja submenu di sini?** untuk melihat halaman yang tersedia bagi akun Anda. Setelah membahas dokumen, tanyakan “Kapan tenggatnya?” atau “Apa saja buktinya?” untuk melihat rincian setiap langkah yang aktif. Tenggat mengikuti keterangan instrumen. Buka tautan halaman untuk melihat tanggal sesuai periode kerja.

## Rekomendasi untuk semua menu dan submenu

Setiap menu dan submenu akun punya rekomendasi pertanyaan. Ada dua cara membukanya:

1. Buka sebuah halaman atau klik menunya, lalu tekan ikon chatbot. Rekomendasi mengikuti halaman atau menu itu.
2. Tekan **Menu apa saja?**, pilih menu, pilih submenu, lalu pilih pertanyaan.

| Jenis halaman | Rekomendasi |
| --- | --- |
| 36 kelompok instrumen | Pengertian, tahapan, penanggung jawab, tenggat, dan bukti. Pemeriksa juga mendapat cara memeriksa dan memberi nilai. |
| Halaman data, misalnya RUP atau TGR | Fungsi, kolom data, cara menambah, mencari, dan mengekspor. Cara menambah hanya direkomendasikan untuk akun yang boleh mengubah data. |
| Halaman lain, misalnya Kotak Masuk atau Laporan | Fungsi, cara menggunakan, dan pertanyaan khusus halaman itu |

Hanya **Perencanaan dan Data** yang membuka chat otomatis di desktop. Di ponsel, kolom tanya tersedia di setiap menu yang dibuka.

## Contoh penggunaan

| Pertanyaan | Bantuan yang diberikan |
| --- | --- |
| Di mana menu Data Induk? | Menampilkan submenunya untuk administrator. Jika menu tidak tersedia, pengguna diarahkan untuk memeriksa penugasan akun. |
| Gimana cara upload Renja? | Menjelaskan alur unggah PDF dan mengarahkan ke Dokumen Perencanaan bila tersedia. |
| Kalau Word bisa? | Setelah membahas Renja, bot menjelaskan cara menyimpan Word sebagai PDF. |
| bagiaimana car a uplot renstra pd | Menampilkan “Bagaimana cara mengunggah Renstra PD?” dan “Tujuan Anda: mengunggah Renstra PD”, lalu memberi langkah unggah di Dokumen RPJMD & Renstra sesuai peran. |
| sya mw masukin file renstra gmn ya | Mengenali singkatan dan bahasa sehari-hari, lalu memberi langkah unggah Renstra PD. |
| cara uplot kontrak | Membuka halaman Kontrak bila tersedia di menu akun. Jika tidak, bot menyatakan belum yakin dan menawarkan pertanyaan terdekat. |
| cara uplot ren pd | Meminta pengguna memilih Renja PD atau Renstra PD sebelum menampilkan panduan. |
| Bagaimana cara mengunggah bukti kegiatan? | Menunjukkan jalur Pemantauan Kegiatan → Detail → Bukti Dukung. |
| Apa bukti untuk D04.01.01? | Menampilkan bukti, batas waktu, dan target pada kelompok yang terlihat oleh akun. |
| Cara upload di halaman ini? | Mengikuti halaman aktif. Pada Pemantauan Kegiatan, bot menunjukkan tab Bukti Dukung. |
| Cara memeriksa unggahan PD? | Untuk pemeriksa, menunjukkan filter, tombol Buka atau Unduh, dan cara memeriksa catatan. |

## Cara kerja

- Sebelum menjawab, bot memeriksa ejaan lalu menentukan tujuan. Hasilnya tampil di atas jawaban sebagai “Saya baca sebagai …” dan “Tujuan Anda: …”. Pesan asli tetap terlihat.
- Ejaan diperiksa untuk seluruh potongan kalimat, bukan kata demi kata. Bot memilih susunan kata dengan kesalahan paling sedikit, termasuk spasi yang hilang atau berlebih. Kosakatanya berasal dari contoh pertanyaan dan menu akun.
- Jika petunjuknya hanya berupa kata hasil koreksi di antara kata yang tidak dikenal, bot menyatakan belum yakin dan menawarkan pertanyaan terdekat. Kesalahan ejaan yang berat masih bisa salah terbaca, jadi periksa baris tujuan.
- Tahap memahami ditampilkan sekitar 0,7 detik (`thinkingTime` di panel chat) agar terbaca. Pemeriksaannya sendiri selesai jauh lebih cepat.
- [Model lokal](../src/lib/kskk/chatbot-model.ts) mengklasifikasikan pertanyaan memakai tiga tetangga terdekat (k-NN), bobot TF-IDF, dan kemiripan kosinus. Contoh pertanyaan, padanan istilah, dan potongan tiga huruf membantu mengenali variasi ejaan. Model dibentuk saat pertanyaan pertama diajukan. Tidak diperlukan instalasi server AI, kunci API, atau unduhan model.
- [Penyusun jawaban](../src/components/sites/kskk/chatbot-help.ts) menggunakan contoh panduan, katalog instrumen, langkah aktif, jumlah tindakan, serta menu dan pintasan peran yang sudah dimuat aplikasi. Jawaban dibatasi pada topik KSKK yang tersedia. Jika pertanyaan tidak dikenali, sebutkan nama menu, jenis berkas, atau kode langkah.
- [Panel chat](../src/components/sites/kskk/chatbot.tsx) menyimpan hingga 20 pasang tanya jawab di memori selama berpindah halaman. Tekan **Mulai percakapan baru** untuk mengosongkannya. Riwayat terhapus saat halaman dimuat ulang, keluar, atau akun berganti.
- Bot hanya memberi petunjuk dan tautan. Pengguna sendiri yang memilih berkas dan melakukan tindakan di formulir. Login, pembacaan data aplikasi, dan unggah tetap membutuhkan koneksi KSKK.

## Memperbarui panduan

Nama halaman dan akses menu mengikuti aplikasi. Bila urutan pengisian atau nama tombol berubah, sesuaikan langkah di `chatbot-help.ts` atau `chatbot-pages.ts`. Keterangan kelompok instrumen dan istilah ada di `chatbot-instrument.ts`. Untuk pertanyaan yang sering disalahartikan, tambahkan contoh singkat pada topik terkait di `chatbot-model.ts` dan kasus uji di [tes chatbot](../tests/chatbot.test.ts). Percakapan pengguna tidak dipakai untuk melatih model.

Jalankan `npm test` untuk memeriksa jawaban dan tautan tiap peran. Jalankan `npm run test:ui -- e2e/workspace.spec.ts` untuk memeriksa percakapan saat jaringan dimatikan setelah halaman dimuat, navigasi, dan tampilan ponsel.

## Hasil pemeriksaan Login cepat

Pada 27 Desember 2026, seluruh **59 akun tes** berhasil masuk ke [KSKK Command Center](https://kskkcommandcenter.vercel.app/login). Pemeriksaan mencakup peran yang tampil, halaman awal, menu, dan kartu dasbor. Setiap sesi diakhiri melalui tombol Keluar. Pemeriksaan ini tidak mencakup uji seluruh izin basis data atau pengiriman dokumen.

Sebanyak 50 akun membuka dasbor. Sembilan pemeriksa langsung membuka instrumen dimensi masing-masing. Perbedaan ini menentukan sumber jawaban dan tautan yang berguna bagi pengguna.

| Peran | Akun | Temuan di aplikasi | Contoh kebutuhan lanjutan |
| --- | ---: | --- | --- |
| Administrator Sistem | 1 | Peringatan kritis, laporan PD, peringkat dan pengaturan | PD mana yang memiliki peringatan terlambat? |
| Bupati | 1 | Keputusan yang menunggu, pembaruan PD dan peringkat | Dokumen apa yang menunggu keputusan saya? |
| Sekretaris Daerah | 1 | Tahapan Renja, laporan dan peringkat | PD mana yang masih tertahan di tahap Renja? |
| Bapperida | 1 | Tahapan Renja PD dan RKPD | Tahap mana yang menunggu verifikasi? |
| Badan Keuangan / TAPD | 1 | Penganggaran serta realisasi anggaran dan fisik | Di PD mana selisih realisasi fisik dan anggaran paling besar? |
| Inspektorat / APIP | 1 | Tindak lanjut LHP dan peringatan kritis | Temuan mana yang mendekati tenggat tindak lanjut? |
| Kepala PD | 22 | Tindakan menunggu, laporan KSKK PD dan Renja | Laporan PD saya sudah dikirim untuk periode ini? |
| Operator PD | 22 | Tahapan Renja, tugas dan peringatan terlambat | Dokumen apa yang harus saya lengkapi agar tahapan berikutnya terbuka? |
| Pemeriksa D01–D09 | 9 | Satu dimensi per akun, dengan akses ke Kotak Masuk, Unggahan dan Penilaian | Bukti PD mana yang menunggu pemeriksaan pada dimensi saya? |

Contoh kebutuhan lanjutan di atas merupakan hasil analisis peran. Kemampuan menghitung atau meringkas data operasional lintas PD belum tersedia di chatbot lokal.

Kepala dan operator sama-sama melihat 17 butir menu utama. Gunakan peran dari profil yang terverifikasi untuk membedakan kewenangan keduanya. Untuk pemeriksa, batasi pencarian dan tautan ke dimensi penugasan. Contohnya, D03 membuka Persiapan Administrasi Kegiatan, sedangkan D09 membuka Pelaporan & Evaluasi KSKK.
