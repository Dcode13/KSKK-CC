// Skor Instrumen Monev 100/50/0 dan rekap sembilan dimensi. Skornya ditetapkan pemeriksa dimensi (tabel
// instrument_scores); di sini dihitung saran dari tanggal yang sudah tercatat, nilai indikator, dan rekapnya.
//
// Bobot 50:50 dan satuan 7 hari kalender masih usulan, dan nilai keseluruhan ditampilkan dengan dua metode karena
// Sampul!B18 (rata-rata seluruh indikator) berbeda dengan Rekap!E16 (rata-rata sembilan dimensi). Lihat
// docs/prd/monev-kskk/analisis-instrumen-monev-kskk.md bagian 6.
import { stageRecord } from "./monev";
import {
  dimensions,
  handledAt,
  partOfStage,
  recordedIn,
  type MonevDimension,
  type MonevStep,
} from "./monev-catalog";
import {
  cycleFor,
  daysBetween,
  finishedOn,
  periodsOf,
  stageDeadline,
  todayWita,
  villageSlot,
  villagesHref,
  type Slot,
} from "./workflow";
import type {
  AppState,
  InstrumentRecord,
  InstrumentScore,
  InstrumentStep,
  Profile,
  Score,
  Stage,
} from "@/lib/supabase/types";

export const scoreValues: readonly Score[] = [100, 50, 0];
export const toleranceDays = 7;
export const aspectWeights = { speed: 50, accuracy: 50 } as const;
export const speedLabels: Record<Score, string> = {
  100: "100 · tepat waktu",
  50: "50 · terlambat s.d. 7 hari",
  0: "0 · lebih dari 7 hari",
};
export const accuracyLabels: Record<Score, string> = {
  100: "100 · lengkap, sesuai",
  50: "50 · sebagian",
  0: "0 · tidak ada",
};
export const speedScore = (deadline: string, finished: string): Score => {
  const late = daysBetween(deadline, finished);
  return late <= 0 ? 100 : late <= toleranceDays ? 50 : 0;
};

/** Kategori instrumen (Rekap Nilai KSKK!F7:F16); ditentukan dari nilai sebelum dibulatkan. */
export const scoreCategories = [
  [85, "Sangat Baik"],
  [70, "Baik"],
  [55, "Cukup"],
  [40, "Kurang"],
  [0, "Sangat Kurang"],
] as const;
export type ScoreCategory = (typeof scoreCategories)[number][1] | "Belum Dinilai";
export const scoreCategory = (value: number | null): ScoreCategory =>
  value === null ? "Belum Dinilai" : scoreCategories.find(([least]) => value >= least)![1];

/** Null bila tidak ada yang dirata-ratakan. Sisa pecahan biner dibuang agar 85 tidak terbaca 84,99… */
export const mean = (values: number[]) =>
  values.length
    ? Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 1e9) / 1e9
    : null;

const districtModules = ["D09.01.02", "D09.01.03"];
/** Cakupan langkah yang dicatat pada tahapan atau modul lain; cermin private.instrument_links. */
export function linkedScope(id: string, stages: Pick<Stage, "id" | "scope">[]) {
  if (id in handledAt) return districtModules.includes(id) ? "daerah" : "opd";
  const stageId = recordedIn[id]?.[0] ?? partOfStage[id];
  const stage = stages.find((s) => s.id === stageId);
  return !stage ? null : stage.scope === "daerah" ? "daerah" : "opd";
}

export type Indicator = {
  step: MonevStep;
  dimension: string;
  /** Master langkah yang dicatat pada tabel instrumen; null bila dicatat pada tahapan atau modul lain. */
  entry: InstrumentStep | null;
  records: InstrumentRecord[];
  scores: InstrumentScore[];
  /** Pelaksanaan yang diharapkan: periode, catatan per objek, atau satu. */
  expected: number;
  status: "Dinilai" | "Belum Dinilai" | "Tidak Berlaku";
  speed: number | null;
  accuracy: number | null;
  value: number | null;
};
const isWhole = (s: Pick<InstrumentScore, "period" | "recordId">) => !s.period && !s.recordId;
export const executionValue = ({ speed, accuracy }: Pick<InstrumentScore, "speed" | "accuracy">) =>
  speed === null || accuracy === null
    ? null
    : (speed * aspectWeights.speed + accuracy * aspectWeights.accuracy) / 100;

