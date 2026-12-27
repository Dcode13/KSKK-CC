import type { AppState, Profile } from "@/lib/supabase/types";
import { crossOpd, stepTone, windowLabel, type Slot, type StepTone } from "./workflow";

export const guidePath = "/sites/kskk/pedoman-teknis-kskk.pdf";
export type JourneyId = "perencanaan" | "penganggaran" | "pelaksanaan" | "monev" | "evaluasi" | "pelaporan";
type Access = { label: string; href: string };
export type JourneyStep = {
  title: string;
  actor: string;
  description: string;
  timing: string;
  page: number;
  kind?: "decision" | "check" | "warning";
  stages?: string[];
  /** Waktu singkat pada alur untuk langkah tanpa dokumen tahapan; `timing` memuat rinciannya. */
  schedule?: string;
  access?: Access;
};
export type Journey = {
  id: JourneyId;
  title: string;
  /** Waktu tahap yang berjalan terus; bila kosong, waktunya dihitung dari tenggat dokumennya. */
  schedule?: string;
  summary: string;
  outcome: string;
  steps: JourneyStep[];
  branches: { label: string; description: string; to: JourneyId }[];
  related: Access[];
};

/** Ringkasan Pedoman Teknis KSKK. `page` memakai nomor halaman PDF, bukan nomor cetak. */
export const journeys: Journey[] = [
  {
    id: "perencanaan", title: "Perencanaan & Data",
    summary: "SE Bupati → SOP → tim penyusun → Renja → verifikasi → penetapan.",
    outcome: "RKPD dan Renja PD menjadi dasar penyusunan anggaran; ROK diturunkan dari Renja yang ditetapkan.",
    steps: [
      { title: "SE Bupati dan SOP penyusunan", actor: "Bupati → Sekretaris Daerah", kind: "decision", page: 23,
        description: "Bupati menerbitkan SE penyusunan Renja. Sekda menetapkan SOP bila belum ada penetapan sebelumnya.",
        timing: "SE ≤ 1 Februari N-1; SOP ≤ 10 Februari N-1.", stages: ["se-renja", "sop-rkpd-renja"] },
      { title: "Tim penyusun dan Rancangan Awal Renja", actor: "Kepala PD → Tim Penyusun Renja PD", page: 23,
        description: "Bentuk tim penyusun; susun program, kegiatan, subkegiatan, target, pendanaan, dan lokasi berpedoman pada Renstra PD.",
        timing: "SK tim ≤ 15 Februari N-1; rancangan awal ≤ 1 Maret N-1.", stages: ["sk-tim-renja-pd", "rancangan-renja-pd"] },
      { title: "Konsultasi publik, Musrenbang, dan keselarasan", actor: "Bapperida / Kepala PD", kind: "check", page: 23,
        description: "Bahas rancangan bersama Forum Konsultasi Publik dan Musrenbang RKPD. Perbaiki dokumen yang dikembalikan sebelum diajukan kembali.",
        timing: "Bersamaan dengan Musrenbang RKPD, paling lambat 15 Mei N-1.", stages: ["rancangan-akhir-renja-pd", "perbup-rkpd"] },
      { title: "Penetapan Renja PD", actor: "Bupati", kind: "decision", page: 23,
        description: "Tetapkan Rancangan Akhir Renja PD dengan Keputusan Bupati. Dokumen yang ditetapkan menjadi acuan pelaksanaan kegiatan PD.",
        timing: "Paling lambat 30 Juli N-1.", stages: ["renja-pd"] },
    ],
    branches: [{ label: "Perlu revisi", description: "Bapperida atau Bupati mengembalikan dokumen dengan catatan; PD memperbaiki dan mengajukan kembali.", to: "perencanaan" }],
    related: [
      { label: "RPJMD & Renstra lima tahunan", href: "/perencanaan?section=rpjmd-renstra" },
      { label: "RKPD & perubahannya", href: "/monev/perencanaan-data/rkpd" },
      { label: "Pokir DPRD & Dana Desa", href: "/monev/perencanaan-data/pokir-dana-desa" },
      { label: "Data Sektoral", href: "/perencanaan?section=data-sektoral" },
      { label: "Musdes & APBDes", href: "/perencanaan?section=desa" },
    ],
  },
  {
    id: "penganggaran", title: "Penganggaran",
    summary: "SSH → KUA-PPAS → RKA → persetujuan DPRD → APBD dan DPA.",
    outcome: "Anggaran yang disepakati dan ditetapkan menjadi dasar pelaksanaan, dengan penyesuaian melalui APBD Perubahan bila diperlukan.",
    steps: [
      { title: "Usulan, survei, dan penetapan SSH", actor: "Kepala PD / Tim SSH / Bupati", page: 35,
        description: "Tim menerima usulan PD, melakukan survei dan analisis harga, lalu menyiapkan Perbup SSH untuk ditetapkan dan diinput ke SIPD.",
        timing: "Tim ≤ 1 Februari; usulan ≤ 10 Februari; survei ≤ 30 Maret; Perbup ≤ 1 Juni; SIPD ≤ 15 Juni N-1.", stages: ["sk-tim-ssh", "usulan-ssh", "survei-ssh", "perbup-ssh"] },
      { title: "KUA-PPAS dan pembahasan DPRD", actor: "TAPD / Bupati / DPRD", page: 41,
        description: "Susun asumsi anggaran dan plafon sementara, lalu sampaikan KUA-PPAS ke Sekretariat DPRD untuk dibahas bersama.",
        timing: "Penyusunan sebelum 1 Juli N-1; penyerahan paling lambat 1 Juli N-1.", stages: ["kua-ppas"] },
      { title: "RKA PD dan konsolidasi TAPD", actor: "Seluruh PD / TAPD", kind: "check", page: 41,
        description: "PD menyampaikan RKA melalui desk TAPD setelah KUA-PPAS disetujui; TAPD mengonsolidasikan rancangan APBD dan penjabaran APBD.",
        timing: "Setelah persetujuan KUA-PPAS; mengikuti jadwal pembahasan APBD.", stages: ["rka-pd"] },
      { title: "Persetujuan, evaluasi, dan penetapan APBD", actor: "Bupati / DPRD / Pemerintah Provinsi", kind: "decision", page: 42,
        description: "Bahas bersama DPRD, ajukan evaluasi ke Pemerintah Provinsi, lalu selaraskan dan tetapkan penjabaran APBD. Siapkan DPA sebagai dasar pelaksanaan.",
        timing: "Sesuai jadwal pembahasan dan setelah evaluasi Pemerintah Provinsi.", stages: ["perda-apbd", "dpa-pd"] },
    ],
    branches: [{ label: "Perubahan kebutuhan atau anggaran", description: "Evaluasi realisasi dan usulan PD melalui SSH Perubahan, KUPA-PPAS Perubahan, RKA Perubahan, dan Perda Perubahan APBD.", to: "penganggaran" }],
    related: [{ label: "APBD Perubahan", href: "/perencanaan?section=apbd-perubahan" }, { label: "APBDes", href: "/perencanaan?section=desa" }],
  },
  {
    id: "pelaksanaan", title: "Pelaksanaan & PBJ", schedule: "Sepanjang tahun",
    summary: "SK pengelola → RUP & KAK/HPS → pemilihan → kontrak → progres dan bukti.",
    outcome: "Pelaksanaan menghasilkan keluaran serta bukti fisik, keuangan, dan administrasi untuk pemantauan dan pelaporan.",
    steps: [
      { title: "SK pelaksana, pengelola keuangan, dan pakta integritas", actor: "Kepala PD / Bupati / Pengelola kegiatan", page: 51,
        description: "Tetapkan pelaksana kegiatan, pengelola keuangan, dan administrasi pendukung; seluruh pengelola menandatangani pakta integritas setelah SK ditetapkan.",
        timing: "SK paling lambat 25 Desember N-1; pakta integritas setelah SK.", stages: ["sk-pengelola"] },
      { title: "RUP dan dokumen pemilihan", actor: "Kepala PD / PPK / Tim Pengelola", page: 54,
        description: "Identifikasi kebutuhan, susun KAK, tentukan metode, umumkan RUP di SiRUP, dan lengkapi HPS, spesifikasi, serta rancangan kontrak.",
        timing: "RUP ≤ 30 Desember N-1; dokumen pemilihan ≤ 28 Februari N.", stages: ["rup", "dokumen-pemilihan"] },
      { title: "Pemilihan, kontrak, dan mobilisasi", actor: "UKPBJ / PPK / Penyedia", page: 59,
        description: "Pilih penyedia sesuai metode; setelah penetapan pemenang, tanda tangani kontrak, adakan rapat persiapan, dan lakukan serah terima lokasi/MC 0.",
        timing: "Sesuai jadwal pengadaan; kontrak setelah penetapan pemenang.", schedule: "Sesuai jadwal pengadaan", access: { label: "Buka pengadaan", href: "/pengadaan" } },
      { title: "Realisasi kegiatan dan bukti dukung", actor: "OPD / PPTK / PPK", page: 66,
        description: "Catat realisasi fisik dan keuangan, keluaran, kendala, serta bukti dukung. Pelaksanaan juga mencakup pelayanan publik, ASN, BMD, dan PAD.",
        timing: "Selama pelaksanaan sesuai jadwal kegiatan.", schedule: "Selama pelaksanaan", access: { label: "Perbarui progres kegiatan", href: "/monitoring" } },
    ],
    branches: [{ label: "Ada penyimpangan", description: "Temuan pelaksanaan masuk ke monitoring dan Early Warning untuk ditindaklanjuti PD.", to: "monev" }],
    related: [
      { label: "ROK & tonggak capaian", href: "/perencanaan" },
      { label: "Pelayanan Publik", href: "/monev/pelayanan-publik/transparansi" },
      { label: "Manajemen ASN", href: "/monev/manajemen-asn/analisis-jabatan" },
      { label: "Pengelolaan BMD", href: "/monev/bmd/siklus-aset" },
      { label: "Optimalisasi PAD", href: "/monev/pad/target" },
    ],
  },
  {
    id: "monev", title: "Monev & Early Warning", schedule: "Selama pelaksanaan",
    summary: "Indikator & baseline → monitoring → analisis deviasi → tindakan korektif.",
    outcome: "Hasil monitoring menjadi dasar perbaikan pelaksanaan dan bahan evaluasi berkala Pemeriksa Pelaporan.",
    steps: [
      { title: "Indikator, rencana monev, dan baseline", actor: "Kepala PD / PPTK", page: 66,
        description: "Tetapkan indikator output, outcome, waktu, biaya, dan kualitas; susun metode, jadwal, instrumen, serta data awal sebelum pekerjaan dimulai.",
        timing: "Sebelum pelaksanaan kegiatan.", schedule: "Sebelum pelaksanaan", access: { label: "Buka ROK dan target kegiatan", href: "/perencanaan" } },
      { title: "Monitoring rutin dan analisis varian", actor: "PPTK / Tim Monev", kind: "check", page: 67,
        description: "Bandingkan kemajuan aktual dengan target dan time schedule untuk menemukan penyimpangan waktu, biaya, dan kualitas.",
        timing: "Harian, mingguan, dan/atau bulanan; analisis setiap periode monev.", schedule: "Setiap periode monev", access: { label: "Bandingkan target dan realisasi", href: "/monitoring" } },
      { title: "Early Warning dan tindakan korektif", actor: "PPTK / Kepala PD / Administrator", kind: "warning", page: 67,
        description: "Catat penyebab dan tindakan perbaikan segera setelah deviasi terdeteksi. Perbarui progres dan bukti, lalu verifikasi penyelesaian peringatan.",
        timing: "Segera setelah deviasi terdeteksi.", schedule: "Segera setelah deviasi", access: { label: "Tindak lanjuti peringatan", href: "/early-warning" } },
    ],
    branches: [
      { label: "Ada deviasi / tenggat kritis", description: "PD mencatat tindakan korektif, memperbarui progres, dan kembali dipantau. Peringatan perlu diverifikasi penyelesaiannya.", to: "pelaksanaan" },
      { label: "Sesuai rencana", description: "Lanjutkan monitoring rutin dan kirim capaian sebagai bahan evaluasi; status ini tidak menggantikan evaluasi Pemeriksa Pelaporan.", to: "evaluasi" },
    ], related: [{ label: "Instrumen Monev PBJ", href: "/monev/pbj/monitoring-serah-terima" }],
  },
  {
    id: "evaluasi", title: "Evaluasi & Keputusan", schedule: "Berkala selama",
    summary: "Laporan PD → evaluasi Pemeriksa Pelaporan → penghargaan atau sanksi oleh Bupati.",
    outcome: "Hasil evaluasi, tindak lanjut LHP, dan keputusan Bupati menjadi bahan perbaikan kinerja serta perencanaan berikutnya.",
    steps: [
      { title: "Laporan KSKK oleh perangkat daerah", actor: "Kepala PD", page: 118,
        description: "Laporkan realisasi anggaran, realisasi fisik, capaian syarat kecepatan, dan ketepatan. Pedoman memperbolehkan hard copy dan soft copy, secara manual dan/atau melalui website.",
        timing: "Periodik sesuai jadwal Administrator.", schedule: "Periodik", access: { label: "Buka Laporan KSKK PD", href: "/evaluasi?tab=laporan" } },
      { title: "Evaluasi realisasi terhadap target", actor: "Pemeriksa Pelaporan", kind: "check", page: 118,
        description: "Evaluasi capaian output dan kepatuhan prosedural berdasarkan laporan dan bukti. Skor membantu evaluasi; keputusan tetap melalui penilaian Pemeriksa Pelaporan.",
        timing: "Periodik sesuai jadwal yang ditetapkan.", schedule: "Periodik", access: { label: "Buka evaluasi dan peringkat", href: "/evaluasi?tab=peringkat" } },
      { title: "Tindak lanjut temuan BPK/APIP", actor: "Kepala PD / Penanggung jawab / Inspektorat", page: 114,
        description: "Susun rencana aksi; lengkapi perbaikan administrasi atau setoran kerugian negara; laporkan hasil dan bukti ke BPK melalui Inspektorat.",
        timing: "Rencana aksi ≤ 10 hari kerja; administrasi ≤ 30 hari; setoran ≤ 60 hari setelah LHP diterima.", schedule: "Setelah LHP diterima", access: { label: "Buka tindak lanjut LHP", href: "/apip" } },
      { title: "Penghargaan atau sanksi", actor: "Administrator → Bupati", kind: "decision", page: 118,
        description: "Administrator mengusulkan berdasarkan hasil evaluasi. Bupati menetapkan penghargaan bagi kinerja terbaik atau sanksi atas kelalaian/keterlambatan dengan Keputusan Bupati.",
        timing: "Setelah evaluasi periodik; jenis penghargaan dan sanksi ditetapkan dengan Kepbup.", schedule: "Setelah evaluasi periodik", access: { label: "Buka penghargaan dan sanksi", href: "/evaluasi?tab=keputusan" } },
    ],
    branches: [{ label: "Rekomendasi perbaikan", description: "Hasil evaluasi diteruskan ke PD sebagai perbaikan pelaksanaan dan masukan perencanaan berikutnya.", to: "pelaksanaan" }],
    related: [{ label: "Kartu Skor KSKK", href: "/scorecard" }],
  },
  {
    id: "pelaporan", title: "Pelaporan & Pertanggungjawaban",
    summary: "Data PD → konsolidasi & reviu → penetapan → penyampaian laporan.",
    outcome: "LKPJ, LKPD, LAKIP, dan LPPD disusun melalui jalurnya masing-masing; hasil pertanggungjawaban menjadi masukan perencanaan berikutnya.",
    steps: [
      { title: "Penutupan buku dan data perangkat daerah", actor: "Kepala PD / Bendahara / Badan Keuangan", page: 123,
        description: "Tutup buku, kumpulkan data IKU/IKK, rekonsiliasi keuangan, dan inventarisasi aset sebagai dasar penyusunan laporan.",
        timing: "Tutup buku ≤ 10 Januari; data kinerja ≤ 15 Januari; rekonsiliasi ≤ 20 Januari; inventarisasi ≤ 30 Januari N+1.", stages: ["tutup-buku", "data-kinerja-pd", "rekonsiliasi", "inventarisasi-aset"] },
      { title: "LKPD dan pertanggungjawaban APBD", actor: "Kepala PD / Badan Keuangan / TAPD / Bupati / DPRD", page: 123,
        description: "Konsolidasikan laporan keuangan PD menjadi LKPD. Ranperda pertanggungjawaban menggunakan LKPD hasil audit BPK; dilanjutkan persetujuan DPRD, evaluasi Gubernur, dan penetapan Perda.",
        timing: "LK PD ≤ 28 Februari; LKPD ≤ 20 Maret; Ranperda ≤ 15 Mei; ke DPRD ≤ 20 Mei; Perda ≤ 30 Juni N+1.", stages: ["lk-opd", "lkpd", "perda-pertanggungjawaban"] },
      { title: "LAKIP", actor: "Tim Penyusun LAKIP (fungsi Organisasi & RB) / Inspektorat / Bupati", page: 126,
        description: "Analisis capaian, susun rancangan LAKIP, lakukan reviu Inspektorat, kemudian laporkan ke Pemerintah Pusat.",
        timing: "Analisis ≤ 22 Januari; rancangan ≤ 15 Februari; reviu ≤ 28 Februari; pelaporan Maret N+1.", stages: ["lakip"] },
      { title: "LPPD", actor: "Kepala PD / Tim LPPD (fungsi Tata Pemerintahan) / Inspektorat / Bupati", page: 128,
        description: "Konsolidasikan laporan internal PD, verifikasi dan validasi, lalu reviu Inspektorat. Bupati menetapkan dan menyampaikan LPPD ke Pemerintah Provinsi/Pusat.",
        timing: "Laporan PD ≤ 30 Januari; konsolidasi ≤ 10 Februari; reviu ≤ 1 Maret; penyampaian ≤ 5 Maret N+1.", stages: ["lppd-pd", "lppd"] },
      { title: "LKPJ dan rekomendasi DPRD", actor: "Tim Penyusun LKPJ / Bupati / DPRD", page: 120,
        description: "Bentuk tim, kumpulkan dan analisis data, susun draf, lalu Bupati mereviu internal dan menetapkan LKPJ. Sampaikan ke DPRD untuk pembahasan dan rekomendasi.",
        timing: "Tim minggu ke-2 Januari; draf minggu ke-1 Maret; penetapan minggu ke-2 Maret; penyampaian minggu ke-3 Maret N+1.", stages: ["lkpj"] },
    ],
    branches: [{ label: "Siklus berikutnya", description: "Gunakan rekomendasi DPRD dan hasil evaluasi untuk memperbaiki perencanaan, target, serta pelaksanaan tahun berikutnya.", to: "perencanaan" }],
    related: [{ label: "Pertanggungjawaban APBDes", href: "/monev/pelaporan/pertanggungjawaban-apbdes" }, { label: "Laporan & Analitik", href: "/laporan" }],
  },
];

