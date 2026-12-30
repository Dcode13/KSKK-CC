// Aturan alur kerja KSKK di sisi klien. Database menegakkan aturan yang sama
// (supabase/migrations/202612100004_workflow.sql); fungsi di sini menentukan
// apa yang ditampilkan dan tombol mana yang tersedia bagi pengguna.
import { reviewerFor, reviewers, type Reviewer } from "./reviewers";
import { apbdHref, apbdInstrumentHref, checkByCode } from "./apbd";
import { allowedTypes, organizationScores } from "@/lib/supabase/repository";
import { flowHref, flowStep, villageStep, villagesSection } from "./flows";
import { findGroup, monevHref } from "./monev-catalog";
import type {
  AppState,
  ApprovalDraft,
  DocumentStatus,
  Frequency,
  InstrumentRecord,
  InstrumentStep,
  KskkReport,
  Organization,
  Profile,
  ReportCategory,
  Role,
  Settings,
  Stage,
  StageDocument,
  StageRole,
  Village,
  VillageProgress,
} from "@/lib/supabase/types";

export const witaDate = (at: string | Date) =>
  new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Makassar" });
export const todayWita = () => witaDate(new Date());

const roleLabels: Record<Exclude<Role, Reviewer["role"]>, string> = {
  "Pimpinan Daerah": "Bupati",
  "Sekretaris Daerah": "Sekretaris Daerah",
  "Admin KSKK": "Administrator Sistem",
  "Kepala OPD": "Kepala Perangkat Daerah",
  "Operator OPD": "Operator PD / Tim Penyusun Renja",
  "Inspektorat/APIP": "Inspektorat (APIP)",
  Bappeda: "Bapperida",
  "BPKAD/TAPD": "Badan Keuangan / TAPD",
  "Tim Penyusun Renja": "Tim Penyusun Renja PD",
};
export function roleLabel(role: string) {
  const reviewer = reviewerFor(role);
  return reviewer ? `Pemeriksa ${reviewer.title}` : roleLabels[role as keyof typeof roleLabels] ?? role;
}

export const responsibilities: Record<string, string> = {
  "Pimpinan Daerah":
    "Menerbitkan SE Penyusunan Renja; membuka Rancangan Akhir Renja PD yang diajukan Bapperida dan menetapkannya melalui Keputusan Bupati; menetapkan dokumen daerah (Perbup, Kepbup); serta memutuskan penghargaan dan sanksi.",
  "Sekretaris Daerah":
    "Memantau seluruh perangkat daerah, menyusun dan menetapkan SOP penyusunan Renja PD setelah SE Bupati terbit, serta melihat hasil evaluasi, penghargaan, dan sanksi.",
  "Admin KSKK":
    "Administrator sistem. Dapat bertindak untuk semua peran; setiap tindakan tercatat atas nama akun Anda.",
  ...Object.fromEntries(reviewers.map((r) => [
    r.role, `${r.office} memeriksa bukti, mengembalikan atau memverifikasi catatan, dan menilai dimensi ${r.title} untuk seluruh perangkat daerah.`,
  ])),
  Bappeda:
    "Memverifikasi Rancangan Akhir Renja PD terhadap RKPD lalu mengajukannya kepada Bupati untuk ditetapkan; menyusun RKPD, Pokir, LAKIP, LPPD, dan LKPJ.",
  "BPKAD/TAPD":
    "Memimpin SSH, KUA-PPAS, pembahasan RKA, DPA, rekonsiliasi, dan konsolidasi LKPD.",
  "Inspektorat/APIP":
    "Mereviu RKA, RUP, HPS, LAKIP, dan LPPD; mengelola temuan dan tindak lanjut LHP.",
  "Kepala OPD":
    "Membentuk Tim Penyusun Renja PD (mengunggah dan menetapkan SK Tim), menetapkan Rancangan Awal Renja PD, mengunggah Rancangan Akhir setelah Forum Konsultasi Publik & Musrenbang, menetapkan dokumen internal PD lain, mengirim Laporan KSKK PD, dan memastikan tindak lanjut peringatan.",
  "Operator OPD":
    "Sebagai Tim Penyusun Renja PD, menyusun dan mengajukan Rancangan Awal Renja PD kepada Kepala PD. Juga menyusun dokumen tahapan lain, mengisi progres dan bukti dukung, serta menindaklanjuti peringatan PD Anda.",
  "Tim Penyusun Renja":
    "Anggota tambahan Tim Penyusun Renja PD: menyusun Rancangan Awal Renja PD berpedoman pada Renstra PD setelah SK Tim Penyusun ditetapkan, lalu mengajukannya kepada Kepala PD untuk ditetapkan.",
};

export const stageRoleLabels: Record<StageRole, string> = {
  BUPATI: "Bupati",
  SEKDA: "Sekda",
  TIM: "Administrator Sistem",
  ...Object.fromEntries(reviewers.map((r) => [r.code, r.office])) as Record<Reviewer["code"], string>,
  TIM_RENJA: "Tim Penyusun Renja",
  BAPPEDA: "Bapperida",
  BPKAD: "Badan Keuangan / TAPD",
  APIP: "Inspektorat",
  OPD: "Perangkat Daerah",
  KEPALA_OPD: "Kepala PD",
};

export const phases = [
  { id: "perencanaan", label: "Perencanaan", chapter: "Bab II" },
  { id: "penganggaran", label: "Penganggaran", chapter: "Bab III" },
  { id: "pelaksanaan", label: "Pelaksanaan & PBJ", chapter: "Bab IV" },
  { id: "pelaporan", label: "Pelaporan", chapter: "Bab X" },
] as const;

export type RenjaStep = {
  id: string;
  short: string;
  /** Kolom tabel pedoman: Tahapan Pelaksanaan, Uraian Kegiatan, Output/Hasil, Penanggung Jawab, Keterangan. */
  title: string;
  activity: string;
  output: string;
  pic: string;
  note?: string;
  /** Langkah yang waktunya mengikuti agenda lain ("Bersamaan dengan …"). */
  alongside?: string;
};
/** Tabel "Rencana Kerja Perangkat Daerah" pada pedoman KSKK: enam langkah dan penanggung jawabnya. */
export const renjaSteps: readonly RenjaStep[] = [
  {
    id: "se-renja",
    short: "SE Bupati",
    title: "SE Bupati Penyusunan Renja",
    activity:
      "Bupati menerbitkan SE kepada seluruh PD tentang penyusunan Renja untuk tahun berikutnya",
    output: "SE Bupati Penyusunan Renja",
    pic: "Bupati",
  },
  {
    id: "sop-rkpd-renja",
    short: "SOP",
    title: "Penetapan SOP Penyusunan Renja PD",
    activity: "Sekda menetapkan SOP penyusunan Renja PD yang sistematis dan terstandar",
    output: "SOP Penyusunan Renja PD",
    pic: "Sekretaris Daerah",
    note: "Jika belum ada penetapan sebelumnya",
  },
  {
    id: "sk-tim-renja-pd",
    short: "Tim Penyusun",
    title: "Pembentukan Tim Penyusun Renja PD",
    activity: "Kepala PD membentuk tim penyusun Renja PD",
    output: "SK Tim Penyusun Renja PD",
    pic: "Kepala PD",
  },
  {
    id: "rancangan-renja-pd",
    short: "Rancangan Awal",
    title: "Penyusunan Rancangan Awal Renja PD",
    activity:
      "Memuat kebijakan, program, kegiatan, sub kegiatan, target kinerja, pendanaan, lokasi. Berpedoman pada Renstra PD",
    output: "Rancangan Awal Renja PD",
    pic: "Tim Penyusun Renja PD",
  },
  {
    id: "rancangan-akhir-renja-pd",
    short: "Rancangan Akhir",
    title: "Forum Konsultasi Publik & Musrenbang",
    activity:
      "Pembahasan Rancangan Awal Renja bersama Forum Konsultasi Publik dan Musrenbang RKPD",
    output: "Rancangan Akhir Renja PD",
    pic: "Bapperida / Kepala PD",
    alongside: "Musrenbang RKPD",
  },
  {
    id: "renja-pd",
    short: "Penetapan Renja",
    title: "Penetapan Renja PD",
    activity: "Rancangan Akhir Renja ditetapkan melalui Keputusan Bupati",
    output: "Keputusan Bupati tentang Renja PD",
    pic: "Bupati",
  },
];

