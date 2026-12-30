import type seed from "@/components/sites/kskk/seed.json";
import { reviewers, type Reviewer } from "@/lib/kskk/reviewers";

export const roles = [
  "Pimpinan Daerah",
  "Sekretaris Daerah",
  "Admin KSKK",
  ...reviewers.map((r) => r.role),
  "Kepala OPD",
  "Operator OPD",
  "Inspektorat/APIP",
  "Bappeda",
  "BPKAD/TAPD",
  "Tim Penyusun Renja",
] as const;
export type Role = (typeof roles)[number];
export type Versioned = {
  version?: number;
  created_at?: string;
  updated_at?: string;
};
export type Evidence = {
  id: string;
  name: string;
  date: string;
  path: string;
  size: number;
  mime: string;
  activityId: string | null;
  lhpId: string | null;
  documentId?: string | null;
  reportId?: string | null;
  decisionId?: string | null;
  villageProgressId?: string | null;
  instrumentRecordId?: string | null;
  apbdEntryId?: string | null;
  approvalDraftId?: string | null;
};
export type EvidenceTarget =
  | { activityId: string }
  | { lhpId: string }
  | { documentId: string }
  | { reportId: string }
  | { decisionId: string }
  | { villageProgressId: string }
  | { instrumentRecordId: string }
  | { apbdEntryId: string }
  | { approvalDraftId: string };
export type ApbdEntry = Versioned & {
  id: string;
  year: string;
  opdId: string;
  checkCode: string;
  activity: string;
  completedOn: string;
  result: string;
  reviewer: Reviewer["code"];
  status: "Draf" | "Diajukan" | "Dikembalikan" | "Terverifikasi";
  reviewNote: string;
  history: HistoryEntry[];
  evidence: Evidence[];
};
/** Pejabat yang dapat dimintai persetujuan, berurutan menurut jenjang (sama dengan guard_approval_draft). */
export const draftApprovers = ["KEPALA_OPD", "BAPPEDA", "BPKAD", "APIP", "SEKDA", "BUPATI"] as const;
/** Dokumen di luar tahapan resmi yang dimintakan persetujuan pimpinan (tabel approval_drafts). */
export type ApprovalDraft = Versioned & {
  id: string;
  /** PD pengusul; null untuk akun tingkat kabupaten. Diisi database dari profil pembuatnya. */
  opdId: string | null;
  createdBy: string | null;
  title: string;
  note: string;
  approvers: (typeof draftApprovers)[number][];
  /** Jumlah persetujuan yang sudah diberikan; giliran berikutnya approvers[step]. */
  step: number;
  status: "Draf" | "Diajukan" | "Dikembalikan" | "Disetujui";
  reviewNote: string;
  history: HistoryEntry[];
  evidence: Evidence[];
};
/** Peran pada tahapan KSKK; dipetakan ke role akun oleh private.has_stage_role. */
export type StageRole =
  | "BUPATI"
  | Reviewer["code"]
  | "TIM"
  | "TIM_RENJA"
  | "SEKDA"
  | "BAPPEDA"
  | "BPKAD"
  | "APIP"
  | "OPD"
  | "KEPALA_OPD";
