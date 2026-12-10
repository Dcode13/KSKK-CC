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

## Menyiapkan proyek Supabase

1. Buat proyek Supabase PostgreSQL.
2. Jalankan dua file berikut secara berurutan melalui **SQL Editor**:
   - `supabase/migrations/202612100001_kskk_backend.sql`
   - `supabase/migrations/202612100002_section_catalog.sql`
3. Untuk lingkungan demonstrasi, jalankan `supabase/seed.sql` setelah kedua migrasi. Ini opsional; data contoh tidak dimasukkan otomatis ke proyek hosted.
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

`opdId` wajib merujuk pada OPD yang sudah ada. Jika tidak memakai seed, masukkan master OPD terlebih dahulu, misalnya:

```sql
insert into public.opd (id, name, short, head, budget)
values ('pupr', 'Dinas Pekerjaan Umum dan Penataan Ruang', 'Dinas PUPR', '', 0);
```

Gunakan SQL Editor untuk mengganti role, OPD, atau status aktivasi. Pengguna hanya dapat mengganti nama profil sendiri dari aplikasi. Akun baru selalu **nonaktif**; metadata yang dikirim saat pendaftaran tidak dapat memberikan hak administrator.

## Hak akses

| Role | Akses |
| --- | --- |
| Admin KSKK | Seluruh OPD dan data operasional, master OPD, pengaturan, dan audit log |
| Tim Pengendali KSKK | Seluruh OPD; mengubah kegiatan, milestone, warning, pengadaan, submenu operasional; menindaklanjuti LHP |
| Pimpinan Daerah | Membaca data seluruh OPD; tidak mengubah data operasional |
| Kepala OPD / Operator OPD | Membaca dan mengubah data operasional OPD sendiri; menindaklanjuti LHP sendiri |
| Inspektorat/APIP | Membaca data seluruh OPD dan audit log; mengelola temuan/LHP dan submenu APIP |

Hanya Admin/APIP yang dapat membuat, mengubah substansi, menghapus, atau menyatakan temuan LHP selesai. Pengaturan daerah dan bobot scorecard hanya dapat diubah Admin. Status notifikasi dibaca disimpan terpisah untuk setiap pengguna.

Aturan ini diterapkan oleh **Row Level Security PostgreSQL**, termasuk permintaan langsung ke Supabase Data API. Aplikasi browser tidak memegang kredensial istimewa. Halaman Next.js memuat antarmuka; seluruh pembacaan dan penulisan data dilindungi oleh Auth dan RLS.

## Data, API, dan penyimpanan

| Tabel | Fungsi |
| --- | --- |
| `opd`, `profiles` | Master OPD dan hak akses pengguna yang terhubung ke `auth.users` |
| `activities`, `milestones` | ROK, anggaran, progres fisik/keuangan, milestone, kendala, dan riwayat |
| `warnings`, `procurement`, `lhp` | Early warning, tahapan pengadaan, temuan dan tindak lanjut |
| `section_definitions`, `section_rows` | Katalog 77 submenu dan baris data masing-masing submenu |
| `settings` | Identitas daerah, tahun anggaran, bobot scorecard |
| `notifications`, `notification_reads` | Notifikasi dan status dibaca per akun |
| `evidence` | Metadata evidence yang merujuk pada kegiatan atau LHP |
| `audit_logs` | Catatan perubahan dengan identitas pelaku, waktu, dan nilai sebelum/sesudah |

Supabase menyediakan REST API `/rest/v1/<tabel>`. Aplikasi menggunakan SDK pada `src/lib/supabase/repository.ts` dan RPC `kskk_apply_changes` untuk menyimpan perubahan secara atomik. RPC berjalan sebagai pengguna pemanggil sehingga RLS tetap berlaku. Kolom `version` mendeteksi konflik penyimpanan; bila konflik terjadi, muat ulang data sebelum mencoba lagi. Penulisan, validasi rentang persentase/tanggal/anggaran, dan audit berada di database.

