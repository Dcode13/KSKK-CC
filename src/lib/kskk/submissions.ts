import type { AppState, Evidence, EvidenceTarget, HistoryEntry, Profile } from "@/lib/supabase/types";
import { checkByCode, type ApbdCheck } from "./apbd";
import { reviewerStages } from "./reviewer-uploads";
import { dimensions, partOfStage, recordedIn } from "./monev-catalog";
import { reviewerFor, supportingStages, type Reviewer } from "./reviewers";
import {
  canReview, cycleFor, cycleLabel, deadlineFor, decidesDraft, documentActions, periodLabel, periodYear, witaDate,
} from "./workflow";

export type SubmissionState = "proses" | "perbaikan" | "selesai";
/** Satu kiriman PD atau kabupaten yang sudah masuk; draf tidak termasuk. */
export type Submission = {
  key: string;
  /** Null untuk dokumen tingkat kabupaten. */
  opdId: string | null;
  title: string;
  detail: string;
  /** Status asli pada tabel sumbernya. */
  status: string;
  state: SubmissionState;
  /** Tanggal kirim pertama (WITA, yyyy-mm-dd). */
  sentOn: string;
  files: Evidence[];
  /** Null bila sumbernya hanya mencatat nama atau nomor dokumen. */
  target: EvidenceTarget | null;
  /** Kelompok instrumen pada dimensi yang diminta. */
  groups: string[];
};

const stateOf = (status: string): SubmissionState =>
  ["Terverifikasi", "Ditetapkan", "Dievaluasi", "Selesai"].includes(status) ? "selesai"
    : ["Dikembalikan", "Revisi", "Draf"].includes(status) ? "perbaikan" : "proses";
const day = (at: string) => (at.length > 10 ? witaDate(at) : at);
export const firstSent = (history: HistoryEntry[] | undefined, fallback: string) =>
  day(history?.find((h) => ["Diajukan", "Dilaporkan", "Dikirim"].includes(h.to))?.at ?? fallback);

/** Kelompok instrumen yang dinaungi satu tahapan pada dimensi ini. */
function groupsOfStage(reviewer: Reviewer) {
  const byStage = new Map<string, Set<string>>();
  const add = (stage: string, group: string) => byStage.set(stage, (byStage.get(stage) ?? new Set()).add(group));
  for (const group of dimensions.find((d) => "D" + d.no === reviewer.code)!.groups)
    for (const stage of supportingStages(group, reviewer)) add(stage, group.id);
  for (const [step, list] of Object.entries(recordedIn))
    if (step.startsWith(reviewer.code + ".")) for (const stage of list) add(stage, step.slice(0, 6));
  for (const [step, stage] of Object.entries(partOfStage))
    if (step.startsWith(reviewer.code + ".")) add(stage, step.slice(0, 6));
  return byStage;
}

