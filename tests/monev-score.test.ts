import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "./support/database";
import stepsByGroup from "../src/lib/kskk/monev-steps.json";
import type { MonevStep } from "../src/lib/kskk/monev-catalog";
import {
  applyDrafts,
  draftError,
  emptyDraft,
  executionsOf,
  indicatorBook,
  mean,
  recap,
  scoreCategory,
  speedScore,
  wholeKey,
  type Draft,
} from "../src/lib/kskk/monev-score";
import {
  emptyState,
  type AppState,
  type InstrumentRecord,
  type InstrumentScore,
  type InstrumentStep,
  type Score,
  type Stage,
  type StageDocument,
} from "../src/lib/supabase/types";

const steps = Object.values(stepsByGroup as Record<string, MonevStep[]>).flat();
let master: Pick<AppState, "stages" | "instrumentSteps">;
before(async () => {
  const db = await createDatabase();
  master = {
    stages: (await db.query<Stage>("select * from public.stages")).rows,
    instrumentSteps: (await db.query<InstrumentStep>("select * from public.instrument_steps order by id")).rows,
  };
  await db.close();
});
const state = (patch: Partial<AppState> = {}): AppState => ({
  ...emptyState(),
  ...master,
  opd: [{ id: "pupr", name: "PUPR", short: "PUPR", head: "", budget: 0, scores: [0, 0, 0, 0] }],
  settings: { ...emptyState().settings, year: "2027" },
  ...patch,
});
let serial = 0;
const score = (
  stepId: string,
  speed: Score | null,
  accuracy: Score | null,
  patch: Partial<InstrumentScore> = {},
): InstrumentScore => ({
  id: `s${++serial}`,
  stepId,
  year: "2027",
  opdId: "pupr",
  period: "",
  recordId: null,
  applicable: true,
  speed,
  accuracy,
  note: "",
  history: [],
  ...patch,
});
const excluded = (stepId: string, patch: Partial<InstrumentScore> = {}) =>
  score(stepId, null, null, { applicable: false, note: "Tidak berlaku", ...patch });
const record = (patch: Partial<InstrumentRecord> & Pick<InstrumentRecord, "id" | "stepId">): InstrumentRecord => ({
  year: "2027",
  opdId: "pupr",
  period: "",
  object: "",
  completedOn: "2027-01-05",
  document: "Dokumen",
  note: "",
  status: "Terverifikasi",
  reviewNote: "",
  history: [],
  evidence: [],
  ...patch,
});
const indicators = (scores: InstrumentScore[], patch: Partial<AppState> = {}, opdId: string | null = "pupr") =>
  indicatorBook(state({ instrumentScores: scores, ...patch }), steps)(opdId);
const find = (list: ReturnType<typeof indicators>, id: string) => list.find((i) => i.step.id === id)!;

test("speed is 100 on time, 50 up to seven calendar days late, and 0 afterwards", () => {
  const at = (day: string) => speedScore("2027-02-25", day);
  assert.deepEqual(
    ["2027-01-01", "2027-02-25", "2027-02-26", "2027-03-04", "2027-03-05"].map(at),
    [100, 100, 50, 50, 0],
  );
});

test("categories use the unrounded value and missing values are not zero", () => {
  assert.deepEqual(
    [100, 85, 84.9, 70, 69.99, 55, 40, 39.9, 0, null].map(scoreCategory),
    ["Sangat Baik", "Sangat Baik", "Baik", "Baik", "Cukup", "Cukup", "Kurang", "Sangat Kurang", "Sangat Kurang", "Belum Dinilai"],
  );
  assert.equal(mean([]), null);
  assert.equal(mean([0.1, 0.2, 0.3]), 0.2);
});

test("each of the 173 steps is scored once, for the regency or for every PD", () => {
  const pd = indicators([]);
  const regency = indicators([], {}, null);
  assert.deepEqual([pd.length, regency.length, new Set([...pd, ...regency].map((i) => i.step.id)).size], [126, 47, 173]);
  const inactive = state({
    instrumentSteps: master.instrumentSteps.map((s) => (s.groupId === "D08.02" ? { ...s, active: false } : s)),
  });
  assert.ok(indicatorBook(inactive, steps)("pupr").every((i) => !i.step.id.startsWith("D08.02")));
});