/** Ringkasan operasional hanya menghitung tahun kerja aktif dan cakupan PD pengguna. */
export function journeyMetrics(state: AppState, profile: Profile | null) {
  const visible = (opdId: string) => !!profile?.active && (crossOpd(profile) || opdId === profile.opdId);
  const year = state.settings.year;
  const activities = state.activities.filter((a) => a.year === year && visible(a.opdId));
  const ids = new Set(activities.map((a) => a.id));
  const warnings = state.warnings.filter((w) => ids.has(w.activityId) && !w.resolved);
  const flagged = new Set(warnings.map((w) => w.activityId));
  const reports = state.reports.filter((r) => r.period.startsWith(`${year}-`) && visible(r.opdId));
  const decisions = state.decisions.filter((d) => d.period.startsWith(`${year}-`) && visible(d.opdId));
  return {
    activities: activities.length,
    onTrack: activities.filter((a) => a.status === "On Track" && !flagged.has(a.id)).length,
    warnings: warnings.length,
    critical: warnings.filter((w) => ["Critical", "Overdue"].includes(w.status)).length,
    reports: reports.length,
    submitted: reports.filter((r) => r.status === "Dikirim").length,
    evaluated: reports.filter((r) => r.status === "Dievaluasi").length,
    proposed: decisions.filter((d) => d.status === "Diusulkan").length,
    decided: decisions.filter((d) => d.status === "Ditetapkan").length,
  };
}