/** Halaman unggah dokumen Renja untuk seluruh role (menu Perencanaan dan Data). */
export const planningDocumentsHref = "/perencanaan?section=dokumen-perencanaan";
export const calendarHref = "/kalender";

/**
 * Tautan ke satu tahapan: langkah Renja dikerjakan di Dokumen Perencanaan; RPJMD, Renstra, APBD
 * Perubahan, Data Sektoral, dan tahapan desa di halamannya masing-masing; tahapan lain dari Kalender KSKK. Dengan
 * `open`, halaman tujuan langsung membuka dokumen tahapan tersebut.
 */
export function stageHref(
  stageId: string,
  open?: { year: string; opdId: string | null },
) {
  if (villageStep(stageId)) return villagesHref(open?.year);
  const section = renjaSteps.some((step) => step.id === stageId)
    ? "dokumen-perencanaan"
    : flowStep(stageId)?.page.id;
  const query = new URLSearchParams(section ? { section } : {});
  if (open) {
    query.set("year", open.year);
    query.set("stage", stageId);
    if (open.opdId) query.set("opd", open.opdId);
  }
  const path = section ? "/perencanaan" : calendarHref;
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

const yearLabel = (offset: number) =>
  offset === 0 ? "N" : offset > 0 ? `N+${offset}` : `N${offset}`;
/**
 * Waktu pelaksanaan bergaya tabel pedoman dari tenggat yang berlaku: "Paling lambat 1 Februari N-1",
 * atau "Paling lambat 45 hari setelah KDH dilantik" untuk tenggat relatif.
 */
export function stageTiming(
  stage: Pick<Stage, "dueMonth" | "dueDay" | "yearOffset"> & Partial<Stage>,
  alongside?: string,
  stages: Pick<Stage, "id" | "name">[] = [],
) {
  if (stage.dueAnchor)
    return `Paling lambat ${stage.dueOffset} ${stage.dueUnit} setelah ${
      stage.dueAnchor === "pelantikan"
        ? "KDH dilantik"
        : `${stages.find((s) => s.id === stage.dueAnchor)?.name ?? stage.dueAnchor} ditetapkan`
    }`;
  if (stage.dueMonth == null || stage.dueDay == null) return "Sesuai jadwal";
  const at = `${stage.dueDay} ${monthNames[stage.dueMonth - 1]} ${yearLabel(stage.yearOffset)}`;
  return alongside
    ? `Bersamaan dengan ${alongside} (maks. ${at})`
    : `Paling lambat ${at}`;
}

const addDay = (day: string) =>
  new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
/**
 * Jendela pengerjaan terjadwal untuk timeline: sejak tenggat prasyarat terakhir lewat hingga
 * tenggat tahapan. Tahapan tanpa prasyarat bertanggal hanya memiliki batas akhir.
 */
export function stageWindow(
  stages: Stage[],
  stage: Stage,
  year: string,
): { start: string | null; end: string | null } {
  const end = stageDeadline(stage, year);
  if (!end) return { start: null, end: null };
  const before = stage.prerequisites
    .map((id) => stages.find((s) => s.id === id))
    .map((s) => (s ? stageDeadline(s, year) : null))
    .filter((day): day is string => !!day && day < end)
    .sort()
    .at(-1);
  return { start: before ? addDay(before) : null, end };
}

const shortMonths = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const parts = (day: string) => ({
  d: Number(day.slice(8, 10)),
  m: shortMonths[Number(day.slice(5, 7)) - 1],
  y: day.slice(0, 4),
});
/** "2 – 10 Feb 2027", "11 Jun – 1 Jul 2027", atau "Paling lambat 1 Feb 2027". */
export function windowLabel({ start, end }: { start: string | null; end: string | null }) {
  if (!end) return "Sesuai jadwal";
  const b = parts(end);
  if (!start) return `Paling lambat ${b.d} ${b.m} ${b.y}`;
  const a = parts(start);
  if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
  return `${a.d} – ${b.d} ${b.m} ${b.y}`;
}

export type StepTone = "done" | "late" | "progress" | "open" | "locked";
/**
 * Status satu langkah timeline dari slot-slotnya (satu untuk tahapan se-kabupaten, satu per PD):
 * selesai bila seluruhnya ditetapkan; terlambat bila ada yang lewat tenggat dan sudah terbuka;
 * berjalan bila ada dokumen yang sedang diproses; siap bila sudah terbuka; selain itu menunggu.
 */
export function stepTone(slots: Slot[]): StepTone {
  if (slots.length && slots.every((s) => s.status === "Ditetapkan")) return "done";
  if (slots.some((s) => s.late && !["Ditetapkan", "Terkunci"].includes(s.status)))
    return "late";
  if (
    slots.some((s) =>
      ["Draf", "Diajukan", "Diverifikasi", "Revisi", "Ditetapkan"].includes(s.status),
    )
  )
    return "progress";
  if (slots.some((s) => s.status === "Belum dimulai" || s.status === "Terbuka"))
    return "open";
  return "locked";
}

/** Akun ini penyusun, verifikator, atau penetap tahapan (administrator tidak ditandai). */
export const involvedIn = (profile: Profile | null, stage: Stage) =>
  [stage.author, stage.verifier, stage.approver].some(
    (code) =>
      !!code &&
      hasStageRole(
        profile,
        code,
        stage.scope === "daerah" ? null : (profile?.opdId ?? null),
        true,
      ),
  );

/** Dokumen alur Renja (SE, SOP, SK Tim, rancangan, Keputusan Bupati) diunggah sebagai PDF. */
export const pdfOnly = (stage: Pick<Stage, "id">) =>
  renjaSteps.some((step) => step.id === stage.id);

/** Rancangan Akhir Renja PD: diverifikasi Bappeda, lalu ditetapkan Bupati melalui Penetapan Renja PD. */
const forwardedStage = "rancangan-akhir-renja-pd";

/** Nama dokumen yang diunggah: kolom Output/Hasil pedoman untuk langkah Renja (mis. SK Tim Penyusun Renja PD). */
export const documentName = (stage: Pick<Stage, "id" | "name">) =>
  renjaSteps.find((step) => step.id === stage.id)?.output ??
  flowStep(stage.id)?.step.document ??
  stage.name;

/** Berkas yang dipilih pengguna: null bila sah, selain itu penyebab dan cara memperbaikinya. */
export function documentFileError(file: File | null | undefined, pdf: boolean) {
  if (!file) return pdf ? "Pilih berkas PDF dokumen." : "Pilih berkas dokumen.";
  if (pdf && file.type !== "application/pdf")
    return "Berkas harus berupa PDF. Bila dokumennya masih Word atau Excel: buka dokumennya, pilih File → Simpan Sebagai (Save As) → PDF, lalu pilih berkas PDF tersebut di sini.";
  if (!allowedTypes.includes(file.type))
    return "Jenis berkas ini tidak didukung. Gunakan PDF, foto (JPG/PNG), Word (DOCX), atau Excel (XLSX).";
  if (file.size === 0)
    return "Berkas ini kosong. Pilih berkas lain yang berisi dokumennya, maksimal 10 MB.";
  if (file.size > 10 * 1024 * 1024)
    return "Ukuran berkas melebihi 10 MB. Pindai ulang dengan kualitas lebih rendah atau kecilkan ukurannya, lalu pilih lagi.";
  return null;
}

/** Renja disusun pada tahun N-1: pada tahun kerja 2027 disusun Renja TA 2028. */
export const renjaYear = (work: string) => String(Number(work) + 1);

/**
 * Role yang tidak mengubah data operasional: pimpinan dan verifikator lintas OPD membaca seluruh data;
 * Tim Penyusun Renja membaca PD-nya dan hanya menyusun dokumen Renja.
 */
export const readsOnly = (profile: Profile | null) =>
  !!profile &&
  (!!reviewerFor(profile.role) ||
    [
      "Pimpinan Daerah",
      "Sekretaris Daerah",
      "Bappeda",
      "BPKAD/TAPD",
      "Tim Penyusun Renja",
    ].includes(profile.role));

/** Role yang terikat pada satu perangkat daerah dan hanya membaca data PD-nya. */
const opdRoles: readonly Role[] = ["Kepala OPD", "Operator OPD", "Tim Penyusun Renja"];
/** Role lintas OPD dapat membaca seluruh perangkat daerah. */
export const crossOpd = (profile: Profile | null) =>
  !!profile && !opdRoles.includes(profile.role);

/** Cermin private.has_stage_role. Administrator sistem dapat bertindak untuk semua peran. */
export function hasStageRole(
  profile: Profile | null,
  code: StageRole,
  opdId: string | null,
  strict = false,
) {
  if (!profile?.active) return false;
  if (profile.role === "Admin KSKK") return !strict;
  switch (code) {
    case "BUPATI":
      return profile.role === "Pimpinan Daerah";
    case "SEKDA":
      return profile.role === "Sekretaris Daerah";
    case "TIM_RENJA":
      // Operator PD adalah Tim Penyusun Renja PD-nya; akun Tim Penyusun untuk anggota tambahan.
      return (
        ["Operator OPD", "Tim Penyusun Renja"].includes(profile.role) &&
        !!opdId &&
        profile.opdId === opdId
      );
    case "BAPPEDA":
      return profile.role === "Bappeda";
    case "BPKAD":
      return profile.role === "BPKAD/TAPD";
    case "APIP":
      return profile.role === "Inspektorat/APIP";
    case "OPD":
      return (
        ["Kepala OPD", "Operator OPD"].includes(profile.role) &&
        !!opdId &&
        profile.opdId === opdId
      );
    case "KEPALA_OPD":
      return (
        profile.role === "Kepala OPD" && !!opdId && profile.opdId === opdId
      );
    default:
      return reviewerFor(profile.role)?.code === code;
  }
}
export const canScore = (profile: Profile | null, dimension: string) =>
  !!profile?.active && (profile.role === "Admin KSKK" || reviewerFor(profile.role)?.code === "D" + dimension);
export const isController = (profile: Profile | null) =>
  hasStageRole(profile, "TIM", null);

export const draftsHref = "/persetujuan";
/** Cermin private.owns_draft: pembuatnya, atau Kepala dan Operator PD yang sama. */
export const ownsDraft = (profile: Profile | null, draft: Pick<ApprovalDraft, "createdBy" | "opdId">, strict = false) =>
  !!profile?.active && (draft.createdBy === profile.id || hasStageRole(profile, "OPD", draft.opdId, strict));
/** Bupati hanya memutuskan; Tim Penyusun Renja hanya menyusun dokumen Renja. */
export const canDraft = (profile: Profile | null) =>
  !!profile?.active && !["Pimpinan Daerah", "Tim Penyusun Renja"].includes(profile.role);
export const editableDraft = (draft: ApprovalDraft) => draft.status === "Draf" || draft.status === "Dikembalikan";
/** Pejabat yang gilirannya memutuskan; null bila draf tidak sedang menunggu. */
export const draftTurn = (draft: ApprovalDraft) =>
  draft.status === "Diajukan" ? draft.approvers[draft.step] : null;
export const decidesDraft = (profile: Profile | null, draft: ApprovalDraft) => {
  const turn = draftTurn(draft);
  return !!turn && hasStageRole(profile, turn, draft.opdId);
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Tenggat tahapan untuk siklus tahun anggaran `year` (N), memakai offset N-1/N/N+1. */
export function stageDeadline(
  stage: Pick<Stage, "dueMonth" | "dueDay" | "yearOffset">,
  year: string,
): string | null {
  if (stage.dueMonth == null || stage.dueDay == null) return null;
  const y = Number(year) + stage.yearOffset;
  const last = new Date(Date.UTC(y, stage.dueMonth, 0)).getUTCDate();
  return `${y}-${pad(stage.dueMonth)}-${pad(Math.min(stage.dueDay, last))}`;
}
/** Tahun siklus RPJMD dan Renstra: tahun pelantikan KDH; null bila tanggalnya belum diisi. */
export const periodYear = (settings: Pick<Settings, "inaugurationDate">) =>
  settings.inaugurationDate?.slice(0, 4) ?? null;
/** "TA 2027", atau "Periode KDH 2025" untuk dokumen lima tahunan. */
export const cycleLabel = (stage: Pick<Stage, "cycle"> | undefined, year: string) =>
  stage?.cycle === "periode" ? `Periode KDH ${year}` : `TA ${year}`;
export function addToDate(day: string, offset: number, unit: "hari" | "bulan") {
  if (unit === "hari")
    return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + offset, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + offset, Math.min(d, last)))
    .toISOString()
    .slice(0, 10);
}
/**
 * Tenggat yang berlaku untuk satu slot. Tenggat relatif dihitung dari tanggal pelantikan KDH atau dari
 * tanggal penetapan dokumen acuannya; null selama tanggal acuan itu belum ada.
 */