/**
 * Nilai satu indikator: rata-rata pelaksanaannya yang kedua aspeknya sudah dinilai, sehingga banyaknya paket atau
 * periode tidak menambah bobot indikatornya. Skor seluruh langkah mendahului skor per pelaksanaan.
 */
function rate(scores: InstrumentScore[], expected: number) {
  const whole = scores.filter(isWhole);
  const used = whole.length ? whole : scores;
  const complete = used.filter((s) => s.applicable && executionValue(s) !== null);
  const excluded = used.filter((s) => !s.applicable).length;
  return {
    status: complete.length
      ? ("Dinilai" as const)
      : excluded && excluded >= (whole.length ? 1 : expected)
        ? ("Tidak Berlaku" as const)
        : ("Belum Dinilai" as const),
    speed: mean(complete.map((s) => s.speed!)),
    accuracy: mean(complete.map((s) => s.accuracy!)),
    value: mean(complete.map((s) => executionValue(s)!)),
  };
}

type ScoreState = Pick<
  AppState,
  "instrumentSteps" | "instrumentRecords" | "instrumentScores" | "stages" | "settings"
>;
const grouped = <T extends { stepId: string; opdId: string | null }>(rows: T[]) => {
  const index = new Map<string, T[]>();
  for (const row of rows) {
    const key = `${row.opdId ?? ""}|${row.stepId}`;
    const list = index.get(key);
    if (list) list.push(row);
    else index.set(key, [row]);
  }
  return index;
};
/**
 * Indikator yang dinilai untuk satu unit pada tahun kerja aktif. Langkah se-kabupaten dinilai sekali pada unit
 * Kabupaten (null) dan tidak masuk penyebut perangkat daerah; langkah yang dinonaktifkan tidak dihitung.
 */
export function indicatorBook(state: ScoreState, steps: readonly MonevStep[]) {
  const work = state.settings.year;
  const masters = new Map(state.instrumentSteps.map((s) => [s.id, s]));
  const scores = grouped(state.instrumentScores.filter((s) => s.year === work));
  const records = grouped(state.instrumentRecords);
  const scoped = steps.flatMap((source) => {
    const entry = masters.get(source.id) ?? null;
    const scope = entry ? entry.scope : linkedScope(source.id, state.stages);
    if (!scope || (entry && !entry.active)) return [];
    return [{ step: entry ? { ...source, ...entry } : source, entry, scope }];
  });
  return (opdId: string | null): Indicator[] =>
    scoped
      .filter(({ scope }) => (scope === "daerah") === (opdId === null))
      .map(({ step, entry }) => {
        const key = `${opdId ?? ""}|${step.id}`;
        const own = entry
          ? (records.get(key) ?? []).filter((r) => r.year === cycleFor(entry, work))
          : [];
        const given = scores.get(key) ?? [];
        const expected = !entry
          ? 1
          : entry.objectLabel
            ? Math.max(own.length, 1)
            : periodsOf(entry.frequency).length;
        return {
          step,
          dimension: step.id.slice(1, 3),
          entry,
          records: own,
          scores: given,
          expected,
          ...rate(given, expected),
        };
      });
}

