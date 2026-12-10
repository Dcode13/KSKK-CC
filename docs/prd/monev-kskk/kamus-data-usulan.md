# Kamus Data Usulan Modul Monev KSKK

**Versi 0.2 — 10 Desember 2026.** Lampiran teknis untuk [analisis PRD](analisis-instrumen-monev-kskk.md) dan [analisis pedoman](analisis-pedoman-dan-kesiapan-proyek.md). Ini rancangan logis, bukan migrasi SQL yang sudah dijalankan. Nama, tipe dan batas integritas perlu diturunkan menjadi migrasi setelah aturan bisnis disahkan. Bagian 10 melengkapi dan, untuk field yang sama, memperbarui rancangan awal Bagian 1–9.

## 1. Konvensi

- Tabel baru memakai awalan `monev_`; primary key `id uuid`. FK ke `opd.id`, `activities.id`, `procurement.id`, `lhp.id` dan `evidence.id` bertipe **text**; FK pengguna ke `profiles.id` bertipe uuid. Jangan mengubah tipe ID lama secara sepihak.
- Kolom operasional umum: `created_at timestamptz`, `created_by uuid`, `updated_at timestamptz`, `updated_by uuid`, `lock_version integer`. Record append-only cukup memakai metadata penciptaan dan tidak dapat diubah setelah final.
- Tanggal kewajiban dan realisasi menggunakan `date`; waktu audit menggunakan `timestamptz`. Zona pelaporan Asia/Makassar.
- Semua nilai teks sumber disimpan tanpa normalisasi destruktif. Angka urut sumber adalah text untuk mempertahankan spasi/duplikasi; kode usulan bukan nomor resmi sumber.
- Numeric digunakan untuk skor dan ukuran; nilai kosong = `NULL`. Jangan memakai float untuk keputusan batas kategori. Tipe nilai, panjang teks dan batas upload harus divalidasi server.
- `jsonb` hanya untuk konfigurasi bertipe, payload impor dan snapshot immutable; relasi inti memakai FK. Struktur JSON mempunyai `schema_version` dan validator.
- Katalog aktif dan referensi yang sudah dipakai laporan tidak dihapus cascade. Gunakan arsip/status dan `ON DELETE RESTRICT`. Draft yang benar-benar tidak dipakai dapat dibersihkan melalui prosedur terkontrol.
- Field berlabel “wajib saat aktif/final” boleh kosong selama tahap draft, tetapi aktivasi/pengesahan menolaknya jika belum lengkap.

## 2. Katalog dan kebijakan

### monev_instrument_versions

Satu versi utuh instrumen beserta aturan skornya. Berlaku untuk satu atau lebih siklus; tidak berubah setelah aktif.

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, code, version_no | uuid, text, integer | PK; UNIQUE(code, version_no). |
| title, source_filename, source_sha256 | text | Nama sumber dan SHA-256 64 karakter; metadata file bukan identitas pengguna. |
| source_document_path | text nullable | Arsip sumber pada penyimpanan terkontrol jika disediakan. |
| legal_reference, legal_status | text, enum | Nomor/tahun regulasi; `draft` atau `verified`; tidak mengisi placeholder sebagai nomor resmi. |
| status | enum | `draft`, `active`, `retired`. |
| scoring_policy | jsonb | Versi rubrik: bobot 2 aspek, metode agregasi, jenis hari keterlambatan, aturan kosong/N/A, agregasi komponen/pengulangan, batas kategori dan pembulatan. |
| policy_approved_by, policy_approved_at | uuid FK, timestamptz | Wajib saat aktif; seluruh keputusan substansial harus tercatat. |
| effective_from, effective_until | date, date nullable | Rentang berlaku; tidak mengganti versi pada laporan lama secara retroaktif. |