export function deadlineFor(
  state: Pick<AppState, "stages" | "stageDocuments" | "settings">,
  stage: Stage,
  year: string,
  opdId: string | null,
): string | null {
  if (!stage.dueAnchor) return stageDeadline(stage, year);
  let from: string | null | undefined;
  if (stage.dueAnchor === "pelantikan")
    from = periodYear(state.settings) === year ? state.settings.inaugurationDate : null;
  else {
    const anchor = state.stages.find((s) => s.id === stage.dueAnchor);
    const approved =
      anchor &&
      findDocument(
        state.stageDocuments,
        anchor.id,
        year,
        anchor.scope === "daerah" ? null : opdId,
      )?.approvedAt;
    from = approved ? witaDate(approved) : null;
  }
  return from ? addToDate(from, stage.dueOffset ?? 0, stage.dueUnit ?? "hari") : null;
}
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export const findDocument = (
  docs: StageDocument[],
  stageId: string,
  year: string,
  opdId: string | null,
) =>
  docs.find(
    (d) =>
      d.stageId === stageId && d.year === year && (d.opdId ?? null) === opdId,
  );

export type Gate = {
  open: boolean;
  unlocked: boolean;
  missing: { stage: Stage; opdIds: string[] }[];
};
/** Cermin private.stage_gate_open. */
export function gateFor(
  state: Pick<AppState, "stages" | "stageDocuments" | "stageUnlocks" | "opd">,
  stage: Stage,
  year: string,
  opdId: string | null,
): Gate {
  const unlocked = state.stageUnlocks.some(
    (u) =>
      u.stageId === stage.id &&
      u.year === year &&
      (u.opdId == null || u.opdId === opdId),
  );
  const decided = (stageId: string, opd: string | null) =>
    findDocument(state.stageDocuments, stageId, year, opd)?.status ===
    "Ditetapkan";
  const missing = stage.prerequisites.flatMap((id) => {
    const prerequisite = state.stages.find((s) => s.id === id);
    if (!prerequisite) return [];
    if (prerequisite.scope === "daerah")
      return decided(id, null) ? [] : [{ stage: prerequisite, opdIds: [] }];
    const pending = (opdId ? [opdId] : state.opd.map((o) => o.id)).filter(
      (opd) => !decided(id, opd),
    );
    return pending.length ? [{ stage: prerequisite, opdIds: pending }] : [];
  });
  return { open: unlocked || !missing.length, unlocked, missing };
}

