// Aturan alur kerja KSKK di sisi klien. Database menegakkan aturan yang sama
// (supabase/migrations/202612100004_workflow.sql); fungsi di sini menentukan
// apa yang ditampilkan dan tombol mana yang tersedia bagi pengguna.
import { allowedTypes, organizationScores } from "@/lib/supabase/repository";
import type {
  AppState,
  DocumentStatus,
  KskkReport,
  Organization,
  Profile,
  ReportCategory,
  Role,
  Stage,
  StageDocument,
  StageRole,
} from "@/lib/supabase/types";

export const todayWita = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Makassar" });

const roleLabels: Record<Role, string> = {
  "Pimpinan Daerah": "Bupati",
  "Sekretaris Daerah": "Sekretaris Daerah",
  "Admin KSKK": "Administrator Sistem",
  "Tim Pengendali KSKK": "Tim Pengendali KSKK",
  "Kepala OPD": "Kepala Perangkat Daerah",
  "Operator OPD": "Operator PD / Tim Penyusun Renja",
  "Inspektorat/APIP": "Inspektorat (APIP)",
  Bappeda: "Bappeda",
  "BPKAD/TAPD": "BPKAD / TAPD",
  "Tim Penyusun Renja": "Tim Penyusun Renja PD",
};
export const roleLabel = (role: string) =>
  roleLabels[role as Role] ?? role;