/** Semua kiriman satu tahun kerja, untuk grafik dan daftar bukti yang memakai hitungan yang sama. */
export function submissions(state: AppState, work: string, dimension?: Reviewer, phase = ""): Submission[] {
  const items: Submission[] = [];
  const matches = (id: string) => !dimension || id.startsWith(dimension.code + ".");
  const groupsOf = (ids: readonly string[]) => (dimension ? [...new Set(ids.filter(matches).map((id) => id.slice(0, 6)))] : []);
  const add = (item: Omit<Submission, "state">, status = item.status) => items.push({ ...item, state: stateOf(status) });

  for (const entry of state.apbdEntries) {
    const check = checkByCode.get(entry.checkCode);
    if (entry.status === "Draf" || entry.year !== work || !check?.steps.some(matches)) continue;
    if (!phase || check.phase.id === phase) add({
      key: "apbd-" + entry.id, opdId: entry.opdId, title: entry.activity, detail: `${check.code} · ${check.cycle}`,
      status: entry.status, sentOn: firstSent(entry.history, entry.created_at ?? entry.completedOn),
      files: entry.evidence, target: { apbdEntryId: entry.id }, groups: groupsOf(check.steps),
    });
  }
  if (phase) return items;

  const steps = new Map(state.instrumentSteps.map((step) => [step.id, step]));
  for (const record of state.instrumentRecords) {
    const step = steps.get(record.stepId);
    if (step?.active && matches(step.id) && record.year === cycleFor(step, work)) add({
      key: "catatan-" + record.id, opdId: record.opdId, title: record.document || step.name,
      detail: [step.name, record.object, "TA " + record.year].filter(Boolean).join(" · "), status: record.status,
      sentOn: firstSent(record.history, record.created_at ?? record.completedOn),
      files: record.evidence, target: { instrumentRecordId: record.id }, groups: groupsOf([step.id]),
    });
  }
  const finals = new Map(state.instrumentStages.map((stage) => [stage.id, stage.name]));
  for (const entry of state.instrumentStageEntries) {
    if (entry.status && entry.year === work && matches(entry.stepId) && steps.get(entry.stepId)?.active !== false) add({
      key: "tahap-" + entry.id, opdId: entry.opdId, title: entry.document,
      detail: [finals.get(entry.stageId), entry.object, "Tahun kerja " + entry.year].filter(Boolean).join(" · "),
      status: entry.status, sentOn: firstSent(entry.history, entry.created_at ?? entry.completedOn),
      files: [], target: null, groups: groupsOf([entry.stepId]),
    });
  }

  const sources = dimension && reviewerStages(dimension);
  const stageGroups = dimension && groupsOfStage(dimension);
  const ofStage = (id: string) => [...(stageGroups?.get(id) ?? [])];
  const stages = new Map(state.stages.map((stage) => [stage.id, stage]));
  for (const doc of state.stageDocuments) {
    if (doc.status === "Draf" || (sources && !sources.has(doc.stageId))) continue;
    const stage = stages.get(doc.stageId);
    if (!stage) continue;
    if (stage.cycle === "periode") {
      const period = periodYear(state.settings);
      if (doc.year !== period || (deadlineFor(state, stage, period, doc.opdId)?.slice(0, 4) ?? period) !== work) continue;
    } else if (doc.year !== cycleFor(stage, work)) continue;
    add({
      key: "dokumen-" + doc.id, opdId: doc.opdId, title: doc.title || stage.name,
      detail: [stage.name !== doc.title && stage.name, cycleLabel(stage, doc.year)].filter(Boolean).join(" · "),
      status: doc.status, sentOn: day(doc.submittedAt ?? firstSent(doc.history, doc.created_at ?? "")),
      files: doc.evidence, target: { documentId: doc.id }, groups: ofStage(stage.id),
    });
  }
  const villages = new Map(state.villages.map((v) => [v.id, v]));
  for (const row of state.villageProgress) {
    const stage = stages.get(row.stageId);
    const village = villages.get(row.villageId);
    if (stage && village && (!sources || sources.has(stage.id)) && row.year === cycleFor(stage, work)) add({
      key: "desa-" + row.id, opdId: village.opdId, title: `${stage.name} · Desa ${village.name}`,
      detail: [village.district, row.documentNumber, "TA " + row.year].filter(Boolean).join(" · "), status: row.status,
      sentOn: firstSent(row.history, row.created_at ?? row.completedOn),
      files: row.evidence, target: { villageProgressId: row.id }, groups: ofStage(stage.id),
    });
  }
  if (matches("D08.03")) {
    for (const row of state.lhp)
      if (row.date.startsWith(work + "-") && (row.action.trim() || row.evidence.length)) add({
        key: "lhp-" + row.id, opdId: row.opdId, title: row.finding, detail: `${row.id} · ${row.type}`, status: row.status,
        sentOn: row.evidence.map((e) => e.date).sort()[0] ?? row.date,
        files: row.evidence, target: { lhpId: row.id }, groups: groupsOf(["D08.03"]),
      });
  }
  if (matches("D09.01")) {
    // Laporan yang dikembalikan D09 kembali berstatus Draf, tetapi menyimpan waktu kirim.
    for (const report of state.reports)
      if ((report.status !== "Draf" || report.submittedAt) && report.period.startsWith(work + "-")) add({
        key: "laporan-" + report.id, opdId: report.opdId, title: "Laporan KSKK PD", detail: periodLabel(report.period),
        status: report.status === "Draf" ? "Dikembalikan" : report.status,
        sentOn: day(report.submittedAt ?? report.created_at ?? report.period + "-01"),
        files: report.evidence, target: { reportId: report.id }, groups: groupsOf(["D09.01"]),
      });
  }
  return items;
}

/** Satu PD dihitung sekali sejak pengiriman pertama, termasuk yang perlu diperbaiki. */
export function submissionGroups(state: AppState, work: string, dimension?: Reviewer, phase = "") {
  return groupUnits(state, submissions(state, work, dimension, phase));
}
export function groupUnits(state: Pick<AppState, "opd">, items: readonly Submission[]) {
  const sent = new Set(items.map((item) => item.opdId));
  const units = [...state.opd].sort((a, b) => a.short.localeCompare(b.short, "id"));
  return { submitted: units.filter((o) => sent.has(o.id)), missing: units.filter((o) => !sent.has(o.id)) };
}

/**
 * Dokumen P1–P6 dan L1–L6 tiap PD, satu baris per titik pantau. Titik dianggap terkirim sejak ada
 * satu subkegiatan yang bukan draf, sama seperti daftar PD yang belum mengirim di halaman tahapan.
 */