export type SlotStatus = DocumentStatus | "Terkunci" | "Belum dimulai" | "Terbuka";
export type Slot = {
  stage: Stage;
  year: string;
  opdId: string | null;
  document?: StageDocument;
  gate: Gate;
  status: SlotStatus;
  deadline: string | null;
  /** Hari menuju tenggat (negatif = terlambat); null jika tidak bertenggat. */
  days: number | null;
  late: boolean;
};
/**
 * Tanggal dokumen selesai (WITA): tanggal penetapannya. Rancangan Akhir selesai di tingkat PD saat diverifikasi
 * Bappeda; penetapannya mengikuti tenggat Penetapan Renja PD.
 */
export function finishedOn(stage: Pick<Stage, "id">, document?: StageDocument) {
  const forwarded =
    stage.id === forwardedStage &&
    (document?.status === "Diverifikasi" || document?.status === "Ditetapkan");
  const at = (forwarded && document?.verifiedAt) || document?.approvedAt;
  return at ? witaDate(at) : null;
}
type SlotState = Pick<
  AppState,
  "stages" | "stageDocuments" | "stageUnlocks" | "opd" | "settings"
>;
export function slotFor(
  state: SlotState,
  stage: Stage,
  year: string,
  opdId: string | null,
  today = todayWita(),
): Slot {
  const document = stage.workspace
    ? undefined
    : findDocument(state.stageDocuments, stage.id, year, opdId);
  const gate = gateFor(state, stage, year, opdId);
  const status: SlotStatus = stage.workspace
    ? gate.open
      ? "Terbuka"
      : "Terkunci"
    : (document?.status ?? (gate.open ? "Belum dimulai" : "Terkunci"));
  const deadline = deadlineFor(state, stage, year, opdId);
  const finished = finishedOn(stage, document);
  const late = !!deadline && (finished ? finished > deadline : deadline < today);
  return {
    stage,
    year,
    opdId,
    document,
    gate,
    status,
    deadline,
    days: deadline ? daysBetween(today, deadline) : null,
    late,
  };
}
/**
 * Tahun kerja: tahun kalender saat pekerjaan dilakukan. Tahapan bertenggat pada tahun kerja W
 * milik siklus TA W+1 (perencanaan/penganggaran, N-1), TA W (pelaksanaan), atau TA W-1 (pelaporan, N+1).
 */
export const cycleFor = (stage: Pick<Stage, "yearOffset">, work: string) =>
  String(Number(work) - stage.yearOffset);

/**
 * Slot dokumen yang tenggatnya jatuh pada tahun kerja tersebut. Tahapan RPJMD dan Renstra hanya
 * ikut pada tahun tenggatnya (atau tahun pelantikan bila belum bertanggal), agar dokumen lima tahunan
 * tidak ditagih setiap tahun. Tahapan desa dihitung terpisah oleh villageTally.
 */
export function workSlots(
  state: SlotState,
  work: string,
  opdIds: string[],
  today = todayWita(),
) {
  const period = periodYear(state.settings);
  return state.stages.flatMap((stage) => {
    if (stage.scope === "desa") return [];
    const targets = stage.scope === "daerah" ? [null] : opdIds;
    if (stage.cycle === "periode")
      return period
        ? targets
            .map((opd) => slotFor(state, stage, period, opd, today))
            .filter((s) => (s.deadline?.slice(0, 4) ?? period) === work)
        : [];
    return targets.map((opd) =>
      slotFor(state, stage, cycleFor(stage, work), opd, today),
    );
  });
}

/**
 * Slot per tahapan untuk satu siklus: satu untuk tahapan se-kabupaten, satu per OPD untuk tahapan PD.
 * RPJMD dan Renstra hanya ikut pada tahun pelantikan KDH; tahapan desa tidak memakai dokumen.
 */
export function slotsFor(
  state: SlotState,
  year: string,
  opdIds: string[],
  today = todayWita(),
) {
  const stages = state.stages.filter(
    (s) =>
      s.scope !== "desa" &&
      (s.cycle !== "periode" || periodYear(state.settings) === year),
  );
  return stages.flatMap((stage) =>
    (stage.scope === "daerah" ? [null] : opdIds).map((opd) =>
      slotFor(state, stage, year, opd, today),
    ),
  );
}

/** Musdes, RKPDes, dan APBDes dicatat per desa oleh PD pembinanya (tabel village_progress). */
export type VillageStatus = VillageProgress["status"] | "Belum dilaporkan" | "Terkunci";
export type VillageSlot = {
  stage: Stage;
  village: Village;
  year: string;
  progress?: VillageProgress;
  status: VillageStatus;
  deadline: string | null;
  days: number | null;
  late: boolean;
};
type VillageState = Pick<AppState, "stages" | "villages" | "villageProgress">;
const progressKey = (villageId: string, stageId: string, year: string) =>
  `${villageId}|${stageId}|${year}`;
/** Rekap ratusan desa × tujuh langkah membaca laporan berulang kali; indeksnya dibuat sekali per data. */
const progressIndex = new WeakMap<VillageProgress[], Map<string, VillageProgress>>();
function indexed(progress: VillageProgress[]) {
  let index = progressIndex.get(progress);
  if (!index) {
    index = new Map(
      progress.map((p) => [progressKey(p.villageId, p.stageId, p.year), p]),
    );
    progressIndex.set(progress, index);
  }
  return index;
}
export const villageStages = (stages: Stage[]) =>
  stages.filter((s) => s.scope === "desa");