export const stageRoleLabels: Record<StageRole, string> = {
  BUPATI: "Bupati",
  SEKDA: "Sekda",
  TIM: "Tim Pengendali",
  TIM_RENJA: "Tim Penyusun Renja",
  BAPPEDA: "Bappeda",
  BPKAD: "BPKAD/TAPD",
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
    pic: "Bappeda / Kepala PD",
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

/** Halaman unggah dokumen Renja untuk seluruh role (menu Perencanaan & Penganggaran). */
export const planningDocumentsHref = "/perencanaan?section=dokumen-perencanaan";
export const calendarHref = "/kalender";

/**
 * Tautan ke satu tahapan: langkah Renja dikerjakan di Dokumen Perencanaan, tahapan lain dari
 * Kalender KSKK. Dengan `open`, halaman tujuan langsung membuka dokumen tahapan tersebut.
 */
export function stageHref(
  stageId: string,
  open?: { year: string; opdId: string | null },
) {
  const renja = renjaSteps.some((step) => step.id === stageId);
  const query = new URLSearchParams(renja ? { section: "dokumen-perencanaan" } : {});
  if (open) {
    query.set("year", open.year);
    query.set("stage", stageId);
    if (open.opdId) query.set("opd", open.opdId);
  }
  const path = renja ? "/perencanaan" : calendarHref;
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

const yearLabel = (offset: number) =>
  offset === 0 ? "N" : offset > 0 ? `N+${offset}` : `N${offset}`;
/** Waktu pelaksanaan bergaya tabel pedoman ("Paling lambat 1 Februari N-1") dari tenggat yang berlaku. */
export function stageTiming(
  stage: Pick<Stage, "dueMonth" | "dueDay" | "yearOffset">,
  alongside?: string,
) {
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
  renjaSteps.find((step) => step.id === stage.id)?.output ?? stage.name;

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
  [
    "Pimpinan Daerah",
    "Sekretaris Daerah",
    "Bappeda",
    "BPKAD/TAPD",
    "Tim Penyusun Renja",
  ].includes(profile.role);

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
    case "TIM":
      return profile.role === "Tim Pengendali KSKK";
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
  }
}
export const isController = (profile: Profile | null) =>
  hasStageRole(profile, "TIM", null);

const pad = (n: number) => String(n).padStart(2, "0");
/** Tenggat tahapan untuk siklus tahun anggaran `year` (N), memakai offset N-1/N/N+1. */
export function stageDeadline(stage: Stage, year: string): string | null {
  if (stage.dueMonth == null || stage.dueDay == null) return null;
  const y = Number(year) + stage.yearOffset;
  const last = new Date(Date.UTC(y, stage.dueMonth, 0)).getUTCDate();
  return `${y}-${pad(stage.dueMonth)}-${pad(Math.min(stage.dueDay, last))}`;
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
export function slotFor(
  state: Pick<AppState, "stages" | "stageDocuments" | "stageUnlocks" | "opd">,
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
  const deadline = stageDeadline(stage, year);
  // Rancangan Akhir selesai di tingkat PD saat diverifikasi Bappeda; penetapannya mengikuti tenggat
  // Penetapan Renja PD.
  const forwarded =
    stage.id === forwardedStage &&
    (document?.status === "Diverifikasi" || document?.status === "Ditetapkan");
  const finished =
    ((forwarded && document?.verifiedAt) || document?.approvedAt)?.slice(0, 10) ?? null;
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

/** Slot seluruh tahapan yang tenggatnya jatuh pada tahun kerja tersebut. */
export function workSlots(
  state: Pick<AppState, "stages" | "stageDocuments" | "stageUnlocks" | "opd">,
  work: string,
  opdIds: string[],
  today = todayWita(),
) {
  return state.stages.flatMap((stage) =>
    (stage.scope === "daerah" ? [null] : opdIds).map((opd) =>
      slotFor(state, stage, cycleFor(stage, work), opd, today),
    ),
  );
}

/** Slot per tahapan: satu untuk tahapan se-kabupaten, satu per OPD untuk tahapan PD. */
export function slotsFor(
  state: Pick<AppState, "stages" | "stageDocuments" | "stageUnlocks" | "opd">,
  year: string,
  opdIds: string[],
  today = todayWita(),
) {
  return state.stages.flatMap((stage) =>
    (stage.scope === "daerah" ? [null] : opdIds).map((opd) =>
      slotFor(state, stage, year, opd, today),
    ),
  );
}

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
/**
 * Kotak masuk per role (FR-04): dokumen yang menunggu pengguna, tahapan baru yang
 * terbuka dan mendekati tenggat, laporan KSKK PD, serta usulan penghargaan/sanksi.
 * Administrator sistem melihat seluruh antrean verifikasi dan penetapan.
 */
export function inbox(
  state: AppState,
  profile: Profile | null,
  today = todayWita(),
): InboxItem[] {
  if (!profile) return [];
  const admin = profile.role === "Admin KSKK";
  const items: InboxItem[] = [];
  const opdIds = crossOpd(profile)
    ? state.opd.map((o) => o.id)
    : profile.opdId
      ? [profile.opdId]
      : [];
  const unit = (id: string | null) =>
    id ? (state.opd.find((o) => o.id === id)?.short ?? id) : "Kabupaten";
  for (const doc of state.stageDocuments) {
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
      subtitle: `${unit(doc.opdId)} · TA ${doc.year} · ${doc.status}`,
      action:
        doc.status === "Diajukan"
          ? stage.verifier
            ? verifyTransition(stage).label
            : approve.label
          : actionText[doc.status],
      deadline: stageDeadline(stage, doc.year),
      href: `/alur-kerja?doc=${doc.id}`,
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
          subtitle: `${unit(slot.opdId)} · TA ${cycle} · tahapan terbuka`,
          action: "Mulai draf",
          deadline: slot.deadline,
          href: stageHref(slot.stage.id, { year: cycle, opdId: slot.opdId }),
        });
      }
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
          ? "Dikembalikan Tim Pengendali: " + report.recommendation
          : report
            ? "Draf tersimpan"
            : "Belum disusun",
        action: report ? (kepala ? "Kirim laporan" : "Lengkapi draf") : "Susun laporan",
        deadline:
          report?.dueDate ?? reportDueDate(period, state.settings.reportDueDay),
        href: `/evaluasi?tab=laporan&period=${period}`,
      });
  }
  if (hasStageRole(profile, "TIM", null, !admin))
    for (const report of state.reports.filter((r) => r.status === "Dikirim"))
      items.push({
        key: "evaluate-" + report.id,
        kind: "evaluasi",
        title: "Evaluasi Laporan KSKK PD " + periodLabel(report.period),
        subtitle: unit(report.opdId),
        action: "Evaluasi",
        deadline: null,
        href: `/evaluasi?tab=laporan&period=${report.period}`,
      });
  if (hasStageRole(profile, "BUPATI", null, !admin))
    for (const decision of state.decisions.filter(
      (d) => d.status === "Diusulkan",
    ))
      items.push({
        key: "decision-" + decision.id,
        kind: "keputusan",
        title: `Usulan ${decision.kind} · ${unit(decision.opdId)}`,
        subtitle: decision.basis,
        action: "Tetapkan atau tolak",
        deadline: null,
        href: "/evaluasi?tab=keputusan",
      });
  return items.sort(
    (a, b) =>
      (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
      a.title.localeCompare(b.title),
  );
}