Contoh struktur kebijakan untuk **simulasi, bukan default produksi**: `speed_weight=50`, `accuracy_weight=50`, `aggregation_method=equal_indicators`, `late_day_basis=calendar`, `component_speed_method=minimum`, `instance_method=mean`, kategori 85/70/55/40. Metode `equal_dimensions` juga harus dibandingkan; pedoman belum menyelesaikan pilihan tersebut. Jumlah dua bobot harus 100; kategori harus berurutan dan mencakup 0–100. Jangan memakai `settings.weights` empat elemen milik dashboard lama.

### monev_dimensions

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, instrument_version_id | uuid, uuid FK | FK versi wajib. |
| code, name, sort_order | text, text, integer | UNIQUE(instrument_version_id, code); urutan awal 1–9. |
| source_sheet | text | Nama sheet asli, termasuk tanda baca. |

### monev_indicator_groups

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, dimension_id | uuid, uuid FK | Satu dimensi mempunyai beberapa kelompok. |
| code, name, sort_order | text, text, integer | UNIQUE(dimension_id, code); kode internal membedakan kelompok B yang berulang. |
| source_label, source_row | text, integer | Gabungkan A12/B12 Dimensi 8 sebagai label sumber SPIP; lokasi asli tetap tercatat. |

### monev_indicators

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, instrument_version_id, group_id | uuid, uuid FK, uuid FK | Grup harus berasal dari versi yang sama. |
| code, stable_key, sort_order | text, text, integer | UNIQUE(instrument_version_id, code); stable_key untuk pemetaan antarversi setelah ditinjau. |
| title, variable_text | text | Berasal dari B/C; wajib. |
| evidence_requirement_text | text | Isi D. |
| deadline_text, accuracy_target_text | text nullable | Isi E/F; baris Penganggaran 27 tetap kosong dan ditandai perlu klarifikasi. |
| source_number_raw, source_sheet, source_row | text, text, integer | Bukan PK. UNIQUE(instrument_version_id, source_sheet, source_row) untuk impor versi ini. |
| legal_article_reference | text nullable | Diisi setelah sumber pasal tersedia; tidak diturunkan dari tebakan. |
| readiness_status, issue_notes | enum, text | `needs_clarification`, `ready`, `retired`; aktivasi penugasan memeriksa kesiapan. |

Stable key tidak boleh dihasilkan ulang dari nomor urut yang kebetulan sama pada versi berbeda. Perubahan besar substansi dapat memerlukan stable key baru dan catatan penggantian.

### monev_criteria

Satu butir kelengkapan dokumen atau substansi yang bisa diperiksa. Daftar kriteria merupakan hasil review D/F, bukan pemecahan otomatis yang sudah dianggap benar.

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, indicator_id | uuid, uuid FK | Indikator induk wajib. |
| code, kind, text | text, enum, text | `document`, `substance`, `quantitative`, `process`; UNIQUE(indicator_id, code). |
| component_key | text nullable | Kriteria khusus tahapan tertentu; null berarti berlaku pada pelaksanaan indikator secara keseluruhan. |
| value_type, operator, target_value, unit | enum, text nullable, numeric nullable, text nullable | Contoh ≥20 JP; ≥90 persen; ≥3 tingkat maturitas. |
| mandatory, source_column, source_excerpt | boolean, text, text | Kriteria wajib hanya setelah disahkan; D/F sebagai provenance. |
| verification_guidance | text | Definisi lengkap/sebagian/tidak ada dan cara memeriksa; jangan sekadar menghitung jumlah file. |

### monev_deadline_rules

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, indicator_id, component_key | uuid, uuid FK, text | UNIQUE(indicator_id, component_key); satu indikator dapat mempunyai beberapa komponen. |
| rule_type | enum | `fixed_date`, `event_offset`, `recurring`, `event_order`, `continuous`, `manual_schedule`. |
| source_text, source_cell | text | Teks asli E atau tenggat di C/F; dapat ditelusuri. |
| year_offset, month_no, day_no | integer nullable | Relatif terhadap TA; validasi tanggal termasuk tahun kabisat. |
| anchor_event_type, offset_value, offset_unit | text nullable, integer nullable, enum nullable | Satuan calendar_day, working_day, week, month; jangan konversi semua bulan menjadi 30 hari. |
| boundary_operator, include_anchor_day | enum, boolean | `on_or_before`, `before`, `after`; definisi hari acuan harus ditetapkan. |
| recurrence, resolution_parameters | jsonb | Bentuk pengulangan dan parameter tanggal ke-n, akhir periode, kondisi alternatif/konjungsi. |
| calendar_id | uuid FK nullable | Wajib jika memakai hari kerja; kalender tidak boleh tidak diketahui saat menghitung. |
| required, approval_status | boolean, enum | `draft`, `approved`; aturan belum jelas tidak menghasilkan deadline rekaan. |