export function villageSlot(
  state: VillageState,
  stage: Stage,
  village: Village,
  year: string,
  today = todayWita(),
): VillageSlot {
  const index = indexed(state.villageProgress);
  const find = (stageId: string) => index.get(progressKey(village.id, stageId, year));
  const progress = find(stage.id);
  const deadline = stageDeadline(stage, year);
  // Laporan yang dikembalikan belum dianggap selesai, sehingga tenggatnya tetap berjalan.
  const finished =
    progress && progress.status !== "Dikembalikan" ? progress.completedOn : null;
  return {
    stage,
    village,
    year,
    progress,
    status:
      progress?.status ??
      (stage.prerequisites.every(find) ? "Belum dilaporkan" : "Terkunci"),
    deadline,
    days: deadline ? daysBetween(today, deadline) : null,
    late: !!deadline && (finished ?? today) > deadline,
  };
}
/** Rekap satu tahapan desa: berapa desa yang sudah dilaporkan, terverifikasi, dan terlambat. */
export function villageTally(
  state: VillageState,
  stage: Stage,
  year: string,
  villages = state.villages,
  today = todayWita(),
) {
  const slots = villages.map((v) => villageSlot(state, stage, v, year, today));
  const count = (...status: VillageStatus[]) =>
    slots.filter((s) => status.includes(s.status)).length;
  const deadline = stageDeadline(stage, year);
  return {
    total: slots.length,
    verified: count("Terverifikasi"),
    reported: count("Terverifikasi", "Dilaporkan"),
    waiting: count("Dilaporkan"),
    returned: count("Dikembalikan"),
    missing: count("Belum dilaporkan", "Terkunci", "Dikembalikan"),
    late: slots.filter(
      (s) => s.late && !["Terverifikasi", "Dilaporkan"].includes(s.status),
    ).length,
    deadline,
    days: deadline ? daysBetween(today, deadline) : null,
  };
}
/** Cermin private.guard_village_progress: siapa yang mencatat dan siapa yang memverifikasi. */
export const canReportVillage = (profile: Profile | null, stage: Stage, village: Village) =>
  hasStageRole(profile, stage.author, village.opdId);
export const canVerifyVillage = (profile: Profile | null, stage: Stage, village: Village) =>
  hasStageRole(profile, stage.approver, village.opdId);
export const villagesHref = (year?: string) =>
  flowHref(villagesSection) + (year ? `&year=${year}` : "");
/** Laporan langkah sesudahnya pada desa yang sama: menahan penghapusan dan pengembalian laporan. */
export const followingProgress = (state: VillageState, progress: VillageProgress) =>
  state.villageProgress.filter(
    (p) =>
      p.villageId === progress.villageId &&
      p.year === progress.year &&
      state.stages.some(
        (s) => s.id === p.stageId && s.prerequisites.includes(progress.stageId),
      ),
  );
const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
/** Nama disimpan tanpa awalan "Desa"/"Kecamatan"; tampilan menambahkannya sendiri. */
export const villageName = (text: string) => tidy(text).replace(/^desa\s+(?=\S)/i, "");
export const districtName = (text: string) =>
  tidy(text).replace(/^(kecamatan|kec\.?)\s+(?=\S)/i, "");
/**
 * Daftar desa yang ditempel dari Excel atau teks: satu desa per baris, "Nama desa, Kecamatan"
 * (koma, titik koma, atau tab). Baris tanpa kecamatan, terlalu panjang, dan desa yang sudah ada dilewati.
 */
export function parseVillages(
  text: string,
  existing: Pick<Village, "name" | "district">[] = [],
) {
  const key = (v: Pick<Village, "name" | "district">) =>
    `${v.district}|${v.name}`.toLowerCase();
  const seen = new Set(existing.map(key));
  const rows: Pick<Village, "name" | "district">[] = [];
  const invalid: string[] = [];
  let duplicates = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [first = "", second = "", ...rest] = line.split(/[,;\t]/);
    const row = { name: villageName(first), district: districtName(second) };
    if (
      !row.name ||
      !row.district ||
      rest.some((part) => part.trim()) ||
      row.name.length > 120 ||
      row.district.length > 120
    )
      invalid.push(line.trim());
    else if (seen.has(key(row))) duplicates++;
    else {
      seen.add(key(row));
      rows.push(row);
    }
  }
  return { rows, invalid, duplicates };
}