export function unitDocuments(state: Pick<AppState, "opd" | "apbdEntries">, checks: readonly ApbdCheck[]) {
  const sent = state.apbdEntries.filter((entry) => entry.status !== "Draf");
  return state.opd.map(({ id, short }) => {
    const entries = sent.filter((entry) => entry.opdId === id);
    const documents = checks.map((check) => ({ check, entries: entries.filter((entry) => entry.checkCode === check.code) }));
    return { id, short, documents, sent: documents.filter((d) => d.entries.length).length };
  }).sort((a, b) => b.sent - a.sent || a.short.localeCompare(b.short, "id"));
}
export type UnitDocuments = ReturnType<typeof unitDocuments>[number];

export const tally = (items: readonly Submission[]) => {
  const count = (state: SubmissionState) => items.filter((item) => item.state === state).length;
  return { selesai: count("selesai"), proses: count("proses"), perbaikan: count("perbaikan") };
};
/** Dua belas bulan berurutan yang berakhir pada bulan kiriman terakhir. */
export function monthlySubmissions(items: readonly Submission[], today: string) {
  const months = items.map((item) => item.sentOn.slice(0, 7)).filter(Boolean).sort();
  const [year, month] = (months.at(-1) ?? today.slice(0, 7)).split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const id = new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 7);
    return { id, count: months.filter((m) => m === id).length };
  });
}

export type Approval = {
  kind: "document" | "record" | "stage" | "apbd" | "report" | "decision" | "draft";
  id: string;
  title: string;
  unit: string;
  detail: string;
  action: string;
};

/** Semua tahun agar keputusan yang masih tertunda tidak hilang ketika grafik disaring. */
export function pendingApprovals(state: AppState, profile: Profile) {
  const items: Approval[] = [];
  const reviewer = reviewerFor(profile.role);
  const bupati = profile.role === "Pimpinan Daerah";
  if (!profile.active || (!reviewer && !bupati)) return items;
  const units = new Map(state.opd.map((o) => [o.id, o.short]));
  const unit = (id: string | null) => id ? units.get(id) ?? id : "Kabupaten";
  const stages = new Map(state.stages.map((s) => [s.id, s]));
  for (const doc of state.stageDocuments) {
    const stage = stages.get(doc.stageId);
    if (!stage) continue;
    const action = documentActions(stage, doc, profile).find((a) => a.to === "Ditetapkan" || a.to === "Diverifikasi");
    if (action) items.push({
      kind: "document", id: doc.id, title: doc.title || stage.name, unit: unit(doc.opdId),
      detail: [stage.name !== doc.title && stage.name, cycleLabel(stage, doc.year)].filter(Boolean).join(" · "),
      action: action.label,
    });
  }
  const steps = new Map(state.instrumentSteps.map((s) => [s.id, s]));
  for (const record of state.instrumentRecords) {
    const step = steps.get(record.stepId);
    if (!step?.active || record.status !== "Dilaporkan" || !canReview(profile, step, record.opdId)) continue;
    if (reviewer && !step.id.startsWith(reviewer.code + ".")) continue;
    items.push({
      kind: "record", id: record.id, title: record.document || step.name, unit: unit(record.opdId),
      detail: [step.name, record.object, "TA " + record.year].filter(Boolean).join(" · "), action: "Verifikasi",
    });
  }
  if (reviewer) {
    for (const entry of state.apbdEntries) {
      const check = checkByCode.get(entry.checkCode);
      if (entry.status !== "Diajukan" || reviewer.code !== entry.reviewer || !check?.reviewers.includes(reviewer)) continue;
      items.push({
        kind: "apbd", id: entry.id, title: entry.activity, unit: unit(entry.opdId),
        detail: check.code + " · " + check.cycle, action: "Periksa bukti",
      });
    }
    for (const row of state.instrumentStageEntries) {
      if (row.status !== "Dilaporkan" || !row.stepId.startsWith(reviewer.code + ".")) continue;
      items.push({
        kind: "stage", id: row.id, title: row.document, unit: unit(row.opdId),
        detail: [row.stepId, row.object, "Tahun kerja " + row.year].filter(Boolean).join(" · "), action: "Verifikasi",
      });
    }
  }
  if (reviewer?.code === "D09") {
    for (const r of state.reports)
      if (r.status === "Dikirim" && units.has(r.opdId)) items.push({
        kind: "report", id: r.id, title: "Laporan KSKK PD", unit: unit(r.opdId),
        detail: periodLabel(r.period), action: "Evaluasi",
      });
  }
  if (bupati) {
    for (const d of state.approvalDrafts)
      if (decidesDraft(profile, d)) items.push({
        kind: "draft", id: d.id, title: d.title, unit: d.opdId ? unit(d.opdId) : d.history[0]?.name ?? "Kabupaten",
        detail: "Draf persetujuan", action: "Setujui atau kembalikan",
      });
    for (const d of state.decisions)
      if (d.status === "Diusulkan") items.push({
        kind: "decision", id: d.id, title: "Usulan " + d.kind, unit: unit(d.opdId),
        detail: [d.recipient, periodLabel(d.period)].filter(Boolean).join(" · "), action: "Tetapkan atau tolak",
      });
  }
  return items;
}