test("an unscored recap has no value or category instead of zero", () => {
  const { overall, rows, methodA, methodB } = recap(indicators([]));
  assert.deepEqual([overall.scored, overall.total, overall.value, methodA, methodB], [0, 126, null, null, null]);
  assert.ok(rows.every((r) => r.value === null));
  // Satu aspek saja belum menjadi nilai.
  const partial = indicators([score("D04.01.01", 100, null)]);
  assert.equal(find(partial, "D04.01.01").status, "Belum Dinilai");
  assert.equal(recap(partial).methodA, null);
});

test("a repeated step counts as one indicator whatever the number of periods or packages", () => {
  const list = indicators(
    [
      score("D04.01.05", 100, 100, { period: "T1" }),
      score("D04.01.05", 50, 100, { period: "T2" }),
      excluded("D04.01.05", { period: "T3" }),
      score("D04.01.01", 0, 0),
      score("D03.04.04", 100, 100, { recordId: "p1" }),
      score("D03.04.04", 0, 50, { recordId: "p2" }),
    ],
    {
      instrumentRecords: [
        record({ id: "p1", stepId: "D03.04.04", period: "03", object: "Jalan A" }),
        record({ id: "p2", stepId: "D03.04.04", period: "03", object: "Jalan B" }),
      ],
    },
  );
  const quarterly = find(list, "D04.01.05");
  assert.deepEqual([quarterly.expected, quarterly.speed, quarterly.accuracy, quarterly.value], [4, 75, 100, 87.5]);
  assert.equal(find(list, "D03.04.04").value, 62.5);
  const service = recap(list).rows.find((r) => r.dimension.no === "04")!;
  assert.deepEqual([service.scored, service.total, service.value], [2, 13, 43.75]);
});

test("steps that do not apply leave the denominator and a whole-step score comes first", () => {
  const all = ["T1", "T2", "T3", "T4"].map((period) => excluded("D04.01.05", { period }));
  assert.equal(find(indicators(all), "D04.01.05").status, "Tidak Berlaku");
  assert.equal(find(indicators(all.slice(1)), "D04.01.05").status, "Belum Dinilai");
  const whole = indicators([score("D04.01.05", 100, 100, { period: "T1" }), excluded("D04.01.05")]);
  assert.equal(find(whole, "D04.01.05").status, "Tidak Berlaku");
  const { overall } = recap(whole);
  assert.deepEqual([overall.total, overall.excluded, overall.value], [125, 1, null]);
});

test("the two overall methods differ when dimensions have different numbers of indicators", () => {
  // Contoh pada analisis instrumen: satu dimensi bernilai 100 dan yang lain 50.
  const list = indicators([]).map((i) => i.step.id);
  const { methodA, methodB, rows } = recap(
    indicators(list.map((id) => (id.startsWith("D01") ? score(id, 100, 100) : score(id, 50, 50)))),
  );
  assert.equal(methodA!.toFixed(2), ((18 * 100 + 108 * 50) / 126).toFixed(2));
  assert.equal(methodB!.toFixed(2), "55.56");
  for (const r of rows) assert.equal(r.value, (r.speed! + r.accuracy!) / 2);
});