/** Periode catatan menurut frekuensi langkah instrumen; kunci periodenya sama dengan database. */
const numbered = (prefix: string, label: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i + 1}`, label: `${label} ${i + 1}` }));
export const frequencyLabels: Record<Frequency, string> = {
  tahunan: "Sekali setahun",
  semester: "Setiap semester",
  caturwulan: "Setiap caturwulan",
  triwulan: "Setiap triwulan",
  bulanan: "Setiap bulan",
};
export function periodsOf(frequency: Frequency): { id: string; label: string }[] {
  switch (frequency) {
    case "semester":
      return numbered("S", "Semester", 2);
    case "caturwulan":
      return numbered("C", "Caturwulan", 3);
    case "triwulan":
      return numbered("T", "Triwulan", 4);
    case "bulanan":
      return monthNames.map((label, i) => ({ id: pad(i + 1), label }));
    default:
      return [{ id: "", label: "Sepanjang tahun" }];
  }
}
/** Cermin private.guard_instrument_record: siapa yang mencatat dan siapa yang memeriksa. */
export const canRecord = (profile: Profile | null, step: InstrumentStep, opdId: string | null) =>
  hasStageRole(profile, step.author, opdId);
export const canReview = (profile: Profile | null, step: InstrumentStep, opdId: string | null) =>
  hasStageRole(profile, step.approver, opdId);
export const instrumentHref = (step: Pick<InstrumentStep, "id" | "groupId">) => {
  const found = findGroup(step.groupId);
  return found ? `${monevHref(found.dimension, found.group)}?step=${step.id}` : "/kotak-masuk";
};
export type InstrumentSlot = {
  opdId: string | null;
  /** Null untuk langkah per objek: jumlah paket atau desanya tidak tetap, sehingga periodenya tidak ditagih. */
  period: string | null;
  records: InstrumentRecord[];
  done: boolean;
};
export type InstrumentSummary = {
  step: InstrumentStep;
  year: string;
  deadline: string | null;
  days: number | null;
  /** Catatan yang diharapkan: tiap PD dan periode, atau tiap PD untuk langkah per objek. */
  slots: InstrumentSlot[];
  records: InstrumentRecord[];
  reported: number;
  verified: number;
  done: boolean;
  late: boolean;
  /** Menunggu tindakan akun ini: dicatat, diperbaiki, atau diperiksa. */
  waiting: boolean;
};
/** Keadaan satu langkah instrumen pada tahun kerja, untuk satu perangkat daerah atau seluruhnya (""). */
export function instrumentSummary(
  state: Pick<AppState, "instrumentRecords" | "opd" | "settings">,
  profile: Profile | null,
  step: InstrumentStep,
  unit: string,
  today = todayWita(),
  work = state.settings.year,
): InstrumentSummary {
  const year = cycleFor(step, work);
  const units: (string | null)[] = step.scope === "daerah" ? [null] : unit ? [unit] : state.opd.map((o) => o.id);
  const records = state.instrumentRecords.filter(
    (r) => r.stepId === step.id && r.year === year && units.includes(r.opdId),
  );
  const periods = step.objectLabel ? [null] : periodsOf(step.frequency).map((p) => p.id);
  const slots = units.flatMap((opdId) =>
    periods.map((period): InstrumentSlot => {
      const own = records.filter(
        (r) => r.opdId === opdId && (period === null || r.period === period),
      );
      return {
        opdId,
        period,
        records: own,
        done: own.length > 0 && own.every((r) => r.status === "Terverifikasi"),
      };
    }),
  );
  const deadline = stageDeadline(step, year);
  // Catatan yang dikembalikan belum dianggap selesai, sehingga tenggatnya tetap berjalan.
  const settled = (s: InstrumentSlot) =>
    s.records.some((r) => r.status !== "Dikembalikan" && (!deadline || r.completedOn <= deadline));
  return {
    step,
    year,
    deadline,
    days: deadline ? daysBetween(today, deadline) : null,
    slots,
    records,
    reported: slots.filter((s) => s.records.length > 0).length,
    verified: slots.filter((s) => s.done).length,
    done: slots.length > 0 && slots.every((s) => s.done),
    late: !!deadline && deadline < today && slots.some((s) => !settled(s)),
    waiting: slots.some(
      (s) =>
        (hasStageRole(profile, step.author, s.opdId, true) &&
          (!s.records.length || s.records.some((r) => r.status === "Dikembalikan"))) ||
        (hasStageRole(profile, step.approver, s.opdId, true) &&
          s.records.some((r) => r.status === "Dilaporkan")),
    ),
  };
}

/** Tahapan penganggaran tahunan (SSH, KUA-PPAS, RKA, APBD, DPA); Perubahan dan APBDes punya halamannya sendiri. */
export const mainBudgetStages = (stages: Stage[]) =>
  stages.filter(
    (s) => s.phase === "penganggaran" && s.scope !== "desa" && !flowStep(s.id),
  );

/** Peran yang sedang ditunggu dokumen ini. */
export function pendingRole(stage: Stage, doc?: StageDocument): StageRole | null {
  // Penetapan Renja PD yang dikembalikan Bupati menunggu perbaikan Rancangan Akhir oleh Kepala PD.
  if (doc?.sourceId && doc.status === "Revisi") return "KEPALA_OPD";
  if (!doc || doc.status === "Draf" || doc.status === "Revisi")
    return stage.author;
  if (doc.status === "Diajukan") return stage.verifier ?? stage.approver;
  if (doc.status === "Diverifikasi") return stage.approver;
  return null;
}

/** Dokumen slot ini menunggu tindakan akun ini: diunggah, diajukan, diverifikasi, atau ditetapkan. */
export function waitsFor(profile: Profile | null, slot: Slot) {
  if (slot.status === "Terkunci" || slot.status === "Ditetapkan") return false;
  const role = pendingRole(slot.stage, slot.document);
  return !!role && hasStageRole(profile, role, slot.opdId, true);
}

/**
 * PD berikutnya yang dokumennya menunggu akun ini pada tahapan yang sama: menurut urutan daftar PD
 * sesudah `opdId`, lalu kembali ke awal daftar. Null bila tidak ada lagi.
 */
export function nextOpd(
  state: SlotState,
  stage: Stage,
  year: string,
  opdId: string | null,
  profile: Profile | null,
  today = todayWita(),
): { opd: Organization; slot: Slot } | null {
  const at = state.opd.findIndex((o) => o.id === opdId);
  if (at < 0 || stage.workspace) return null;
  for (const opd of [...state.opd.slice(at + 1), ...state.opd.slice(0, at)]) {
    const slot = slotFor(state, stage, year, opd.id, today);
    const role = pendingRole(stage, slot.document);
    if (
      slot.status !== "Terkunci" &&
      role &&
      hasStageRole(profile, role, opd.id) &&
      !(slot.document && decidedElsewhere(stage, slot.document))
    )
      return { opd, slot };
  }
  return null;
}

export type Transition = {
  to: DocumentStatus;
  label: string;
  note?: "required" | "optional";
  decree?: boolean;
  /** Penjelasan yang dikonfirmasi pengguna sebelum perpindahan status. */
  confirm?: string;
  /** Pesan setelah tersimpan; bawaan "Dokumen <status>.". */
  done?: string;
  tone: "primary" | "danger";
};
const approve: Transition = {
  to: "Ditetapkan",
  label: "Tetapkan",
  decree: true,
  tone: "primary",
};
const verify: Transition = {
  to: "Diverifikasi",
  label: "Verifikasi",
  note: "optional",
  tone: "primary",
};
/**
 * Verifikasi Bappeda atas Rancangan Akhir sekaligus mengajukan Penetapan Renja PD kepada Bupati
 * (private.submit_renja_to_bupati). Bappeda tidak menetapkan; Bupati menetapkan keduanya dengan
 * nomor Keputusan Bupati (private.decide_rancangan_akhir).
 */
const forwardToBupati: Transition = {
  ...verify,
  label: "Verifikasi & ajukan ke Bupati",
  confirm:
    "Rancangan Akhir dinyatakan selaras dengan RKPD dan diajukan kepada Bupati beserta berkasnya. Penetapannya dilakukan Bupati melalui Keputusan Bupati pada langkah Penetapan Renja PD.",
  done: "Rancangan Akhir diverifikasi dan diajukan kepada Bupati.",
};
export const verifyTransition = (stage: Pick<Stage, "id">) =>
  stage.id === forwardedStage ? forwardToBupati : verify;
/**
 * Dokumen yang tidak ditindaklanjuti langsung (cermin private.guard_renja_penetapan): Rancangan Akhir
 * terverifikasi diputuskan Bupati pada Penetapan Renja PD, dan Penetapan Renja PD yang dikembalikan
 * menunggu perbaikan Rancangan Akhir.
 */
export const decidedElsewhere = (
  stage: Pick<Stage, "id">,
  doc: Pick<StageDocument, "status" | "sourceId">,
) =>
  (stage.id === forwardedStage && doc.status === "Diverifikasi") ||
  (!!doc.sourceId && doc.status === "Revisi");
/** Cermin private.guard_stage_document: perpindahan status yang boleh dilakukan pengguna. */
export function documentActions(
  stage: Stage,
  doc: StageDocument,
  profile: Profile | null,
): Transition[] {
  const can = (code: StageRole) => hasStageRole(profile, code, doc.opdId);
  if (decidedElsewhere(stage, doc)) return [];
  const revise: Transition = {
    to: "Revisi",
    label: "Kembalikan untuk revisi",
    note: "required",
    tone: "danger",
  };
  switch (doc.status) {
    case "Draf":
    case "Revisi": {
      const actions: Transition[] = [];
      if (can(stage.author))
        actions.push({ to: "Diajukan", label: "Ajukan", tone: "primary" });
      if (
        doc.status === "Draf" &&
        !stage.verifier &&
        stage.author === stage.approver &&
        can(stage.approver)
      )
        actions.push(approve);
      return actions;
    }
    case "Diajukan":
      if (stage.verifier)
        return can(stage.verifier) ? [verifyTransition(stage), revise] : [];
      return can(stage.approver) ? [approve, revise] : [];
    case "Diverifikasi":
      return can(stage.approver) ? [approve, revise] : [];
    default:
      return [];
  }
}
export const canEditDocument = (
  stage: Stage,
  doc: StageDocument,
  profile: Profile | null,
) =>
  (doc.status === "Draf" || doc.status === "Revisi") &&
  hasStageRole(profile, stage.author, doc.opdId);
/**
 * Cermin private.can_access_attachment untuk dokumen tahapan. Bupati yang hanya menetapkan tidak
 * mengunggah: ia membuka berkas yang diajukan lalu menetapkan.
 */
export const canAttachDocument = (
  stage: Stage,
  doc: StageDocument,
  profile: Profile | null,
) =>
  doc.status !== "Ditetapkan" &&
  [stage.author, stage.approver === "BUPATI" ? null : stage.approver, stage.verifier].some(
    (code) => !!code && hasStageRole(profile, code, doc.opdId),
  );

// Laporan KSKK PD (Pedoman 10.1)
export const monthNames = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
export const periodLabel = (period: string) =>
  `${monthNames[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
export function previousPeriod(today = todayWita()) {
  const year = Number(today.slice(0, 4)),
    month = Number(today.slice(5, 7));
  return month === 1 ? `${year - 1}-12` : `${year}-${pad(month - 1)}`;
}
/** Cermin perhitungan dueDate pada private.guard_report. */
export function reportDueDate(period: string, dueDay: number) {
  const year = Number(period.slice(0, 4)),
    month = Number(period.slice(5, 7));
  return month === 12
    ? `${year + 1}-01-${pad(dueDay)}`
    : `${year}-${pad(month + 1)}-${pad(dueDay)}`;
}
export const categoryFor = (value: number): ReportCategory =>
  value >= 75 ? "Sesuai Rencana" : value >= 60 ? "Perlu Perhatian" : "Deviasi";
export const weightedValue = (scores: number[], weights: number[]) =>
  scores.reduce((sum, v, i) => sum + (v * (weights[i] ?? 0)) / 100, 0);

export type Indicators = {
  budget: number | null;
  physical: number | null;
  speed: number | null;
  accuracy: number | null;
  value: number | null;
  activities: number;
};
/** Nilai laporan: snapshot server setelah dikirim, atau perhitungan langsung selama Draf. */
export function reportIndicators(
  state: Pick<AppState, "activities" | "settings">,
  opd: Organization,
  report?: KskkReport,
): Indicators {
  if (report && report.status !== "Draf")
    return {
      budget: report.budget ?? null,
      physical: report.physical ?? null,
      speed: report.speed ?? null,
      accuracy: report.accuracy ?? null,
      value: report.value ?? null,
      activities: report.activities ?? 0,
    };
  const year = report?.period.slice(0, 4) ?? state.settings.year;
  const rows = state.activities.filter(
    (a) => a.opdId === opd.id && a.year === year,
  );
  if (!rows.length)
    return {
      budget: null,
      physical: null,
      speed: null,
      accuracy: null,
      value: null,
      activities: 0,
    };
  const [scored] = organizationScores([opd], rows);
  return {
    budget: rows.some((a) => a.budget > 0) ? scored.scores[0] : null,
    physical: scored.scores[1],
    speed: scored.scores[2],
    accuracy: scored.scores[3],
    value: weightedValue(scored.scores, state.settings.weights),
    activities: rows.length,
  };
}

export type InboxItem = {
  key: string;
  kind: "dokumen" | "tahapan" | "laporan" | "evaluasi" | "keputusan";
  title: string;
  subtitle: string;
  action: string;
  deadline: string | null;
  href: string;
};
const actionText: Record<DocumentStatus, string> = {
  Draf: "Lengkapi dan ajukan",
  Revisi: "Perbaiki sesuai catatan",
  Diajukan: "Verifikasi",
  Diverifikasi: "Tetapkan",
  Ditetapkan: "",
};
/** Tugas desa diringkas per tahapan: satu PD dapat membina puluhan desa. */
function villageInbox(
  state: AppState,
  profile: Profile,
  today: string,
): InboxItem[] {
  if (profile.role === "Admin KSKK") return [];
  const work = Number(state.settings.year);
  return villageStages(state.stages).flatMap((stage) => {
    const own = (code: StageRole) =>
      state.villages.filter((v) => hasStageRole(profile, code, v.opdId, true));
    const author = own(stage.author);
    const approver = own(stage.approver);
    return [String(work), String(work + 1)].flatMap((w) => {
      const year = cycleFor(stage, w);
      const items: InboxItem[] = [];
      const add = (key: string, subtitle: string, action: string, deadline: string | null) =>
        items.push({
          key: `desa-${key}-${stage.id}-${year}`,
          kind: "tahapan",
          title: stage.name,
          subtitle: `${subtitle} · TA ${year}`,
          action,
          deadline,
          href: villagesHref(year),
        });
      const mine = villageTally(state, stage, year, author, today);
      const review = villageTally(state, stage, year, approver, today);
      if (mine.returned)
        add("revisi", `${mine.returned} laporan desa dikembalikan`, "Perbaiki laporan", mine.deadline);
      const missing = mine.missing - mine.returned;
      if (
        missing &&
        mine.days !== null &&
        mine.days <= 30 &&
        (mine.days >= -60 || mine.deadline?.slice(0, 4) === today.slice(0, 4))
      )
        add("lapor", `${missing} desa belum dilaporkan`, "Catat laporan desa", mine.deadline);
      if (review.waiting)
        add("verifikasi", `${review.waiting} laporan desa menunggu verifikasi`, "Verifikasi", null);
      return items;
    });
  });
}
/** Catatan instrumen diringkas per langkah: yang dikembalikan, yang menunggu pemeriksaan, dan yang mendekati tenggat. */
function instrumentInbox(state: AppState, profile: Profile, today: string): InboxItem[] {
  if (profile.role === "Admin KSKK") return [];
  const work = Number(state.settings.year);
  const own = (code: StageRole, opdId: string | null) => hasStageRole(profile, code, opdId, true);
  return state.instrumentSteps.filter((s) => s.active).flatMap((step) => {
    const items: InboxItem[] = [];
    const add = (key: string, kind: InboxItem["kind"], subtitle: string, action: string, deadline: string | null) =>
      items.push({ key: `instrumen-${key}-${step.id}`, kind, title: step.name, subtitle, action, deadline, href: instrumentHref(step) });
    const records = state.instrumentRecords.filter((r) => r.stepId === step.id);
    const returned = records.filter((r) => r.status === "Dikembalikan" && own(step.author, r.opdId)).length;
    const review = records.filter((r) => r.status === "Dilaporkan" && own(step.approver, r.opdId)).length;
    if (returned) add("revisi", "dokumen", `${returned} catatan dikembalikan`, "Perbaiki catatan", null);
    if (review) add("periksa", "dokumen", `${review} catatan menunggu pemeriksaan`, "Verifikasi", null);
    for (const year of [String(work), String(work + 1)]) {
      const { deadline, days, year: cycle, slots } = instrumentSummary(state, profile, step, "", today, year);
      const missing = slots.filter((s) => !s.records.length && own(step.author, s.opdId)).length;
      if (
        missing &&
        days !== null &&
        days <= 30 &&
        (days >= -60 || deadline?.slice(0, 4) === today.slice(0, 4))
      )
        add(`catat-${cycle}`, "tahapan", `TA ${cycle} · belum dicatat`, "Catat realisasi", deadline);
    }
    return items;
  });
}
/**
 * Kotak masuk per role (FR-04): dokumen yang menunggu pengguna, tahapan baru yang
 * terbuka dan mendekati tenggat, laporan KSKK PD, serta usulan penghargaan/sanksi.
 * Administrator sistem melihat seluruh antrean verifikasi dan penetapan.
 */
export function inbox(
  state: AppState,
  profile: Profile | null,
  today = todayWita(),
  pd = "",
): InboxItem[] {
  if (!profile) return [];
  const admin = profile.role === "Admin KSKK";
  const items: InboxItem[] = [];
  const selected = crossOpd(profile) ? pd : profile.opdId;
  const visible = (id: string | null) => id === null || (selected ? id === selected : crossOpd(profile));
  const opd = state.opd.filter((o) => visible(o.id));
  const opdIds = opd.map((o) => o.id);
  const unit = (id: string | null) =>
    id ? (state.opd.find((o) => o.id === id)?.short ?? id) : "Kabupaten";
  for (const doc of state.stageDocuments) {
    if (!visible(doc.opdId)) continue;
    const stage = state.stages.find((s) => s.id === doc.stageId);
    const role = stage && pendingRole(stage, doc);
    if (!stage || !role || decidedElsewhere(stage, doc)) continue;
    const reviewing = doc.status === "Diajukan" || doc.status === "Diverifikasi";
    if (!(admin ? reviewing : hasStageRole(profile, role, doc.opdId, true)))
      continue;
    items.push({
      key: "doc-" + doc.id,
      kind: "dokumen",
      title: stage.name,
      subtitle: `${unit(doc.opdId)} · ${cycleLabel(stage, doc.year)} · ${doc.status}`,
      action:
        doc.status === "Diajukan"
          ? stage.verifier
            ? verifyTransition(stage).label
            : approve.label
          : actionText[doc.status],
      deadline: deadlineFor(state, stage, doc.year, doc.opdId),
      href: `/kotak-masuk?doc=${doc.id}`,
    });
  }
  if (!admin) {
    // Tahun kerja aktif dan berikutnya (tenggat awal tahun berikutnya masuk 30 hari sebelumnya).
    const work = Number(state.settings.year);
    for (const year of [String(work), String(work + 1)])
      for (const slot of workSlots(state, year, opdIds, today)) {
        const cycle = slot.year;
        if (
          slot.stage.workspace ||
          slot.status !== "Belum dimulai" ||
          slot.days === null ||
          slot.days > 30 ||
          // Tahapan yang tenggatnya jatuh tahun ini tetap ditagih walau sudah lama lewat;
          // tahapan dari tahun-tahun sebelumnya hanya ditampilkan 60 hari setelah tenggat.
          (slot.days < -60 && slot.deadline?.slice(0, 4) !== today.slice(0, 4)) ||
          !hasStageRole(profile, slot.stage.author, slot.opdId, true)
        )
          continue;
        items.push({
          key: `stage-${slot.stage.id}-${cycle}-${slot.opdId}`,
          kind: "tahapan",
          title: slot.stage.name,
          subtitle: `${unit(slot.opdId)} · ${cycleLabel(slot.stage, cycle)} · tahapan terbuka`,
          action: "Mulai draf",
          deadline: slot.deadline,
          href: stageHref(slot.stage.id, { year: cycle, opdId: slot.opdId }),
        });
      }
  }
  const scoped = {
    ...state,
    opd,
    villages: state.villages.filter((v) => visible(v.opdId)),
    instrumentRecords: state.instrumentRecords.filter((r) => visible(r.opdId)),
  };
  items.push(...villageInbox(scoped, profile, today));
  items.push(...instrumentInbox(scoped, profile, today));
  for (const entry of state.apbdEntries) {
    if (!visible(entry.opdId)) continue;
    const check = checkByCode.get(entry.checkCode);
    const step = check?.steps.find((id) => id.startsWith(entry.reviewer + "."));
    const review = entry.status === "Diajukan" && reviewerFor(profile.role)?.code === entry.reviewer;
    const revise = entry.status === "Dikembalikan" && hasStageRole(profile, "OPD", entry.opdId, true);
    if (!check || !step || (!review && !revise)) continue;
    items.push({
      key: "apbd-" + entry.id, kind: "dokumen", title: entry.activity,
      subtitle: `${unit(entry.opdId)} · ${check.code} · ${check.cycle}`,
      action: review ? "Periksa bukti" : "Perbaiki subkegiatan",
      deadline: null,
      href: review ? apbdInstrumentHref(check.code, step, entry.opdId) : apbdHref(check.code, entry.opdId),
    });
  }
  for (const draft of state.approvalDrafts) {
    const review = decidesDraft(profile, draft);
    const revise = draft.status === "Dikembalikan" && ownsDraft(profile, draft, true);
    if (!visible(draft.opdId) || (!review && !revise)) continue;
    items.push({
      key: "draf-" + draft.id, kind: "dokumen", title: draft.title,
      subtitle: `${draft.opdId ? unit(draft.opdId) : draft.history[0]?.name ?? "Kabupaten"} · ${review ? "Permintaan persetujuan" : "Draf dikembalikan"}`,
      action: review ? "Setujui atau kembalikan" : "Perbaiki sesuai catatan",
      deadline: null,
      href: `${draftsHref}?draf=${encodeURIComponent(draft.id)}`,
    });
  }
  const period = previousPeriod(today);
  // Laporan KSKK PD disusun Kepala/Operator OPD; Tim Penyusun Renja tidak ditagih.
  if (profile.opdId && hasStageRole(profile, "OPD", profile.opdId, true)) {
    const report = state.reports.find(
      (r) => r.opdId === profile.opdId && r.period === period,
    );
    const kepala = profile.role === "Kepala OPD";
    if (!report || report.status === "Draf")
      items.push({
        key: "report-" + period,
        kind: "laporan",
        title: "Laporan KSKK PD " + periodLabel(period),
        subtitle: report?.recommendation
          ? "Dikembalikan Pemeriksa Pelaporan: " + report.recommendation
          : report
            ? "Draf tersimpan"
            : "Belum disusun",
        action: report ? (kepala ? "Kirim laporan" : "Lengkapi draf") : "Susun laporan",
        deadline:
          report?.dueDate ?? reportDueDate(period, state.settings.reportDueDay),
        href: `/evaluasi?tab=laporan&period=${period}`,
      });
  }
  if (hasStageRole(profile, "D09", null, !admin))
    for (const report of state.reports.filter((r) => visible(r.opdId) && r.status === "Dikirim"))
      items.push({
        key: "evaluate-" + report.id,
        kind: "evaluasi",
        title: "Evaluasi Laporan KSKK PD " + periodLabel(report.period),
        subtitle: unit(report.opdId),
        action: "Evaluasi",
        deadline: null,
        href: `/evaluasi?tab=laporan&period=${report.period}&opd=${encodeURIComponent(report.opdId)}`,
      });
  if (hasStageRole(profile, "BUPATI", null, !admin))
    for (const decision of state.decisions.filter(
      (d) => visible(d.opdId) && d.status === "Diusulkan",
    ))
      items.push({
        key: "decision-" + decision.id,
        kind: "keputusan",
        title: `Usulan ${decision.kind} · ${unit(decision.opdId)}`,
        subtitle: decision.basis,
        action: "Tetapkan atau tolak",
        deadline: null,
        href: `/evaluasi?tab=keputusan&opd=${encodeURIComponent(decision.opdId)}`,
      });
  return items.sort(
    (a, b) =>
      (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
      a.title.localeCompare(b.title),
  );
}