### monev_calendars dan monev_calendar_days

| Tabel/field | Tipe | Aturan |
| --- | --- | --- |
| calendars.id, code, version_no | uuid, text, integer | UNIQUE(code, version_no); berversi. |
| calendars.timezone, weekend_days | text, integer[] | Default usulan zona Asia/Makassar; hari libur mingguan ditetapkan pengelola. |
| calendars.status, approved_by | enum, uuid FK | Kalender disetujui sebelum digunakan pada skor final. |
| calendar_days.calendar_id, day | uuid FK, date | Composite PK(calendar_id, day); tanggal pengecualian atau override. |
| calendar_days.is_working_day, reason, source_reference | boolean, text, text | Libur khusus/kerja pengganti beserta sumber penetapan. |

Kalender baru tidak menulis ulang tenggat atau skor laporan lama. Perubahan tenggat kewajiban yang masih terbuka memerlukan alasan, persetujuan dan riwayat.

## 3. Siklus, lingkup dan kewajiban

### monev_cycles dan monev_periods

| Tabel/field | Tipe | Aturan |
| --- | --- | --- |
| cycles.id, code, fiscal_year | uuid, text, smallint | Code unik; rentang tahun divalidasi. |
| cycles.instrument_version_id, calendar_id | uuid FK, uuid FK | Versi kebijakan dan kalender dibekukan untuk siklus; perubahan melalui revisi yang tercatat. |
| cycles.scope_start, scope_end, status | date, date, enum | Mencakup N-1/N+1 jika diperlukan; `draft`, `open`, `closed`. |
| periods.id, cycle_id, code | uuid, uuid FK, text | UNIQUE(cycle_id, code). |
| periods.kind, period_start, period_end | enum, date, date | Bulanan/triwulan/semester/tahunan/persiapan/khusus; akhir ≥ awal. |
| periods.cutoff_date, submission_due_date | date, date | Batas kondisi yang dinilai berbeda dari tenggat menyampaikan laporan. |
| periods.inclusion_policy, status | jsonb, enum | Cakupan incremental/kumulatif, aturan pemilihan occurrence dan penutupan; disahkan sebelum laporan. |

Periode tahunan boleh beririsan dengan periode triwulanan. Jangan menerapkan larangan overlap global; yang dicegah adalah duplikasi kode dan duplikasi hitungan pelaksanaan dalam satu hasil.

### monev_objects

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, owner_opd_id | uuid, text FK opd | Pemilik administratif selalu jelas. |
| kind, name, external_code | enum, text, text nullable | `opd`, `regional`, `village`, `procurement`, `lhp`, `service_unit`; jenis baru memerlukan definisi. |
| procurement_id, lhp_id | text FK nullable | Foreign key sungguhan, bukan teks object_id generik yang tidak dapat diperiksa. |
| parent_object_id | uuid FK nullable | Hierarki yang tidak siklik; validasi dalam transaksi/trigger. |
| active | boolean | Objek historis diarsipkan, tidak dihapus bila sudah dinilai. |

Untuk kind procurement wajib procurement_id dan lhp_id kosong; untuk kind lhp sebaliknya. Satu objek utama OPD per owner memakai partial UNIQUE; ID paket/LHP tidak boleh diduplikasi. Identitas desa mengikuti master yang disepakati, tidak dibuat sebagai record `opd` semu.

### monev_object_access