export type Stage = Versioned & {
  id: string;
  phase: "perencanaan" | "penganggaran" | "pelaksanaan" | "pelaporan";
  dimension: string;
  reference: string;
  sort: number;
  name: string;
  output: string;
  scope: "daerah" | "opd" | "desa";
  author: StageRole;
  verifier: StageRole | null;
  approver: StageRole;
  yearOffset: number;
  /** "periode": sekali per masa jabatan KDH (RPJMD, Renstra); tahun dokumennya tahun pelantikan. */
  cycle?: "tahunan" | "periode";
  /** Acuan tenggat relatif: "pelantikan" atau id tahapan yang tanggal penetapannya menjadi acuan. */
  dueAnchor?: string | null;
  dueOffset?: number | null;
  dueUnit?: "hari" | "bulan" | null;
  dueMonth: number | null;
  dueDay: number | null;
  dueNote: string;
  prerequisites: string[];
  workspace: string | null;
};
export const documentStatuses = [
  "Draf",
  "Diajukan",
  "Revisi",
  "Diverifikasi",
  "Ditetapkan",
] as const;
export type DocumentStatus = (typeof documentStatuses)[number];
export type HistoryEntry = {
  at: string;
  by: string | null;
  name: string;
  role: string;
  from: string | null;
  to: string;
  note: string;
};
export type StageDocument = Versioned & {
  id: string;
  stageId: string;
  year: string;
  opdId: string | null;
  title: string;
  note: string;
  reviewNote: string;
  decreeNumber: string;
  status: DocumentStatus;
  submittedAt?: string | null;
  verifiedAt?: string | null;
  approvedAt?: string | null;
  /** Dokumen asal yang berkasnya dibawa (Rancangan Akhir untuk Penetapan Renja PD); diisi database. */
  sourceId?: string | null;
  history: HistoryEntry[];
  evidence: Evidence[];
};
export type StageUnlock = {
  id: string;
  stageId: string;
  year: string;
  opdId: string | null;
  reason: string;
  created_by?: string | null;
  created_at?: string;
};
export type Village = Versioned & {
  id: string;
  name: string;
  district: string;
  /** Perangkat daerah pembina yang mencatat dan memverifikasi laporan desa. */
  opdId: string;
};
export type VillageProgress = Versioned & {
  id: string;
  villageId: string;
  stageId: string;
  year: string;
  completedOn: string;
  documentNumber: string;
  note: string;
  status: "Dilaporkan" | "Dikembalikan" | "Terverifikasi";
  reviewNote: string;
  verifiedAt?: string | null;
  history: HistoryEntry[];
  evidence: Evidence[];
};
export const frequencies = ["tahunan", "semester", "caturwulan", "triwulan", "bulanan"] as const;
export type Frequency = (typeof frequencies)[number];
/** Langkah Instrumen Monev yang dicatat di aplikasi (tabel instrument_steps); isinya diubah Administrator. */
export type InstrumentStep = Versioned & {
  id: string;
  dimension: string;
  groupId: string;
  sort: number;
  no: string;
  name: string;
  variable: string;
  evidence: string;
  deadline: string;
  target: string;
  scope: "daerah" | "opd";
  author: StageRole;
  approver: StageRole;
  frequency: Frequency;
  /** Objek yang dicatat berulang, mis. "Paket pekerjaan"; kosong bila satu catatan per periode. */
  objectLabel: string;
  yearOffset: number;
  dueMonth: number | null;
  dueDay: number | null;
  active: boolean;
};
/** Tanggal pada Isian Awal yang menjadi dasar tanggal batas. */
export type DueInput = "pelantikan" | "pemenang" | "kontrak" | "spmk" | "selesai" | "lhp";
/**
 * Aturan tanggal batas. date: tanggal di tahun pengisian. days, months, workdays: dihitung dari tanggal `from`;
 * `plus` menambahkan masa pemeliharaan dalam hari. share: `from` ditambah `percent` persen jarak ke `to`, dibulatkan.
 */
export type DueRule =
  | { kind: "date"; month: number; day: number }
  | { kind: "days"; from: DueInput; days: number; plus?: "pemeliharaan" }
  | { kind: "months"; from: DueInput; months: number }
  | { kind: "workdays"; from: DueInput; days: number }
  | { kind: "share"; from: DueInput; to: DueInput; percent: number };
/** Satu baris tabel instrument_stages. */
export type InstrumentStage = Versioned & {
  id: string;
  stepId: string;
  position: number;
  no: string;
  name: string;
  output: string;
  /** Teks batas waktu, untuk tahap yang tanggalnya tidak dapat dihitung. */
  deadline: string;
  dueRule: DueRule | null;
  /** Tanggal usulan, belum ada di dokumen resmi (huruf miring cokelat di Excel). */
  proposedDate: boolean;
  responsible: string;
  basis: string;
  /** Tahap hasil akhir yang dinilai, satu per langkah. */
  final: boolean;
  /** Tahap bertanda "bila": bila tidak terjadi, tanggal tetap diisi dan Kendala ditulis "Tidak ada". */
  conditional: boolean;
  teamNote: string;
};
/**
 * Isian satu tahap (tabel instrument_stage_entries): tanggal selesai, bukti, dan kendala untuk satu tahun kerja, unit,
 * dan objek. Hanya tahap hasil akhir yang berstatus dan diperiksa pemeriksa dimensi.
 */