export type Tally = {
  /** Indikator yang berlaku (penyebut), termasuk yang belum dinilai. */
  total: number;
  scored: number;
  excluded: number;
  speed: number | null;
  accuracy: number | null;
  value: number | null;
};
export function tally(indicators: Indicator[]): Tally {
  const scored = indicators.filter((i) => i.status === "Dinilai");
  const excluded = indicators.filter((i) => i.status === "Tidak Berlaku").length;
  return {
    total: indicators.length - excluded,
    scored: scored.length,
    excluded,
    speed: mean(scored.map((i) => i.speed!)),
    accuracy: mean(scored.map((i) => i.accuracy!)),
    value: mean(scored.map((i) => i.value!)),
  };
}
export type Recap = {
  rows: (Tally & { dimension: MonevDimension })[];
  overall: Tally;
  /** Metode A: rata-rata seluruh indikator. Metode B: rata-rata dimensi yang punya nilai. */
  methodA: number | null;
  methodB: number | null;
};
export function recap(indicators: Indicator[]): Recap {
  const rows = dimensions.map((dimension) => ({
    dimension,
    ...tally(indicators.filter((i) => i.dimension === dimension.no)),
  }));
  const overall = tally(indicators);
  return {
    rows,
    overall,
    methodA: overall.value,
    methodB: mean(rows.flatMap((r) => r.value ?? [])),
  };
}

export type Draft = Pick<InstrumentScore, "applicable" | "speed" | "accuracy" | "note">;
export type Suggestion = Partial<Draft>;
export type Execution = {
  key: string;
  stepId: string;
  period: string;
  recordId: string | null;
  label: string;
  /** Keadaan realisasinya menurut data yang tercatat. */
  facts: string[];
  suggestion: Suggestion | null;
  score?: InstrumentScore;
};
/** Tempat bukti satu langkah dapat diperiksa. */
export type Source =
  | { kind: "stage"; slots: Slot[] }
  | { kind: "entry"; step: InstrumentStep }
  | { kind: "link"; href: string };

const dateText = (day: string) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const lateText = (days: number) => (days > 0 ? `, terlambat ${days} hari` : "");

type Finding = { text: string; speed: Score | null; missing: boolean };
/** Satu kewajiban bertenggat: skor kecepatannya hanya disarankan bila tanggal dan tenggatnya sama-sama pasti. */
function judge(
  name: string,
  { status, deadline, finished, started }: {
    status: string;
    deadline: string | null;
    finished: string | null;
    started: boolean;
  },
  today: string,
): Finding {
  const prefix = name ? `${name}: ` : "";
  if (finished)
    return {
      text: `${prefix}${status} ${dateText(finished)}${deadline ? ` · tenggat ${dateText(deadline)}${lateText(daysBetween(deadline, finished))}` : ""}`,
      speed: deadline ? speedScore(deadline, finished) : null,
      missing: false,
    };
  const overdue = deadline ? daysBetween(deadline, today) : 0;
  return {
    text: `${prefix}${status}${deadline ? ` · tenggat ${dateText(deadline)}${overdue > 0 ? `, lewat ${overdue} hari` : ""}` : ""}`,
    // Belum selesai dan sudah lewat lebih dari tujuh hari: kapan pun selesainya, skornya tetap nol.
    speed: overdue > toleranceDays ? 0 : null,
    missing: !started && overdue > toleranceDays,
  };
}
/** Beberapa tahapan dalam satu langkah memakai skor terendahnya. */
function suggest(findings: Finding[], today: string): Suggestion | null {
  const speeds = findings.map((f) => f.speed);
  const speed = speeds.includes(0)
    ? 0
    : speeds.length && speeds.every((s) => s !== null)
      ? (Math.min(...speeds) as Score)
      : null;
  if (speed === null) return null;
  const missing = findings.every((f) => f.missing);
  return {
    applicable: true,
    speed,
    ...(missing
      ? { accuracy: 0, note: `Belum ada dokumen sampai ${dateText(today)}.` }
      : {}),
  };
}