| Field | Tipe | Aturan |
| --- | --- | --- |
| object_id, opd_id, cycle_id | uuid FK, text FK, uuid FK | Composite unique; akses lintas OPD eksplisit dan terbatas siklus. |
| access_level, reason, approved_by | enum, text, uuid FK | `read` atau `contribute`; role/proses tetap membatasi review/pengesahan. |

Hak akses tidak otomatis berarti objek masuk denominator nilai OPD penerima akses. Keputusan cakupan penilaian harus ditetapkan secara terpisah dan tercatat dalam penugasan.

### monev_assignments

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, cycle_id, indicator_id, object_id | uuid dan FK | UNIQUE(cycle_id, indicator_id, object_id, assessed_opd_id). |
| assessed_opd_id | text FK opd | OPD yang nilainya dipengaruhi; default pemilik objek. Penilaian bersama memerlukan persetujuan eksplisit. |
| applicability | enum | `required`, `conditional`, `excluded`, `pending_decision`; tidak menggunakan boolean semata. |
| responsible_user_id, reviewer_user_id | uuid FK nullable | Penugasan; validasi role, keaktifan dan scope. |
| reason, approved_by, approved_at | text nullable, uuid FK nullable, timestamptz nullable | Wajib untuk pengecualian atau pembagian penilaian lintas pemilik. |
| applicability_evidence_document_id | uuid FK nullable | Bukti pengesahan pengecualian; tidak cukup alasan bebas dari operator. |

Indikator harus satu versi dengan siklus; objek harus aktif untuk penugasan baru. Default `pending_decision` menghindari semua 173 indikator otomatis berlaku untuk semua OPD.

### monev_events

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, cycle_id, object_id | uuid dan FK | Event dapat terkait objek regional dengan hak akses yang jelas. |
| event_type, event_key, occurred_on | text, text, date | Contoh pelantikan KDH, penerimaan LHP, penetapan pemenang; key unik pada konteks objek/siklus. |
| document_id, verified_by, verified_at | uuid FK nullable, uuid FK nullable, timestamptz nullable | Bukti dan verifikasi tanggal; wajib sebelum dipakai pada hasil final. |
| supersedes_event_id | uuid FK nullable | Koreksi event membuat versi pengganti; event lama tidak dihapus. |

Tanggal penerbitan LHP dan tanggal diterima OPD adalah kejadian berbeda. Hanya tanggal yang diminta indikator dipakai sebagai acuan.

### monev_occurrences

Satu kewajiban pelaksanaan/komponen; identitasnya tidak berubah hanya karena muncul lagi dalam laporan kumulatif berikutnya.

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, assignment_id, deadline_rule_id | uuid dan FK | Rule berasal dari indikator penugasan. |
| instance_key, component_key | text, text | Contoh `2026-Q1` + `laporan`; UNIQUE(assignment_id, instance_key, component_key). |
| occurrence_start, occurrence_end | date nullable | Rentang pelaksanaan/observasi. |
| anchor_event_id, calendar_id | uuid FK nullable | Event dan versi kalender yang dipakai. |
| due_date, due_resolution_status | date nullable, enum | `resolved`, `awaiting_event`, `needs_schedule`; null tidak sama dengan tidak berlaku. |
| due_calculation_snapshot | jsonb | Input event, aturan, kalender, operator dan hasil perhitungan yang dapat diperiksa. |
| trigger_state, trigger_reason | enum, text nullable | `not_triggered`, `triggered`, `cancelled`; perubahan diverifikasi. |

Untuk kewajiban berkelanjutan tanpa tenggat tunggal, simpan rentang observasi dan rubrik yang disetujui. Multi-komponen dipadatkan kembali menjadi satu nilai indikator sesuai kebijakan, bukan ditambahkan sebagai indikator baru.

## 4. Pengajuan dan verifikasi

### monev_assessments

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, opd_id, period_id | uuid, text FK, uuid FK | UNIQUE(opd_id, period_id); header laporan OPD. |
| reviewer_user_id, approver_user_id | uuid FK nullable | Penugasan otoritas final. Tidak cukup memiliki akses edit data operasional. |
| team_label | text | Nama tim pada sampul; identitas penandatangan tetap FK profil. |
| current_submission_id, approved_submission_id | uuid FK nullable | Pointer harus menunjuk pengajuan milik header yang sama; diperbarui transaksi. |

