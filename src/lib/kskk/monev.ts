// Keadaan langkah Instrumen Monev, dibaca dari tahapan pedoman yang sudah mencatat dokumennya.
import {
  cycleFor,
  hasStageRole,
  monthNames,
  periodYear,
  slotFor,
  stageDeadline,
  todayWita,
  villageSlot,
  villageTally,
  waitsFor,
  type Slot,
} from "./workflow";
import type { AppState, Profile, Stage } from "@/lib/supabase/types";

const offsets: Record<string, number> = {
  "N-1": -1,
  "tahun berjalan": 0,
  "setelah TA berakhir": 1,
};
/**
 * Tanggal batas waktu instrumen yang jatuh pada tahun kerja `work` beserta TA sasarannya. Hanya teks
 * dengan tanggal dan tahun yang pasti yang dihitung; batas waktu relatif, berkala, atau tanpa keterangan
 * tahun tidak ditebak.
 */
export function instrumentDeadline(text: string, work: string) {
  const [, day, month, when] =
    /^Paling lambat (\d{1,2}) (\p{L}+) (.+)$/u.exec(text) ?? [];
  const dueMonth = monthNames.indexOf(month) + 1;
  if (!dueMonth || !(when in offsets)) return null;
  const due = { yearOffset: offsets[when], dueMonth, dueDay: Number(day) };
  const year = cycleFor(due, work);
  return { date: stageDeadline(due, year)!, year };
}

export type StageRecord = {
  stage: Stage;
  /** Siklus dokumennya; null bila tanggal pelantikan KDH belum diisi. */
  year: string | null;
  /** Satu dokumen se-kabupaten atau satu per perangkat daerah; kosong untuk tahapan desa. */
  slots: Slot[];
  /** Rekap laporan desa untuk tahapan desa. */
  tally: ReturnType<typeof villageTally> | null;
  deadline: string | null;
  done: boolean;
  /** Menunggu tindakan akun ini. */
  waiting: boolean;
  late: boolean;
};
/** Catatan satu tahapan pada tahun kerja aktif, untuk satu perangkat daerah (`unit`) atau seluruhnya (""). */
export function stageRecord(
  state: AppState,
  profile: Profile | null,
  stageId: string,
  unit: string,
  today = todayWita(),
): StageRecord | null {
  const stage = state.stages.find((s) => s.id === stageId);
  if (!stage) return null;
  if (stage.scope === "desa") {
    const year = cycleFor(stage, state.settings.year);
    const villages = state.villages.filter((v) => !unit || v.opdId === unit);
    const tally = villageTally(state, stage, year, villages, today);
    return {
      stage,
      year,
      slots: [],
      tally,
      deadline: tally.deadline,
      done: tally.total > 0 && tally.verified === tally.total,
      waiting: villages.some((village) => {
        const { status } = villageSlot(state, stage, village, year, today);
        const role =
          status === "Dilaporkan"
            ? stage.approver
            : status === "Belum dilaporkan" || status === "Dikembalikan"
              ? stage.author
              : null;
        return !!role && hasStageRole(profile, role, village.opdId, true);
      }),
      late: tally.late > 0,
    };
  }
  const year =
    stage.cycle === "periode"
      ? periodYear(state.settings)
      : cycleFor(stage, state.settings.year);
  const targets =
    stage.scope === "daerah" ? [null] : unit ? [unit] : state.opd.map((o) => o.id);
  const slots = year
    ? targets.map((opdId) => slotFor(state, stage, year, opdId, today))
    : [];
  return {
    stage,
    year,
    slots,
    tally: null,
    deadline: slots[0]?.deadline ?? null,
    done: slots.length > 0 && slots.every((s) => s.status === "Ditetapkan"),
    waiting: slots.some((s) => waitsFor(profile, s)),
    late: slots.some((s) => s.late && !["Ditetapkan", "Terkunci"].includes(s.status)),
  };
}