type DetailState = Parameters<typeof stageRecord>[0];
function linkedFindings(
  state: DetailState,
  profile: Profile | null,
  id: string,
  opdId: string | null,
  today: string,
): Pick<Execution, "facts" | "suggestion"> & { source: Source | null } {
  const work = state.settings.year;
  if (id in handledAt)
    return {
      facts: ["Dikerjakan di halaman modulnya"],
      suggestion: null,
      source: { kind: "link", href: handledAt[id] },
    };
  const parent = partOfStage[id];
  const records = (recordedIn[id] ?? [parent]).flatMap(
    (stageId) => stageRecord(state, profile, stageId, opdId ?? "", today) ?? [],
  );
  const village = records.find((r) => r.tally);
  if (village) {
    const villages = state.villages.filter((v) => v.opdId === opdId);
    const source: Source = { kind: "link", href: villagesHref(village.year ?? undefined) };
    if (!villages.length)
      return {
        facts: ["PD ini tidak membina desa"],
        suggestion: { applicable: false, note: "Perangkat daerah ini tidak membina desa." },
        source,
      };
    const findings = records.map((r) =>
      villages.map((v) => {
        const slot = villageSlot(state, r.stage, v, r.year!, today);
        return judge(
          "",
          {
            status: slot.status,
            deadline: slot.deadline,
            finished: slot.status === "Terverifikasi" ? slot.progress!.completedOn : null,
            started: !!slot.progress,
          },
          today,
        );
      }),
    );
    const all = findings.flat();
    // Desa yang hasilnya berbeda-beda dinilai pemeriksa; aplikasi tidak membulatkannya menjadi 100, 50, atau 0.
    const same = new Set(all.map((f) => f.speed)).size === 1;
    return {
      facts: records.map((r) => {
        const { verified, total, deadline, late } = r.tally!;
        return `${records.length > 1 ? `${r.stage.name}: ` : ""}${verified}/${total} desa terverifikasi${
          deadline ? ` · tenggat ${dateText(deadline)}` : ""
        }${late ? `, ${late} desa terlambat` : ""}`;
      }),
      suggestion: same ? suggest(all, today) : null,
      source,
    };
  }
  const slots = records.flatMap((r) => r.slots);
  const source: Source | null = slots.length ? { kind: "stage", slots } : null;
  if (!slots.length)
    return { facts: ["Menunggu tanggal pelantikan KDH di Pengaturan"], suggestion: null, source };
  // Dokumen lima tahunan hanya dinilai pada tahun kerja tenggatnya.
  const outside = slots.find(
    (s) => s.stage.cycle === "periode" && s.deadline && s.deadline.slice(0, 4) !== work,
  );
  const findings = slots.map((slot) => {
    const name = slots.length > 1 ? slot.stage.name : "";
    if (slot.status === "Terkunci") {
      const text = "Terkunci, menunggu tahapan sebelumnya";
      return { text: name ? `${name}: ${text}` : text, speed: null, missing: false };
    }
    return judge(
      name,
      {
        status: slot.document ? slot.status : "Belum ada dokumen",
        deadline: slot.deadline,
        finished: finishedOn(slot.stage, slot.document),
        started: !!slot.document,
      },
      today,
    );
  });
  return {
    facts: [
      ...(parent ? [`Bagian dari tahapan ${slots[0].stage.name}`] : []),
      ...findings.map((f) => f.text),
    ],
    suggestion: outside
      ? {
          applicable: false,
          note: `Tenggatnya ${dateText(outside.deadline!)}, di luar tahun kerja ${work}.`,
        }
      : parent
        ? null
        : suggest(findings, today),
    source,
  };
}

const keyOf = (stepId: string, period = "", recordId: string | null = null) =>
  `${stepId}|${period}|${recordId ?? ""}`;
export const wholeKey = (stepId: string) => keyOf(stepId);
/** Langkah berkala atau per objek, yang dinilai per pelaksanaan. */
export const isRepeated = ({ entry }: Indicator) =>
  !!entry && (entry.frequency !== "tahunan" || !!entry.objectLabel);