### monev_submissions

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, assessment_id, revision_no | uuid, uuid FK, integer | UNIQUE(assessment_id, revision_no); nomor bertambah. |
| previous_submission_id | uuid FK nullable | Rantai revisi pada assessment yang sama; tidak siklik. |
| state | enum | `draft`, `submitted`, `in_review`, `returned`, `verified`, `approved`, `superseded`. |
| prepared_on, submitted_at, submitted_by | date, timestamptz nullable, uuid FK nullable | Tanggal pengisian dan waktu pengajuan berbeda. |
| returned_reason, approved_at, approved_by | text nullable, timestamptz nullable, uuid FK nullable | Alasan pengembalian wajib; pengesahan lewat layanan terkontrol. |
| scope_snapshot, cutoff_date, policy_version_id | jsonb, date, uuid FK | Membekukan assignment/occurrence yang wajib dinilai serta kebijakan. |

Draft boleh diperbarui dengan lock_version. Setelah diajukan, isi item/bukti dibekukan; koreksi membuat revisi baru. Persetujuan OPD dan keputusan reviewer tercatat sebagai transisi dengan pelaku/waktu di audit.

### monev_submission_items

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, submission_id, occurrence_id | uuid dan FK | UNIQUE(submission_id, occurrence_id). |
| realization_time_text, completed_on, observed_on | text, date nullable, date nullable | Teks G dipertahankan; tanggal selesai tidak diambil otomatis dari waktu upload. |
| realization_evidence_text, notes | text | Teks H/I. |
| completion_state | enum | `not_started`, `in_progress`, `completed`, `not_triggered`; dikonfirmasi reviewer. |
| declared_measurements | jsonb | Nilai yang diklaim pengisi, mengacu ID kriteria; tidak langsung menjadi skor. |
| claimed_exclusion_reason | text nullable | Usulan pengecualian; tidak mengubah applicability final sendiri. |

Item tidak boleh menghubungkan occurrence dari siklus lain. Cakupan OPD memakai assessed_opd_id yang disetujui dan akses objek yang sesuai; akses baca lintas OPD tidak otomatis memberi hak memasukkannya ke laporan.

### monev_reviews

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, submission_item_id, review_no | uuid, uuid FK, integer | UNIQUE(submission_item_id, review_no); append-only setelah keputusan dibuat. |
| reviewer_id, reviewed_at | uuid FK, timestamptz | Reviewer aktif dan ditugaskan, bukan pengisi/pengaju item bersangkutan. |
| disposition | enum | `accepted`, `returned`, `excluded`, `pending`; alasan wajib untuk returned/excluded. |
| verified_completed_on, evidence_assessment | date nullable, enum nullable | Tanggal dan hasil substansi yang diakui. |
| late_days | integer nullable | Hasil kalkulasi server; >=0. |
| speed_score, accuracy_score | smallint nullable | CHECK masing-masing IN (0,50,100) atau NULL; browser tidak mendapat hak menulis angka final. |
| reason, rule_version_id | text, uuid FK | Alasan dan versi rubrik. |
| supersedes_review_id | uuid FK nullable | Keputusan pengganti tetap terhubung ke keputusan sebelumnya. |

Review yang masih pending tidak ikut nilai resmi. Pengesahan memilih satu review final untuk setiap item dan menyimpan ID-nya dalam snapshot, sehingga review berikutnya tidak mengubah hasil lama.

### monev_criterion_results

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, review_id, criterion_id | uuid dan FK | UNIQUE(review_id, criterion_id); kriteria milik indikator item terkait. |
| result | enum | `met`, `partial`, `not_met`, `not_applicable`; bukan skor otomatis dari kuantitas file. |
| actual_number, numerator, denominator | numeric nullable | Pembilang/penyebut untuk target persentase; penyebut nol menghasilkan belum dapat dinilai, bukan pembagian paksa. |
| actual_text, reviewer_note | text nullable | Dasar pemeriksaan dan alasan. |

