import type { AppState, Evidence, EvidenceTarget } from "@/lib/supabase/types";
import { dimensions, partOfStage, recordedIn } from "./monev-catalog";
import { supportingStages, type Reviewer } from "./reviewers";
import { cycleLabel, periodLabel, periodsOf } from "./workflow";
import { checkByCode } from "./apbd";

export type UploadedDocument = {
  title: string;
  detail: string;
  status: string;
  target: EvidenceTarget;
  files: Evidence[];
};

export function reviewerStages(reviewer: Reviewer) {
  const { code } = reviewer;
  const dimension = dimensions.find((d) => "D" + d.no === code)!;
  const matches = (id: string) => id.startsWith(code + ".");
  return new Set([
    ...dimension.groups.flatMap((g) => supportingStages(g, reviewer)),
    ...Object.keys(recordedIn).filter(matches).flatMap((id) => recordedIn[id]),
    ...Object.keys(partOfStage).filter(matches).map((id) => partOfStage[id]),
  ]);
}

/** Satu berkas mengikuti PD dokumen asal. Renja yang meneruskan berkas tidak dihitung dua kali. */
export function reviewerUploads(state: AppState, reviewer: Reviewer) {
  const { code } = reviewer;
  const matches = (id: string) => id.startsWith(code + ".");
  const sources = reviewerStages(reviewer);
  const steps = new Map(state.instrumentSteps.map((step) => [step.id, step]));
  const stages = new Map(state.stages.map((stage) => [stage.id, stage]));
  const villages = new Map(state.villages.map((v) => [v.id, v]));
  const byUnit = new Map<string | null, UploadedDocument[]>();
  const add = (opdId: string | null, document: UploadedDocument) => {
    if (!document.files.length) return;
    const documents = byUnit.get(opdId) ?? [];
    documents.push(document);
    byUnit.set(opdId, documents);
  };

  for (const entry of state.apbdEntries) {
    const check = checkByCode.get(entry.checkCode);
    if (entry.status === "Draf" || !check?.steps.some(matches)) continue;
    add(entry.opdId, {
      title: entry.activity,
      detail: `${check.code} · ${check.cycle} · Pemeriksa ${entry.reviewer}`,
      status: entry.status,
      target: { apbdEntryId: entry.id },
      files: entry.evidence,
    });
  }
  for (const r of state.instrumentRecords) {
    if (!matches(r.stepId) || !r.evidence.length) continue;
    const step = steps.get(r.stepId);
    const period = step && r.period
      ? periodsOf(step.frequency).find((p) => p.id === r.period)?.label
      : null;
    add(r.opdId, {
      title: r.document,
      detail: [r.stepId, step?.name, r.object, period || r.period, "TA " + r.year].filter(Boolean).join(" · "),
      status: r.status,
      target: { instrumentRecordId: r.id },
      files: r.evidence,
    });
  }
  for (const d of state.stageDocuments) {
    if (!sources.has(d.stageId)) continue;
    const stage = stages.get(d.stageId);
    add(d.opdId, {
      title: d.title,
      detail: [stage?.name, cycleLabel(stage, d.year)].filter(Boolean).join(" · "),
      status: d.status,
      target: { documentId: d.id },
      files: d.evidence,
    });
  }
  for (const p of state.villageProgress) {
    const village = villages.get(p.villageId);
    if (!village || !sources.has(p.stageId)) continue;
    add(village.opdId, {
      title: `${stages.get(p.stageId)?.name ?? p.stageId} · Desa ${village.name}`,
      detail: [village.district, p.documentNumber, "TA " + p.year].filter(Boolean).join(" · "),
      status: p.status,
      target: { villageProgressId: p.id },
      files: p.evidence,
    });
  }
  if (code === "D08") {
    for (const l of state.lhp)
      add(l.opdId, {
        title: l.finding, detail: `${l.id} · ${l.type}`, status: l.status,
        target: { lhpId: l.id }, files: l.evidence,
      });
  }
  if (code === "D09") {
    for (const r of state.reports)
      add(r.opdId, {
        title: "Laporan KSKK PD", detail: periodLabel(r.period), status: r.status,
        target: { reportId: r.id }, files: r.evidence,
      });
    for (const d of state.decisions)
      add(d.opdId, {
        title: d.kind, detail: [periodLabel(d.period), d.decreeNumber, d.recipient].filter(Boolean).join(" · "),
        status: d.status, target: { decisionId: d.id }, files: d.evidence,
      });
  }
  const units = state.opd.map(({ id, short, name }) => ({
    id, short, name, documents: byUnit.get(id) ?? [],
  }));
  const regional = byUnit.get(null);
  if (regional) units.push({ id: "", short: "Kabupaten", name: "Dokumen tingkat kabupaten", documents: regional });
  return units;
}
