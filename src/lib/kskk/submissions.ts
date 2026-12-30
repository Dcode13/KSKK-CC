import type { AppState, Profile } from "@/lib/supabase/types";
import { checkByCode } from "./apbd";
import { reviewerStages } from "./reviewer-uploads";
import { reviewerFor, type Reviewer } from "./reviewers";
import {
  canReview, cycleFor, cycleLabel, deadlineFor, documentActions, periodLabel, periodYear,
} from "./workflow";

/** Satu PD dihitung sekali sejak pengiriman pertama, termasuk yang perlu diperbaiki. */
export function submissionGroups(state: AppState, work: string, dimension?: Reviewer, phase = "") {
  const sent = new Set<string>();
  const matches = (id: string) => !dimension || id.startsWith(dimension.code + ".");
  for (const entry of state.apbdEntries) {
    const check = checkByCode.get(entry.checkCode);
    if (entry.status === "Draf" || entry.year !== work || !check?.steps.some(matches)) continue;
    if (!phase || check.phase.id === phase) sent.add(entry.opdId);
  }

  if (!phase) {
    const steps = new Map(state.instrumentSteps.map((step) => [step.id, step]));
    for (const record of state.instrumentRecords) {
      const step = steps.get(record.stepId);
      if (record.opdId && step?.active && matches(step.id) && record.year === cycleFor(step, work))
        sent.add(record.opdId);
    }
    for (const entry of state.instrumentStageEntries) {
      if (entry.opdId && entry.status && entry.year === work && matches(entry.stepId) && steps.get(entry.stepId)?.active !== false)
        sent.add(entry.opdId);
    }

    const sources = dimension && reviewerStages(dimension);
    const stages = new Map(state.stages.map((stage) => [stage.id, stage]));
    for (const doc of state.stageDocuments) {
      if (!doc.opdId || doc.status === "Draf" || (sources && !sources.has(doc.stageId))) continue;
      const stage = stages.get(doc.stageId);
      if (!stage) continue;
      if (stage.cycle === "periode") {
        const period = periodYear(state.settings);
        if (doc.year !== period || (deadlineFor(state, stage, period, doc.opdId)?.slice(0, 4) ?? period) !== work) continue;
      } else if (doc.year !== cycleFor(stage, work)) continue;
      sent.add(doc.opdId);
    }
    const villages = new Map(state.villages.map((v) => [v.id, v.opdId]));
    for (const row of state.villageProgress) {
      const stage = stages.get(row.stageId);
      const unit = villages.get(row.villageId);
      if (stage && unit && (!sources || sources.has(stage.id)) && row.year === cycleFor(stage, work)) sent.add(unit);
    }
    if (matches("D08.03")) {
      for (const row of state.lhp)
        if (row.date.startsWith(work + "-") && (row.action.trim() || row.evidence.length)) sent.add(row.opdId);
    }
    if (matches("D09.01")) {
      // Laporan yang dikembalikan D09 kembali berstatus Draf, tetapi menyimpan waktu kirim.
      for (const report of state.reports)
        if ((report.status !== "Draf" || report.submittedAt) && report.period.startsWith(work + "-")) sent.add(report.opdId);
    }
  }

  const units = [...state.opd].sort((a, b) => a.short.localeCompare(b.short, "id"));
  return { submitted: units.filter((o) => sent.has(o.id)), missing: units.filter((o) => !sent.has(o.id)) };
}

export type Approval = {
  kind: "document" | "record" | "stage" | "apbd" | "report" | "decision";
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
    for (const d of state.decisions)
      if (d.status === "Diusulkan") items.push({
        kind: "decision", id: d.id, title: "Usulan " + d.kind, unit: unit(d.opdId),
        detail: [d.recipient, periodLabel(d.period)].filter(Boolean).join(" · "), action: "Tetapkan atau tolak",
      });
  }
  return items;
}