/** Pelaksanaan yang dinilai pada satu langkah, beserta keadaan dan saran skornya. */
export function executionsOf(
  state: DetailState,
  profile: Profile | null,
  indicator: Indicator,
  opdId: string | null,
  whole: boolean,
  today = todayWita(),
): { executions: Execution[]; source: Source | null } {
  const { step, entry, records, scores } = indicator;
  const build = (
    part: Pick<Execution, "label" | "facts" | "suggestion">,
    period = "",
    recordId: string | null = null,
  ): Execution => ({
    ...part,
    key: keyOf(step.id, period, recordId),
    stepId: step.id,
    period,
    recordId,
    score: scores.find((s) => s.period === period && (s.recordId ?? null) === recordId),
  });
  if (!entry) {
    const { source, ...part } = linkedFindings(state, profile, step.id, opdId, today);
    return { executions: [build({ label: "", ...part })], source };
  }
  const source: Source = { kind: "entry", step: entry };
  const deadline = stageDeadline(entry, cycleFor(entry, state.settings.year));
  const periods = periodsOf(entry.frequency);
  const part = (label: string, record?: InstrumentRecord) => {
    const finding = judge(
      "",
      {
        status: record?.status ?? "Belum dilaporkan",
        deadline,
        finished: record?.status === "Terverifikasi" ? record.completedOn : null,
        started: !!record,
      },
      today,
    );
    const files = record?.evidence.length ?? 0;
    return {
      label,
      facts: [
        finding.text,
        ...(record && !finding.text.includes(dateText(record.completedOn))
          ? [`Realisasi ${dateText(record.completedOn)}`]
          : []),
        ...(record ? [`${record.document} · ${files ? `${files} berkas` : "tanpa berkas"}`] : []),
      ],
      suggestion: suggest([finding], today),
    };
  };
  if (isRepeated(indicator) && whole)
    return {
      executions: [build({ label: "Seluruh langkah", facts: [], suggestion: null })],
      source,
    };
  if (entry.objectLabel)
    return {
      executions: records.length
        ? records.map((r) =>
            build(
              part(
                [r.object, r.period && (periods.find((p) => p.id === r.period)?.label ?? r.period)]
                  .filter(Boolean)
                  .join(" · "),
                r,
              ),
              "",
              r.id,
            ),
          )
        : [build(part(`Belum ada ${entry.objectLabel.toLowerCase()}`))],
      source,
    };
  return {
    executions: periods.map((p) =>
      build(part(entry.frequency === "tahunan" ? "" : p.label, records.find((r) => r.period === p.id)), p.id),
    ),
    source,
  };
}

export const emptyDraft: Draft = { applicable: true, speed: null, accuracy: null, note: "" };
export const draftOf = (score?: InstrumentScore): Draft =>
  score
    ? { applicable: score.applicable, speed: score.speed, accuracy: score.accuracy, note: score.note }
    : emptyDraft;
export const isBlank = (d: Draft) => d.applicable && d.speed === null && d.accuracy === null;
/** Cermin constraint instrument_scores_reason; catatan tanpa skor tidak punya tempat menyimpannya. */
export const draftError = (d: Draft) => {
  if (isBlank(d)) return d.note.trim() ? "Pilih skornya atau kosongkan catatannya." : "";
  if (d.note.trim()) return "";
  if (!d.applicable) return "Alasan tidak berlaku wajib diisi.";
  return d.accuracy !== null && d.accuracy < 100
    ? "Catatan wajib diisi untuk ketepatan di bawah 100."
    : "";
};

/**
 * Daftar skor setelah perubahan lembar penilaian. Isian yang dikosongkan menghapus skornya, dan skor untuk seluruh
 * langkah menggantikan skor per pelaksanaannya.
 */
export function applyDrafts(
  scores: InstrumentScore[],
  { year, opdId }: { year: string; opdId: string | null },
  drafts: ReadonlyMap<string, Draft>,
  newId: () => string = () => crypto.randomUUID(),
): InstrumentScore[] {
  let next = scores;
  for (const [key, draft] of drafts) {
    const [stepId, period, record] = key.split("|");
    const recordId = record || null;
    const here = (s: InstrumentScore) => s.stepId === stepId && s.year === year && s.opdId === opdId;
    const same = (s: InstrumentScore) =>
      here(s) && s.period === period && (s.recordId ?? null) === recordId;
    const existing = next.find(same);
    const value = { ...draft, note: draft.note.trim() };
    if (isBlank(draft)) {
      next = next.filter((s) => !same(s));
      continue;
    }
    if (!period && !recordId) next = next.filter((s) => !here(s) || same(s));
    next = existing
      ? next.map((s) => (s === existing ? { ...s, ...value } : s))
      : [...next, { id: newId(), stepId, year, opdId, period, recordId, ...value, history: [] }];
  }
  return next;
}
