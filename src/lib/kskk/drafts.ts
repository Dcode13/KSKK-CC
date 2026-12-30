import type { AppState, ApprovalDraft, Profile, Stage, StageDocument, StageRole } from "@/lib/supabase/types";
import { cycleLabel, decidedElsewhere, decidesDraft, hasStageRole, pendingRole } from "./workflow";

export const approvalStatuses = ["Draf", "Menunggu persetujuan", "Dikembalikan", "Disetujui"] as const;
export type ApprovalStatus = (typeof approvalStatuses)[number];

export type ApprovalRow = {
  key: string;
  source: { draft: ApprovalDraft } | { document: StageDocument };
  title: string;
  unit: string;
  detail: string;
  /** Pejabat berurutan; `done` pertama sudah menyetujui. */
  route: StageRole[];
  done: number;
  status: ApprovalStatus;
  /** Tanggal perubahan terakhir (ISO). */
  at: string;
  /** Menunggu keputusan akun ini. */
  mine: boolean;
};

const documentStatus: Record<StageDocument["status"], ApprovalStatus> = {
  Draf: "Draf",
  Diajukan: "Menunggu persetujuan",
  Diverifikasi: "Menunggu persetujuan",
  Revisi: "Dikembalikan",
  Ditetapkan: "Disetujui",
};

const stageRoute = (stage: Stage) => [stage.verifier, stage.approver].filter((r): r is StageRole => !!r);

/**
 * Draf persetujuan dan dokumen tahapan yang ditetapkan Bupati atau Sekda dalam satu daftar.
 * Yang menunggu akun ini lebih dulu, lalu yang terbaru.
 */
export function approvalRows(state: AppState, profile: Profile): ApprovalRow[] {
  const units = new Map(state.opd.map((o) => [o.id, o.short]));
  const stages = new Map(state.stages.map((s) => [s.id, s]));
  const rows: ApprovalRow[] = state.approvalDrafts.map((draft) => ({
    key: "draf-" + draft.id,
    source: { draft },
    title: draft.title,
    unit: draft.opdId ? units.get(draft.opdId) ?? draft.opdId : draft.history[0]?.name ?? "Kabupaten",
    detail: draft.note,
    route: draft.approvers,
    done: draft.step,
    status: draft.status === "Diajukan" ? "Menunggu persetujuan" : draft.status,
    at: draft.history.at(-1)?.at ?? draft.created_at ?? "",
    mine: decidesDraft(profile, draft),
  }));
  for (const document of state.stageDocuments) {
    const stage = stages.get(document.stageId);
    if (!stage || !["BUPATI", "SEKDA"].includes(stage.approver)) continue;
    const route = stageRoute(stage);
    const status = documentStatus[document.status];
    const turn = status === "Menunggu persetujuan" && !decidedElsewhere(stage, document) ? pendingRole(stage, document) : null;
    rows.push({
      key: "tahapan-" + document.id,
      source: { document },
      title: document.title || stage.name,
      unit: document.opdId ? units.get(document.opdId) ?? document.opdId : "Kabupaten",
      detail: [stage.name !== document.title && stage.name, cycleLabel(stage, document.year)].filter(Boolean).join(" · "),
      route,
      done: status === "Disetujui" ? route.length : document.status === "Diverifikasi" ? route.length - 1 : 0,
      status,
      at: document.history.at(-1)?.at ?? document.updated_at ?? "",
      mine: !!turn && hasStageRole(profile, turn, document.opdId),
    });
  }
  return rows.sort((a, b) => Number(b.mine) - Number(a.mine) || b.at.localeCompare(a.at));
}