export type InstrumentStageEntry = Versioned & {
  id: string;
  stageId: string;
  stepId: string;
  year: string;
  opdId: string | null;
  object: string;
  completedOn: string;
  /** Bukti: nama atau nomor dokumen; wajib pada tahap hasil akhir. */
  document: string;
  /** Kendala. */
  obstacle: string;
  status: "Dilaporkan" | "Dikembalikan" | "Terverifikasi" | null;
  reviewNote: string;
  verifiedAt?: string | null;
  history: HistoryEntry[];
};
export type InstrumentRecord = Versioned & {
  id: string;
  stepId: string;
  year: string;
  opdId: string | null;
  period: string;
  object: string;
  completedOn: string;
  document: string;
  note: string;
  status: "Dilaporkan" | "Dikembalikan" | "Terverifikasi";
  reviewNote: string;
  verifiedAt?: string | null;
  history: HistoryEntry[];
  evidence: Evidence[];
};
/** Skor instrumen: 100 tepat waktu/lengkap, 50 terlambat s.d. 7 hari/sebagian, 0 lebih dari 7 hari/tidak ada. */
export type Score = 0 | 50 | 100;
/** Skor satu pelaksanaan langkah instrumen. Tanpa periode dan catatan, skornya berlaku untuk seluruh langkah. */
export type InstrumentScore = Versioned & {
  id: string;
  stepId: string;
  /** Tahun kerja penilaian, bukan siklus TA dokumennya. */
  year: string;
  opdId: string | null;
  period: string;
  recordId: string | null;
  /** Salah: tidak berlaku bagi unit ini dan dikeluarkan dari penyebut. */
  applicable: boolean;
  /** Null berarti belum dinilai, bukan nol. */
  speed: Score | null;
  accuracy: Score | null;
  note: string;
  history: HistoryEntry[];
};
export type ReportCategory = "Sesuai Rencana" | "Perlu Perhatian" | "Deviasi";
export type KskkReport = Versioned & {
  id: string;
  opdId: string;
  period: string;
  dueDate?: string | null;
  status: "Draf" | "Dikirim" | "Dievaluasi";
  note: string;
  budget?: number | null;
  physical?: number | null;
  speed?: number | null;
  accuracy?: number | null;
  value?: number | null;
  weights?: number[] | null;
  activities?: number | null;
  category: ReportCategory | null;
  recommendation: string;
  submittedAt?: string | null;
  evaluatedAt?: string | null;
  history: HistoryEntry[];
  evidence: Evidence[];
};
export type KskkDecision = Versioned & {
  id: string;
  kind: "Penghargaan" | "Sanksi";
  period: string;
  opdId: string;
  recipient: string;
  basis: string;
  status: "Diusulkan" | "Ditetapkan" | "Ditolak";
  decreeNumber: string;
  decisionNote: string;
  proposedAt?: string | null;
  decidedAt?: string | null;
  history: HistoryEntry[];
  evidence: Evidence[];
};
export type Settings = Versioned & {
  region: string;
  year: string;
  weights: number[];
  ewsThresholds: number[];
  warningDays: number;
  criticalDays: number;
  reportDueDay: number;
  /** Tanggal pelantikan KDH: acuan siklus dan tenggat RPJMD serta Renstra PD. */
  inaugurationDate: string | null;
};
export type Activity = Omit<(typeof seed.activities)[number], "evidence"> &
  Versioned & { evidence: Evidence[] };
export type Organization = {
  id: string;
  sotkNo?: number | null;
  type?: string | null;
  name: string;
  short: string;
  head: string;
  budget: number;
  scores: number[];
};
export type SectionRow = Versioned & {
  id: string;
  module: string;
  section: string;
  opdId: string | null;
  code: string;
  description: string;
  unit: string;
  value: string;
  period: string;
  status: string;
};
export type Profile = {
  id: string;
  name: string;
  role: Role;
  opdId: string | null;
  active: boolean;
  /** Dimensi Instrumen Monev yang diperiksa Kepala PD ini selain memimpin PD-nya. */
  reviewDimensions?: Reviewer["code"][];
};
export type AppState = {
  activities: Activity[];
  milestones: ((typeof seed.milestones)[number] & Versioned)[];
  warnings: ((typeof seed.warnings)[number] & Versioned)[];
  procurement: ((typeof seed.procurement)[number] & Versioned)[];
  lhp: (Omit<(typeof seed.lhp)[number], "evidence"> &
    Versioned & { evidence: Evidence[] })[];
  notifications: ((typeof seed.notifications)[number] & {
    created_at: string;
  })[];
  settings: Settings;
  opd: Organization[];
  sections: SectionRow[];
  stages: Stage[];
  stageDocuments: StageDocument[];
  stageUnlocks: StageUnlock[];
  reports: KskkReport[];
  decisions: KskkDecision[];
  villages: Village[];
  villageProgress: VillageProgress[];
  instrumentSteps: InstrumentStep[];
  /** Tahapan kerja setiap langkah (tabel instrument_stages), hanya dibaca. */
  instrumentStages: InstrumentStage[];
  instrumentStageEntries: InstrumentStageEntry[];
  instrumentRecords: InstrumentRecord[];
  instrumentScores: InstrumentScore[];
  apbdEntries: ApbdEntry[];
  apbdAvailable: boolean;
  approvalDrafts: ApprovalDraft[];
  draftsAvailable: boolean;
};
export const defaultSettings: Settings = {
  region: "Pemerintah Daerah",
  year: "2026",
  weights: [25, 25, 25, 25],
  ewsThresholds: [5, 10, 20],
  warningDays: 7,
  criticalDays: 2,
  reportDueDay: 10,
  inaugurationDate: null,
};
export function emptyState(): AppState {
  return {
    activities: [],
    milestones: [],
    warnings: [],
    procurement: [],
    lhp: [],
    notifications: [],
    opd: [],
    sections: [],
    stages: [],
    stageDocuments: [],
    stageUnlocks: [],
    reports: [],
    decisions: [],
    villages: [],
    villageProgress: [],
    instrumentSteps: [],
    instrumentStages: [],
    instrumentStageEntries: [],
    instrumentRecords: [],
    instrumentScores: [],
    apbdEntries: [],
    apbdAvailable: true,
    approvalDrafts: [],
    draftsAvailable: true,
    settings: { ...defaultSettings },
  };
}