Contoh pemenuhan 20 JP dapat memakai ringkasan jumlah ASN yang memenuhi/jumlah ASN wajib beserta daftar pendukung. Sistem tidak perlu menyimpan seluruh data pribadi pegawai dalam master KSKK apabila ringkasan dan dokumen terbatas sudah memadai.

## 5. Dokumen, tindak lanjut dan hasil

### monev_documents

Metadata satu versi file immutable dalam bucket privat baru `kskk-monev-evidence`.

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, owner_opd_id, object_id | uuid, text FK, uuid FK | Kepemilikan dan konteks akses wajib jelas. |
| document_key, version_no, previous_version_id | uuid, integer, uuid FK nullable | UNIQUE(document_key, version_no); versi lama tidak ditimpa. |
| bucket, object_path | text | UNIQUE(bucket, object_path); path berbasis UUID, tanpa nama/NIP/email sebagai path. |
| original_name, mime_type, byte_size, sha256 | text, text, bigint, text | Ukuran >0; batas awal dapat mengikuti 10 MB aplikasi; format/hash divalidasi. Hash bukan bukti keaslian substansi. |
| document_date, document_number, issuer | date nullable, text nullable, text nullable | Metadata bisnis berbeda dari waktu upload. |
| upload_state, classification | enum, enum | `pending`, `ready`, `failed`, `archived`; akses `internal`/`restricted` sesuai kebijakan. |
| source_evidence_id | text FK evidence nullable | Jejak bila berasal dari bukti kegiatan/LHP; akses sumber diperiksa saat penggunaan. |

Upload dan database bukan satu transaksi lintas layanan; sediakan status pending, finalisasi ready setelah storage terkonfirmasi, idempotensi dan pembersihan orphan. Snapshot hanya boleh menunjuk versi ready. Penghapusan fisik yang sudah direferensikan snapshot diblokir melalui kebijakan aplikasi/Storage dan prosedur retensi.

### monev_item_documents

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, submission_item_id, document_id | uuid dan FK | Dokumen spesifik versi, bukan pointer “versi terbaru”. |
| criterion_id | uuid FK nullable | Hubungan ke kriteria yang dibuktikan; harus satu indikator dengan item. |
| description | text nullable | Penjelasan relevansi bukti. |

UNIQUE NULLS NOT DISTINCT pada kombinasi item/dokumen/kriteria mencegah link ganda, termasuk ketika criterion_id kosong. Satu file boleh mendukung beberapa kriteria, tetapi tidak otomatis mendapat hak baca lebih luas. Saat submission sudah diajukan, hubungan bukti juga immutable.

### monev_followups

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, submission_item_id, review_id | uuid dan FK | Temuan/tindak lanjut spesifik indikator; review dapat nullable untuk catatan awal. |
| action, cause, owner_user_id, due_date | text, text nullable, uuid FK, date | PIC dan tenggat tindak lanjut berbeda dari tenggat indikator asal. |
| status, completed_on, verified_by | enum, date nullable, uuid FK nullable | `open`, `in_progress`, `resolved`, `verified`; verifier berwenang menutup. |
| resolution_document_id | uuid FK nullable | Bukti penyelesaian. |

Mengubah tenggat tindak lanjut tidak menghapus keterlambatan pelaksanaan awal. Keterkaitan ke LHP lama disimpan sebagai rujukan, bukan menyamakan semua tindak lanjut Monev dengan temuan audit formal.

