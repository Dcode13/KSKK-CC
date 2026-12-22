// Tahapan kerja 173 langkah Instrumen Monev KSKK, dari Excel "TEMPLATE KSKK RINCI" (sumber PDF KSKK 2027 Evaluasi dan
// Perencanaan): tanggal batas menurut aturannya, status tahap, status langkah, dan Nilai Kecepatan.
//
// Yang dinilai hanya hasil akhir setiap langkah, yaitu tahap berdasar Instrumen. Status dan nilai langkah dihitung dari
// tahap pertama sampai tahap hasil akhir; tahap sesudahnya (mis. 23.5 input SIPD setelah Perbup) tetap dipantau di
// jumlah tahap dan posisi terakhir, tetapi tidak menentukan Selesai atau nilainya. Selebihnya sama dengan rumus Excel
// (lihat docs/prd/monev-kskk/tahapan-kskk-2027.json, bagian rules).
import { speedScore, toleranceDays } from "./monev-score";
import { daysBetween } from "./workflow";
import type { Score } from "@/lib/supabase/types";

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
/** Isian Awal: tahun pengisian (tahun kerja), tanggal dasar (YYYY-MM-DD), dan masa pemeliharaan dalam hari. */
export type DueInputs = { tahun: number; pemeliharaan?: number | null } & Partial<Record<DueInput, string | null>>;

/** Satu baris tabel instrument_stages. */
export type InstrumentStage = {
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

export type StageState = "Selesai" | "Selesai, terlambat" | "Lewat batas" | "Belum diisi" | "Belum";
export type StepState = "Selesai" | "Berjalan" | "Lewat batas" | "Belum mulai" | "Belum diisi";

const dayMs = 864e5;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const timeOf = (date: string) => Date.parse(`${date}T00:00:00Z`);
const yearOf = (date: string) => Number(date.slice(0, 4));

/** Tanggal batas tahap; kosong bila aturannya tidak ada atau masukannya belum diisi. */
export function dueDate(rule: DueRule | null, inputs: DueInputs): string | null {
  if (!rule) return null;
  if (rule.kind === "date") return iso(Date.UTC(inputs.tahun, rule.month - 1, rule.day));
  const from = inputs[rule.from];
  if (!from) return null;
  const start = timeOf(from);
  switch (rule.kind) {
    case "days": {
      const extra = rule.plus ? inputs.pemeliharaan : 0;
      return extra === null || extra === undefined ? null : iso(start + (rule.days + extra) * dayMs);
    }
    case "months": {
      // Seperti EDATE: tanggal yang sama beberapa bulan kemudian, atau akhir bulan bila tanggal itu tidak ada.
      const date = new Date(start);
      const [year, month] = [date.getUTCFullYear(), date.getUTCMonth() + rule.months];
      const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      return iso(Date.UTC(year, month, Math.min(date.getUTCDate(), last)));
    }
    case "workdays": {
      // Seperti WORKDAY: hari kerja Senin–Jumat sesudah tanggal dasar, tanpa hari libur.
      let time = start;
      for (let left = rule.days; left > 0; ) {
        time += dayMs;
        if (![0, 6].includes(new Date(time).getUTCDay())) left--;
      }
      return iso(time);
    }
    case "share": {
      const to = inputs[rule.to];
      return to ? iso(start + Math.round((((timeOf(to) - start) / dayMs) * rule.percent) / 100) * dayMs) : null;
    }
  }
}

/** Status satu tahap. "Belum diisi": batasnya di tahun sebelum tahun pengisian, sehingga terlewat sebelum dicatat. */
export function stageState(due: string | null, completedOn: string | null, today: string, year: number): StageState {
  if (completedOn) return due && completedOn > due ? "Selesai, terlambat" : "Selesai";
  if (due && due < today) return yearOf(due) < year ? "Belum diisi" : "Lewat batas";
  return "Belum";
}

export type StageProgress = { stage: InstrumentStage; due: string | null; completedOn: string | null; state: StageState };
export type StepProgress = {
  state: StepState;
  /** Tanggal batas langkah: tanggal batas tahap hasil akhir. */
  due: string | null;
  /** Tahap bertanggal selesai dan seluruh tahap, termasuk sesudah hasil akhir ("2 dari 4 tahap selesai"). */
  done: number;
  total: number;
  /** "Sedang di tahap": tahap pertama yang belum bertanggal selesai. */
  current: InstrumentStage | null;
  /** Nilai Kecepatan; kosong selama belum dapat dinilai. */
  speed: Score | null;
  stages: StageProgress[];
};

/**
 * Kemajuan satu langkah dari tahapannya. `completed` memberi tanggal selesai setiap tahap untuk unit, tahun, dan objek
 * yang dihitung; `today` dalam YYYY-MM-DD (WITA).
 */
export function stepProgress(
  stages: readonly InstrumentStage[],
  completed: (stage: InstrumentStage) => string | null | undefined,
  inputs: DueInputs,
  today: string,
): StepProgress {
  const rows = [...stages]
    .sort((a, b) => a.position - b.position)
    .map((stage): StageProgress => {
      const due = dueDate(stage.dueRule, inputs);
      const completedOn = completed(stage) || null;
      return { stage, due, completedOn, state: stageState(due, completedOn, today, inputs.tahun) };
    });
  const final = rows.findIndex((row) => row.stage.final);
  if (final < 0) throw new Error(`Langkah ${stages[0]?.stepId} tidak punya tahap hasil akhir.`);
  const assessed = rows.slice(0, final + 1);
  const dated = assessed.flatMap((row) => (row.completedOn ? [row.completedOn] : []));
  const state: StepState =
    dated.length === assessed.length ? "Selesai"
    : assessed.some((row) => row.state === "Lewat batas") ? "Lewat batas"
    : dated.length ? "Berjalan"
    : assessed.some((row) => row.state === "Belum diisi") ? "Belum diisi"
    : "Belum mulai";
  const due = rows[final].due;
  const speed: Score | null = !due ? null
    : state === "Selesai" ? speedScore(due, dated.sort().at(-1)!)
    : daysBetween(due, today) > toleranceDays && yearOf(due) >= inputs.tahun ? 0
    : null;
  return {
    state,
    due,
    done: rows.filter((row) => row.completedOn).length,
    total: rows.length,
    current: rows.find((row) => !row.completedOn)?.stage ?? null,
    speed,
    stages: rows,
  };
}

/** Tahapan per langkah, urut menurut posisinya. */
export function stagesByStep(stages: readonly InstrumentStage[]) {
  const steps = new Map<string, InstrumentStage[]>();
  for (const stage of [...stages].sort((a, b) => a.position - b.position))
    steps.set(stage.stepId, [...(steps.get(stage.stepId) ?? []), stage]);
  return steps;
}
