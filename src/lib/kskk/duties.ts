import type { AppState, Profile } from "@/lib/supabase/types";
import { checkByCode } from "./apbd";
import { reviewerStages } from "./reviewer-uploads";
import { reviewerFor, reviewers, type Reviewer } from "./reviewers";

/** "" berarti jabatan utama akun; selain itu dimensi yang diperiksa. */
export type Duty = "" | Reviewer["code"];

/** Dimensi yang diperiksa akun Kepala PD. Pemeriksa murni sudah ditentukan oleh rolenya. */
export const reviewDuties = (account: Profile) =>
  reviewers.filter((r) => account.reviewDimensions?.includes(r.code));

/** Profil akun saat menjalankan satu tugas, sehingga halaman pemeriksa dan halaman Kepala PD tetap terpisah. */
export function actingAs(account: Profile, duty: Duty): Profile {
  const reviewer = reviewDuties(account).find((r) => r.code === duty);
  return reviewer ? { ...account, role: reviewer.role, opdId: null } : account;
}

/**
 * RLS mengirim gabungan data PD dan data dimensi untuk Kepala PD yang juga memeriksa. Di sini data dibagi
 * menurut tugas yang sedang dibuka, sama dengan yang diterima akun Kepala PD biasa atau pemeriksa murni.
 */
export function scopeState(state: AppState, account: Profile, session: Profile): AppState {
  if (!reviewDuties(account).length) return state;
  const reviewer = reviewerFor(session.role);
  if (!reviewer) {
    const own = (row: { opdId: string | null }) => row.opdId === account.opdId;
    const shared = (row: { opdId: string | null }) => row.opdId === null || own(row);
    const villages = state.villages.filter(own);
    const villageIds = new Set(villages.map((v) => v.id));
    return {
      ...state,
      opd: state.opd.filter((o) => o.id === account.opdId),
      lhp: state.lhp.filter(own),
      reports: state.reports.filter(own),
      decisions: state.decisions.filter(own),
      apbdEntries: state.apbdEntries.filter(own),
      stageDocuments: state.stageDocuments.filter(shared),
      instrumentRecords: state.instrumentRecords.filter(shared),
      instrumentStageEntries: state.instrumentStageEntries.filter(shared),
      instrumentScores: state.instrumentScores.filter(shared),
      villages,
      villageProgress: state.villageProgress.filter((p) => villageIds.has(p.villageId)),
    };
  }
  const { code } = reviewer;
  const inDimension = (id: string) => id.startsWith(code + ".");
  const stages = reviewerStages(reviewer);
  const only = <T>(dimension: Reviewer["code"], rows: T[]) => (code === dimension ? rows : []);
  return {
    ...state,
    activities: [],
    milestones: [],
    warnings: [],
    procurement: [],
    sections: [],
    notifications: [],
    lhp: only("D08", state.lhp),
    reports: only("D09", state.reports),
    decisions: only("D09", state.decisions),
    apbdEntries: state.apbdEntries.filter((e) =>
      e.status !== "Draf" && checkByCode.get(e.checkCode)?.reviewers.includes(reviewer)),
    stageDocuments: state.stageDocuments.filter((d) => stages.has(d.stageId)),
    villages: ["D01", "D02"].includes(code) ? state.villages : [],
    villageProgress: state.villageProgress.filter((p) => stages.has(p.stageId)),
    instrumentSteps: state.instrumentSteps.filter((s) => inDimension(s.id)),
    instrumentStages: state.instrumentStages.filter((s) => inDimension(s.stepId)),
    instrumentStageEntries: state.instrumentStageEntries.filter((e) => inDimension(e.stepId)),
    instrumentRecords: state.instrumentRecords.filter((r) => inDimension(r.stepId)),
    instrumentScores: state.instrumentScores.filter((s) => inDimension(s.stepId)),
  };
}