Bucket privat `kskk-evidence` menerima PDF, JPG, PNG, DOCX, XLSX berukuran maksimal 10 MB. File hanya dapat diunggah/dihapus oleh pengguna yang dapat mengubah induknya. Unduhan memakai URL bertanda tangan yang berlaku 60 detik. Upload gagal membersihkan metadata; bila pembersihan ikut gagal, aplikasi meminta pengguna memuat ulang dan menghapus metadata tersebut.

Dashboard dan scorecard dihitung dari kegiatan tahun anggaran aktif yang dapat dibaca pengguna. Anggaran menggunakan rata-rata tertimbang pagu; fisik menggunakan rata-rata per kegiatan; kepatuhan waktu menghitung kegiatan selesai atau belum melewati deadline; kepatuhan evidence menghitung kegiatan yang memiliki berkas. Grafik menampilkan realisasi terkini per OPD. Definisi kepatuhan evidence ini belum merupakan proses verifikasi isi dokumen.

Submenu menyimpan data umum secara terpisah dari tabel kegiatan/PBJ/LHP. Baris pada submenu seperti manajemen pengguna tidak mengubah akun Auth atau hak akses `profiles`. Laporan CSV mengikuti data dan filter; ekspor PDF tetap menggunakan dialog cetak browser. Data diperbarui setelah penyimpanan dan melalui tombol **Muat ulang**; langganan realtime lintas pengguna belum diaktifkan.

## Pengembangan lokal

Supabase CLI lokal membutuhkan Docker:

```bash
npx supabase start
```

Salin URL dan publishable/anon key lokal ke `.env.local`. `supabase/config.toml` mengaktifkan migrasi dan seed untuk lingkungan lokal. Untuk membangun ulang database **lokal** beserta data contoh, gunakan `npx supabase db reset` (menghapus isi database lokal).

Data contoh memuat 8 OPD, 156 kegiatan, 468 milestone, serta 308 baris untuk 77 submenu. Tidak ada akun/password contoh. Generator seed dapat dijalankan kembali bila fixture JSON berubah:

```bash
npm run db:seed:generate
```

## Pemeriksaan

```bash
npm test
npm run check
npm start
```

`npm run check` menjalankan lint, TypeScript, pengujian, dan build produksi. Pengujian menjalankan migrasi asli di PostgreSQL embedded (PGlite), dengan fixture untuk skema milik Supabase (`auth` dan `storage`). Cakupannya mencakup isolasi OPD, penolakan eskalasi role, constraint, transaksi atomik, konflik versi, akses evidence, notifikasi per akun, dan audit.

Pengujian antarmuka dengan Chromium tersedia terpisah:

```bash
npx playwright install chromium
npm run test:ui
```

Pengujian browser memeriksa login gagal/berhasil, penyimpanan ROK dan pemuatan ulang, respons penolakan database, update progres, upload evidence, serta penyimpanan submenu. Respons HTTP Supabase disimulasikan khusus untuk pengujian; tidak ada proyek hosted yang diubah.

Pengujian lokal tersebut tidak menjalankan layanan HTTP Supabase Auth/Storage. Login, upload, dan unduhan end-to-end ke proyek hosted perlu diperiksa setelah URL/key proyek diisi dan migrasi diterapkan.

## Struktur

```text
src/app/                       Rute, layout, stylesheet
src/components/sites/kskk/      UI dan store terintegrasi Supabase
src/lib/supabase/               Client, model data, repository database/storage
supabase/migrations/           Skema PostgreSQL, RLS, RPC, katalog submenu
supabase/seed.sql              Data demonstrasi opsional
scripts/generate-seed.mjs       Generator seed dan katalog dari fixture
tests/                         Pengujian SQL dan repository
e2e/                           Pengujian alur browser
public/sites/kskk/              Aset visual
```

Referensi implementasi: [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control).