### monev_score_snapshots

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, submission_id, snapshot_no | uuid, uuid FK, integer | UNIQUE(submission_id, snapshot_no); append-only. |
| instrument_version_id, policy_hash, cutoff_date | uuid FK, text, date | Identitas sumber kalkulasi. |
| speed_value, accuracy_value, overall_value | numeric nullable | Range 0–100; NULL jika tidak dapat dinilai. |
| category | text nullable | Hasil kategori yang diputuskan dari nilai sebelum rounding tampilan. |
| denominator, verified_count, excluded_count, not_triggered_count | integer | Counts tidak negatif; jelas tingkat indikator versus occurrence. |
| calculation_detail | jsonb | Daftar indikator, instance/komponen, review dan dokumen terpilih, nilai per dimensi, denominator, alasan exclusion dan versi kalender. |
| approved_by, approved_at | uuid FK, timestamptz | Snapshot resmi hanya melalui transaksi pengesahan. |
| supersedes_snapshot_id | uuid FK nullable | Koreksi menerbitkan snapshot baru dan tetap menyimpan hasil terdahulu. |

Detail JSON adalah hasil pembekuan yang diperlukan untuk reproduksi, bukan pengganti relasi input. Agregat harus dapat dihitung ulang dari input yang direferensikannya dengan hasil sama. Nilai kabupaten/ranking juga memerlukan pilihan agregasi lintas OPD dan aturan kesebandingan; jangan menjumlahkan langsung nilai OPD tanpa kebijakan.

## 6. Integrasi dan impor lanjutan

### monev_source_links

| Field | Tipe | Aturan |
| --- | --- | --- |
| id, submission_item_id | uuid, uuid FK | Relasi eksplisit ke input Monev. |
| activity_id, procurement_id, lhp_id, section_row_id | text FK nullable | Tepat satu non-null pada satu link. Masing-masing mengarah ke tabel sebenarnya. |
| mapping_reason, verified_by | text, uuid FK nullable | Rujukan operasional tidak otomatis membuktikan substansi. |

Tautan ke data operasional yang dapat berubah tidak cukup untuk hasil historis. Snapshot menangkap nilai/versi sumber yang dipakai atau menautkan versi dokumennya. Jangan mengaktifkan cascade delete yang menghilangkan riwayat Monev saat data operasional dihapus.

### monev_import_batches dan monev_import_rows

| Tabel/field | Tipe | Aturan |
| --- | --- | --- |
| batches.id, target_version_id, source_sha256 | uuid, uuid FK, text | Identitas unggahan; idempotensi pada kombinasi tujuan, hash dan mode impor. |
| batches.mode, status, requested_by | enum, enum, uuid FK | `catalog`/`realization`; `uploaded`, `validated`, `approved`, `applied`, `failed`. |
| batches.summary | jsonb | Jumlah baris valid, error, perubahan dan kandidat kecocokan. |
| rows.id, batch_id, source_sheet, source_row | uuid, uuid FK, text, integer | UNIQUE(batch_id, source_sheet, source_row). |
| rows.raw_values, proposed_mapping, validation_errors | jsonb | Teks/formula/cache dipisahkan; error formula tidak menjadi nilai realisasi. |
| rows.target_id, decision | uuid nullable, enum | Pemetaan disetujui sebelum diterapkan; tidak menimpa berdasarkan nomor urut saja. |

Import catalog mengisi draft master, bukan laporan OPD. Import realisasi membutuhkan kode indikator stabil, konteks OPD/siklus/objek/occurrence dan identitas pengunggah. Workbook yang dilampirkan sekarang belum mempunyai konteks terisi sehingga tidak boleh langsung menjadi hasil penilaian.

## 7. Invariants transaksi

