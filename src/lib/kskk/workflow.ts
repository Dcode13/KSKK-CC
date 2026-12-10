// Aturan alur kerja KSKK di sisi klien. Database menegakkan aturan yang sama
// (supabase/migrations/202612100004_workflow.sql); fungsi di sini menentukan
// apa yang ditampilkan dan tombol mana yang tersedia bagi pengguna.
import { organizationScores } from "@/lib/supabase/repository";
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
  "Operator OPD": "Operator Perangkat Daerah",
  "Inspektorat/APIP": "Inspektorat (APIP)",
  Bappeda: "Bappeda",
  "BPKAD/TAPD": "BPKAD / TAPD",
};
export const roleLabel = (role: string) =>
  roleLabels[role as Role] ?? role;

export const stageRoleLabels: Record<StageRole, string> = {
  BUPATI: "Bupati",
  SEKDA: "Sekda",
  TIM: "Tim Pengendali",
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

/** Tabel "Rencana Kerja Perangkat Daerah" pada pedoman KSKK: enam langkah dan penanggung jawabnya. */
export const renjaSteps = [
  { id: "se-renja", short: "SE Bupati", pic: "Bupati" },
  { id: "sop-rkpd-renja", short: "SOP", pic: "Sekretaris Daerah" },
  { id: "sk-tim-renja-pd", short: "Tim Penyusun", pic: "Kepala PD" },
  { id: "rancangan-renja-pd", short: "Rancangan Awal", pic: "Tim Penyusun Renja PD" },
  { id: "rancangan-akhir-renja-pd", short: "Rancangan Akhir", pic: "Bappeda / Kepala PD" },
  { id: "renja-pd", short: "Penetapan Renja", pic: "Bupati" },
] as const;

/** Dokumen alur Renja (SE, SOP, SK Tim, rancangan, Keputusan Bupati) diunggah sebagai PDF. */
export const pdfOnly = (stage: Pick<Stage, "id">) =>
  renjaSteps.some((step) => step.id === stage.id);

/** Berkas dokumen tahapan yang dipilih pengguna: null bila sah, selain itu pesan kesalahannya. */
export function documentFileError(file: File | null | undefined, pdf: boolean) {
  if (!file) return pdf ? "Pilih berkas PDF dokumen." : "Pilih berkas dokumen.";
  if (pdf && file.type !== "application/pdf")
    return "Dokumen tahapan Renja harus berupa PDF.";
  if (file.size === 0 || file.size > 10 * 1024 * 1024)
    return "Ukuran berkas harus 1 byte sampai 10 MB.";
  return null;
}

/** Renja disusun pada tahun N-1: pada tahun kerja 2027 disusun Renja TA 2028. */
export const renjaYear = (work: string) => String(Number(work) + 1);

/** Pimpinan dan verifikator lintas OPD membaca seluruh data, tetapi tidak mengubah data operasional. */
export const readsOnly = (profile: Profile | null) =>
  !!profile &&
  ["Pimpinan Daerah", "Sekretaris Daerah", "Bappeda", "BPKAD/TAPD"].includes(
    profile.role,
  );

/** Role lintas OPD dapat membaca seluruh perangkat daerah. */
export const crossOpd = (profile: Profile | null) =>
  !!profile && !["Kepala OPD", "Operator OPD"].includes(profile.role);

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
  const finished = document?.approvedAt
    ? document.approvedAt.slice(0, 10)
    : null;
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
  tone: "primary" | "danger";
};
/** Cermin private.guard_stage_document: perpindahan status yang boleh dilakukan pengguna. */
export function documentActions(
  stage: Stage,
  doc: StageDocument,
  profile: Profile | null,
): Transition[] {
  const can = (code: StageRole) => hasStageRole(profile, code, doc.opdId);
  const approve: Transition = {
    to: "Ditetapkan",
    label: "Tetapkan",
    decree: true,
    tone: "primary",
  };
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
        return can(stage.verifier)
          ? [
              {
                to: "Diverifikasi",
                label: "Verifikasi",
                note: "optional",
                tone: "primary",
              },
              revise,
            ]
          : [];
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
/** Cermin private.can_access_attachment untuk dokumen tahapan. */
export const canAttachDocument = (
  stage: Stage,
  doc: StageDocument,
  profile: Profile | null,
) =>
  doc.status !== "Ditetapkan" &&
  [stage.author, stage.approver, stage.verifier].some(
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
    if (!stage || !role) continue;
    const reviewing = doc.status === "Diajukan" || doc.status === "Diverifikasi";
    if (!(admin ? reviewing : hasStageRole(profile, role, doc.opdId, true)))
      continue;
    items.push({
      key: "doc-" + doc.id,
      kind: "dokumen",
      title: stage.name,
      subtitle: `${unit(doc.opdId)} · TA ${doc.year} · ${doc.status}`,
      action:
        doc.status === "Diajukan" && !stage.verifier
          ? "Tetapkan"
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
          href: `/alur-kerja?tab=kalender&year=${cycle}&stage=${slot.stage.id}${slot.opdId ? "&opd=" + slot.opdId : ""}`,
        });
      }
  }
  const period = previousPeriod(today);
  if (profile.opdId && !crossOpd(profile)) {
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