/** Waktu satu tahap pada kartunya: rentang tenggat dokumennya, atau "Sepanjang tahun 2026". */
export function phaseWindow(phase: Journey, slots: Pick<Slot, "deadline">[], work: string) {
  return phase.schedule ? `${phase.schedule} ${work}` : slotsWindow(slots);
}

/** Rentang tenggat sekumpulan dokumen: "1 Feb – 30 Jul 2026", atau "Sesuai jadwal" bila tak bertenggat. */
export function slotsWindow(slots: Pick<Slot, "deadline">[]) {
  const days = slots.flatMap((s) => s.deadline ?? []).sort();
  const start = days[0] ?? null;
  const end = days.at(-1) ?? null;
  return windowLabel({ start: start === end ? null : start, end });
}

/**
 * Status satu tahap pada kartunya. Monev dan evaluasi dibaca dari catatan kegiatan dan laporannya.
 * Tahap yang sebagian langkahnya tanpa dokumen tidak dinyatakan selesai hanya dari dokumennya.
 */
export function phaseTone(
  phase: Journey,
  slots: Slot[],
  metrics: ReturnType<typeof journeyMetrics>,
): StepTone {
  if (phase.id === "monev")
    return metrics.critical ? "late" : metrics.activities ? "progress" : "locked";
  if (phase.id === "evaluasi")
    return metrics.reports || metrics.proposed || metrics.decided ? "progress" : "locked";
  const tone = stepTone(slots);
  return tone === "done" && !phase.steps.every((s) => s.stages) ? "progress" : tone;
}