1. Semua FK antar katalog menunjuk versi instrumen yang sama. Siklus menunjuk versi aktif yang telah disahkan; riwayat boleh menunjuk versi retired.
2. Assignment dan rule pada occurrence berasal dari indikator yang sama; item, periode dan assignment berada pada siklus yang sama.
3. assessed_opd_id menentukan skor siapa yang dipengaruhi; owner_opd_id menentukan pemilik objek/file. Perbedaan keduanya wajib mempunyai mandat dan hak berbagi yang sah.
4. Submissions bernomor berurutan, hanya satu draft aktif per assessment; penerbitan nomor dan perubahan pointer dilakukan dalam transaksi dengan lock.
5. Semua item wajib dalam scope mempunyai keputusan review final atau pengecualian sah sebelum pengesahan; perubahan scope setelah submit membuat revisi.
6. Pengisi tidak dapat mengubah skor, reviewer/pengesah atau status final secara langsung melalui REST API. RLS dilengkapi column grants dan fungsi/transisi terkontrol.
7. Dokumen ready dan dapat dibaca reviewer menjadi prasyarat pemeriksaan; link file ke item tidak mengatasi larangan akses sumber dengan sendirinya.
8. Jadwal, realisasi, review dan file yang dibekukan tidak berubah. Koreksi membuat versi baru dengan jejak asal dan alasan.
9. Kewajiban berulang tidak hilang hanya karena tidak ada laporan. Generator menghasilkan daftar kewajiban dari jadwal yang disetujui, lalu membandingkannya dengan realisasi.
10. Perhitungan menormalisasi komponen dan instance ke indikator sebelum agregasi OPD. Tidak ada penggandaan bobot karena jumlah paket, file atau periode kumulatif.

## 8. Indeks dan batas akses

Indeks awal: FK pada seluruh tabel anak; `(cycle_id, assessed_opd_id, applicability)` pada assignment; `(assignment_id, due_date)` pada occurrence; `(opd_id, period_id)` pada assessment; `(submission_id, occurrence_id)` pada item; `(submission_item_id, reviewed_at desc)` pada review; serta `(owner_opd_id, upload_state)` pada documents. Tambahkan indeks antrean berdasarkan rencana query dan uji volume; tidak perlu partitioning sebelum ada kebutuhan nyata.

View/dashboard membaca hasil sesuai filter TA, periode dan scope, dengan pagination pada detail. RLS menelusuri item → submission → assessment, assignment → assessed_opd_id, dan objek/file → owner serta grant akses. Data API untuk skor/snapshot tidak mempunyai izin tulis umum. Pengguna anon tidak dapat membaca tabel Monev atau objek Storage privat.

Untuk publikasi, transaksi mengunci submission dan cakupannya, memvalidasi review serta versi input, menghitung nilai dan memasukkan snapshot, lalu mengubah status menjadi approved secara atomik. Strategi fungsi SECURITY INVOKER/DEFINER harus disesuaikan dengan grants: bila fungsi berprivilege dibutuhkan untuk menulis snapshot, fungsi memeriksa `auth.uid()`, role, scope, state dan versi, memakai search_path yang aman, serta hanya mengekspos operasi yang diperlukan. Tidak ada service-role key di browser.

## 9. Keterkaitan pekerjaan pengembang

| Area kode sekarang | Perubahan saat implementasi |
| --- | --- |
| `supabase/migrations/` | Migrasi aditif tabel, kebijakan, fungsi dan bucket Monev; tidak mengedit migrasi yang sudah diterapkan. |
| `src/lib/supabase/types.ts` | Model Monev terpisah dari `Activity` dan `SectionRow`. |
| `src/lib/supabase/repository.ts` | Tambahkan repository/RPC Monev terpisah; filter server, pagination dan kontrol versi. |
| `src/components/sites/kskk/store.tsx` | Integrasi status siklus/periode dan operasi Monev tanpa memuat seluruh histori. |
| `dashboard.tsx`, `modules.tsx` | Tampilkan rekap instrumen dan kategori baru; KPI operasional tetap terpisah. |
| `evidence.tsx` | Form dokumen Monev dengan kebutuhan kriteria dan status upload; jangan melemahkan aturan evidence kegiatan/LHP. |
| Navigasi dan submenu | Tambahkan akses ke formulir 9 dimensi; menu lama diarahkan hanya setelah pemetaan fungsinya jelas. |
| `tests/`, `e2e/` | Tambahkan pengujian skor, kalender, scope, review, snapshot, impor dan regresi. |

Tidak ada kebutuhan mengubah seluruh 77 submenu menjadi 77 tabel penilaian. Struktur data mengikuti konsep instrumen; navigasi dapat menjadi beberapa tampilan atas data yang sama.