test("suggestions use certain dates only and never grant accuracy from an upload", () => {
  const doc = (patch: Partial<StageDocument>): StageDocument => ({
    id: "d", stageId: "renja-pd", year: "2028", opdId: "pupr", title: "", note: "", reviewNote: "",
    decreeNumber: "", status: "Ditetapkan", history: [], evidence: [], ...patch,
  });
  const run = (id: string, patch: Partial<AppState>, today: string, whole = false) => {
    const data = state(patch);
    const opdId = indicatorBook(data, steps)("pupr").some((i) => i.step.id === id) ? "pupr" : null;
    return executionsOf(data, null, find(indicatorBook(data, steps)(opdId), id), opdId, whole, today);
  };
  const suggestion = (...args: Parameters<typeof run>) => run(...args).executions[0].suggestion;
  const deadline = master.stages.find((s) => s.id === "renja-pd")!;
  const day = (offset: number) => {
    const d = new Date(Date.UTC(2027, deadline.dueMonth! - 1, deadline.dueDay! + offset));
    return d.toISOString().slice(0, 10);
  };
  const approved = (offset: number) => ({ stageDocuments: [doc({ approvedAt: `${day(offset)}T02:00:00Z` })] });
  assert.deepEqual(
    [0, 7, 8].map((late) => suggestion("D01.04.04", approved(late), "2027-12-01")),
    [100, 50, 0].map((speed) => ({ applicable: true, speed })),
  );
  // Dokumen yang belum ditetapkan belum dinilai sampai terlambat lebih dari tujuh hari.
  const pending = { stageDocuments: [doc({ status: "Diajukan" })] };
  assert.equal(suggestion("D01.04.04", pending, day(7)), null);
  assert.deepEqual(suggestion("D01.04.04", pending, day(8)), { applicable: true, speed: 0 });

  // Langkah instrumen: hanya catatan terverifikasi dengan tenggat pasti yang disarankan.
  const grant = (patch: Partial<InstrumentRecord>) => ({
    instrumentRecords: [record({ id: "h", stepId: "D03.06.02", completedOn: "2027-03-03", ...patch })],
  });
  assert.deepEqual(suggestion("D03.06.02", grant({}), "2027-04-01"), { applicable: true, speed: 50 });
  assert.equal(suggestion("D03.06.02", grant({ status: "Dilaporkan" }), "2027-03-05"), null);
  const missing = suggestion("D03.06.02", {}, "2027-04-01")!;
  assert.deepEqual([missing.speed, missing.accuracy], [0, 0]);
  assert.equal(draftError({ ...emptyDraft, ...missing }), "");
  assert.equal(suggestion("D04.01.01", {}, "2027-12-31"), null);

  const quarterly = run("D04.01.05", {}, "2027-12-31").executions;
  assert.deepEqual(quarterly.map((e) => e.period), ["T1", "T2", "T3", "T4"]);
  assert.deepEqual(run("D04.01.05", {}, "2027-12-31", true).executions.map((e) => e.key), [wholeKey("D04.01.05")]);

  // PD tanpa desa binaan dan dokumen lima tahunan di luar tahun tenggatnya disarankan tidak berlaku.
  assert.equal(suggestion("D01.05.04", {}, "2027-12-31")!.applicable, false);
  const period = { settings: { ...emptyState().settings, year: "2027", inaugurationDate: "2025-02-20" } };
  assert.equal(suggestion("D01.01.01", period, "2027-12-31")!.applicable, false);
  assert.equal(suggestion("D01.01.01", {}, "2027-12-31"), null);
});

test("saving a sheet inserts, updates, clears, and replaces scores", () => {
  const draft = (patch: Partial<Draft>): Draft => ({ ...emptyDraft, ...patch });
  assert.match(draftError(draft({ accuracy: 50 })), /Catatan wajib/);
  assert.match(draftError(draft({ applicable: false, note: " " })), /Alasan/);
  assert.equal(draftError(draft({ speed: 0 })), "");
  const before = [
    score("D04.01.01", 100, 100, { id: "a" }),
    score("D04.01.02", 100, 100, { id: "b" }),
    score("D04.01.05", 100, 100, { id: "t1", period: "T1" }),
    score("D04.01.01", 50, 100, { id: "lain", opdId: "dikbud" }),
    score("D04.01.01", 50, 100, { id: "lama", year: "2026" }),
  ];
  const after = applyDrafts(
    before,
    { year: "2027", opdId: "pupr" },
    new Map([
      [wholeKey("D04.01.01"), draft({ speed: 50, accuracy: 50, note: " Biaya belum dimuat. " })],
      [wholeKey("D04.01.02"), draft({})],
      ["D04.01.05|T2|", draft({ speed: 100 })],
      ["D03.04.04||p1", draft({ accuracy: 100 })],
    ]),
    () => "baru",
  );
  assert.deepEqual(
    after.map((s) => [s.id, s.period, s.recordId, s.speed, s.accuracy, s.note]),
    [
      ["a", "", null, 50, 50, "Biaya belum dimuat."],
      ["t1", "T1", null, 100, 100, ""],
      ["lain", "", null, 50, 100, ""],
      ["lama", "", null, 50, 100, ""],
      ["baru", "T2", null, 100, null, ""],
      ["baru", "", "p1", null, 100, ""],
    ],
  );
  const whole = applyDrafts(
    before,
    { year: "2027", opdId: "pupr" },
    new Map([[wholeKey("D04.01.05"), draft({ applicable: false, note: "Tidak berlaku" })]]),
    () => "w",
  );
  assert.deepEqual(whole.map((s) => s.id), ["a", "b", "lain", "lama", "w"]);
});
