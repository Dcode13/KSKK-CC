// Isi Excel tahapan KSKK 2027 (docs/prd/monev-kskk/tahapan-kskk-2027.json, dari scripts/import-tahapan-kskk.mjs)
// harus tetap sesuai dengan katalog 173 langkah di aplikasi dan dengan angka di PDF KSKK 2027 Evaluasi dan Perencanaan.
// Tabel instrument_stages memuat isi yang sama, dan src/lib/kskk/tahapan.ts menghitung tanggal batas serta statusnya
// seperti Excel, kecuali bahwa yang dinilai hanya hasil akhir setiap langkah.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { createDatabase } from "./support/database";
import excel from "../docs/prd/monev-kskk/tahapan-kskk-2027.json";
import stepsByGroup from "../src/lib/kskk/monev-steps.json";
import type { MonevStep } from "../src/lib/kskk/monev-catalog";
import {
  dueDate, dueRuleText, stageDue, stagesByStep, stepProgress, stageState, type DueInputs, type DueRule, type InstrumentStage,
} from "../src/lib/kskk/tahapan";

type Rule = { kind: string; from?: string; to?: string; plus?: string };
type Stage = {
  id: string; no: string; name: string; output: string | null; deadline: string | null; dueDate: Rule | null;
  proposedDate: boolean; responsible: string | null; basis: string | null; final: boolean; conditional: boolean;
  teamNote: string | null; findings: number[];
};
type Step = {
  stepId: string; no: string; name: string; variable: string | null; evidence: string | null; deadline: string | null;
  target: string | null; findings: number[]; stages: Stage[];
};
type Source = {
  inputs: { key: string; type: string }[];
  dimensions: { no: number; steps: Step[] }[];
  findings: { no: number }[];
  glossary: { section: string | null }[];
  snapshot: {
    inputs: { tahun: number; pelantikan: string };
    dueDates: Record<string, string | null>;
    stepStates: Record<string, string | null>;
    stageStates: Record<string, string | null>;
  };
};
const source: Source = excel;
const catalog: MonevStep[] = Object.values(stepsByGroup as Record<string, MonevStep[]>).flat();
const steps = source.dimensions.flatMap((d) => d.steps);
const stages = steps.flatMap((s) => s.stages);
const tidy = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

test("the Excel has 173 steps and 738 stages in the same order as the application catalog", () => {
  assert.deepEqual(
    source.dimensions.map((d) => [d.no, d.steps.length, d.steps.reduce((n, s) => n + s.stages.length, 0)]),
    [[1, 38, 157], [2, 23, 93], [3, 22, 92], [4, 13, 56], [5, 8, 37], [6, 6, 30], [7, 12, 54], [8, 28, 126], [9, 23, 93]],
  );
  assert.equal(stages.length, 738);
  assert.deepEqual(steps.map((s) => s.stepId), catalog.map((s) => s.id));
  // Teks langkah sama dengan Instrumen; batas dan target 19a memang kosong di Instrumen (Temuan 3 dan 5).
  for (const step of steps) {
    const original = catalog.find((s) => s.id === step.stepId)!;
    assert.deepEqual(
      [step.name, step.variable, step.evidence, step.deadline, step.target].map(tidy),
      [original.name, original.variable, original.evidence, original.deadline, original.target].map(tidy),
      step.stepId,
    );
  }
});

test("each step has one final stage, numbered stages, and deadline rules on known inputs", () => {
  assert.equal(new Set(stages.map((s) => s.id)).size, stages.length);
  const inputs = new Set(source.inputs.filter((i) => i.type !== "teks").map((i) => i.key));
  for (const step of steps) {
    assert.equal(step.stages.filter((s) => s.final).length, 1, step.stepId);
    assert.deepEqual(step.stages.map((s) => s.no), step.stages.map((_, i) => `${step.no}.${i + 1}`), step.stepId);
    for (const { dueDate: rule, id } of step.stages) {
      if (!rule) continue;
      assert.ok(["date", "days", "months", "workdays", "share"].includes(rule.kind), id);
      for (const key of [rule.from, rule.to, rule.plus]) if (key) assert.ok(inputs.has(key), `${id} ${key}`);
    }
  }
  assert.equal(stages.filter((s) => s.dueDate).length, 607);
  // Tahap hasil akhir tidak selalu tahap terakhir: tujuh langkah masih punya tahap sesudahnya.
  assert.deepEqual(
    steps.filter((s) => !s.stages.at(-1)!.final).map((s) => s.stepId),
    ["D01.03.10", "D01.05.03", "D03.03.01", "D06.01.05", "D08.01.04", "D08.02.10", "D09.06.03"],
  );
  // Temuan 27: 40 langkah tanpa tanggal pasti, ditandai sebagai usulan.
  assert.equal(stages.filter((s) => s.final && s.proposedDate).length, 40);
  assert.equal(stages.filter((s) => s.conditional).length, 23);
});

test("findings, glossary, and the Excel summary match the PDF", () => {
  assert.deepEqual(source.findings.map((f) => f.no), Array.from({ length: 39 }, (_, i) => i + 1));
  const referenced = [...steps.flatMap((s) => s.findings), ...stages.flatMap((s) => s.findings)];
  assert.ok(referenced.length > 0 && referenced.every((n) => n >= 1 && n <= 39));
  assert.equal(source.glossary.filter((g) => g.section === "Singkatan dan istilah").length, 108);
  // PDF hlm. 6: 161 langkah Belum mulai dan 12 Belum diisi pada tahun pengisian 2027.
  const states = Object.values(source.snapshot.stepStates);
  assert.equal(states.length, 173);
  assert.equal(states.filter((s) => s === "Belum mulai").length, 161);
  assert.equal(states.filter((s) => s === "Belum diisi").length, 12);
  assert.equal(Object.keys(source.snapshot.stageStates).length, 738);
});

let db: PGlite;
let table: InstrumentStage[];
before(async () => {
  db = await createDatabase();
  table = (await db.query<InstrumentStage>("select * from public.instrument_stages order by id")).rows;
});
after(() => db.close());

test("the instrument_stages table holds the 738 stages of the Excel", () => {
  const rows = new Map(table.map((row) => [row.id, row]));
  assert.equal(rows.size, 738);
  for (const step of steps)
    step.stages.forEach((stage, i) => {
      const row = rows.get(stage.id);
      assert.ok(row, stage.id);
      assert.deepEqual(
        [row.stepId, row.position, row.no, row.name, row.output, row.deadline, row.dueRule, row.proposedDate,
          row.responsible, row.basis, row.final, row.conditional, row.teamNote],
        [step.stepId, i + 1, stage.no, stage.name, stage.output ?? "", stage.deadline ?? "", stage.dueDate, stage.proposedDate,
          stage.responsible ?? "", stage.basis ?? "", stage.final, stage.conditional, stage.teamNote ?? ""],
        stage.id,
      );
    });
});

const sample: DueInputs = { tahun: source.snapshot.inputs.tahun, pelantikan: source.snapshot.inputs.pelantikan };
// Perhitungan terakhir Excel (sourceModified 20 Desember 2026) dengan isian contoh: tahun 2027, pelantikan 20 Juni 2025.
const calculated = "2026-12-20";

test("due dates follow the Excel formulas", () => {
  for (const stage of table) assert.equal(dueDate(stage.dueRule, sample), source.snapshot.dueDates[stage.id], stage.id);
  // Aturan dari tanggal paket dan LHP, yang kosong pada isian contoh.
  const inputs: DueInputs = {
    tahun: 2027, spmk: "2027-03-01", selesai: "2027-06-29", pemeliharaan: 180, lhp: "2027-03-05", pelantikan: "2025-08-31",
  };
  const due = (rule: DueRule, at = inputs) => dueDate(rule, at);
  assert.equal(due({ kind: "workdays", from: "lhp", days: 3 }), "2027-03-10"); // Jumat + 3 hari kerja
  assert.equal(due({ kind: "share", from: "spmk", to: "selesai", percent: 25 }), "2027-03-31");
  assert.equal(due({ kind: "days", from: "selesai", plus: "pemeliharaan", days: 0 }), "2027-12-26");
  assert.equal(due({ kind: "days", from: "spmk", days: -14 }), "2027-02-15");
  assert.equal(due({ kind: "months", from: "pelantikan", months: 6 }), "2026-02-28"); // akhir bulan, seperti EDATE
  assert.equal(due({ kind: "date", month: 13, day: 10 }), "2028-01-10"); // bulan 13: Januari tahun berikutnya
  assert.equal(due({ kind: "days", from: "kontrak", days: 7 }), null);
  assert.equal(due({ kind: "share", from: "spmk", to: "selesai", percent: 50 }, { tahun: 2027, spmk: "2027-03-01" }), null);
  assert.equal(due({ kind: "days", from: "selesai", plus: "pemeliharaan", days: 0 }, { tahun: 2027, selesai: "2027-06-29" }), null);
});

test("every stage shows a due date or a readable deadline", () => {
  // Tanpa tanggal pelantikan dan tanggal paket: hanya tanggal tetap yang dapat dihitung, sisanya berupa kalimat.
  const year = { tahun: 2027 };
  for (const stage of table) {
    const due = stageDue(stage, year);
    assert.ok(due.date || due.text, stage.id);
    if (stage.dueRule?.kind === "date") assert.deepEqual(due, { date: dueDate(stage.dueRule, year), text: "" }, stage.id);
  }
  const first = table.find((stage) => stage.id === "D01.01.01-1")!;
  assert.deepEqual(stageDue(first, year), { date: null, text: "2 hari setelah pelantikan Kepala Daerah" });
  assert.deepEqual(stageDue(first, sample), { date: "2025-06-22", text: "2 hari setelah pelantikan Kepala Daerah" });
  const contract = table.find((stage) => stage.id === "D03.04.01-1")!;
  assert.deepEqual(stageDue(contract, sample), { date: null, text: "7 hari sebelum tanda tangan kontrak" });

  const text = (rule: DueRule) => dueRuleText(rule);
  assert.equal(text({ kind: "date", month: 6, day: 20 }), "20 Juni");
  assert.equal(text({ kind: "date", month: 13, day: 10 }), "10 Januari tahun berikutnya");
  assert.equal(text({ kind: "days", from: "kontrak", days: 0 }), "Saat tanda tangan kontrak");
  assert.equal(text({ kind: "days", from: "spmk", days: -14 }), "14 hari sebelum mulai kerja (SPMK)");
  assert.equal(text({ kind: "days", from: "selesai", plus: "pemeliharaan", days: 7 }), "7 hari setelah masa pemeliharaan berakhir");
  assert.equal(text({ kind: "months", from: "pelantikan", months: 6 }), "6 bulan setelah pelantikan Kepala Daerah");
  assert.equal(text({ kind: "workdays", from: "lhp", days: 3 }), "3 hari kerja setelah LHP diterima");
  assert.equal(text({ kind: "share", from: "spmk", to: "selesai", percent: 25 }), "25% waktu kontrak");
});

test("stage and step states match the Excel at its last calculation", () => {
  for (const stage of table)
    assert.equal(
      stageState(dueDate(stage.dueRule, sample), null, calculated, sample.tahun),
      source.snapshot.stageStates[stage.id],
      stage.id,
    );
  const progress = [...stagesByStep(table)].map(([stepId, rows]) => [stepId, stepProgress(rows, () => null, sample, calculated)] as const);
  assert.equal(progress.length, 173);
  for (const [stepId, result] of progress) {
    assert.equal(result.state, source.snapshot.stepStates[stepId], stepId);
    assert.equal(result.done, 0);
    assert.equal(result.current?.position, 1, stepId);
  }
  // PDF hlm. 6: 161 Belum mulai, 12 Belum diisi.
  assert.equal(progress.filter(([, r]) => r.state === "Belum mulai").length, 161);
  assert.equal(progress.filter(([, r]) => r.state === "Belum diisi").length, 12);
});

test("only the stages up to the final one decide completion and speed", () => {
  // Langkah 23 Perbup RKPD Perubahan: 23.4 ditandatangani paling lambat 20 Juni, 23.5 input SIPD sesudahnya.
  const perbup = stagesByStep(table).get("D01.03.10")!;
  assert.deepEqual(perbup.map((s) => [s.no, s.final, dueDate(s.dueRule, sample)]), [
    ["23.1", false, "2027-05-30"], ["23.2", false, "2027-06-05"], ["23.3", false, "2027-06-14"],
    ["23.4", true, "2027-06-20"], ["23.5", false, "2027-06-30"],
  ]);
  const run = (dates: Record<string, string>, today: string) =>
    stepProgress(perbup, (stage) => dates[stage.no], sample, today);
  const onTime = { "23.1": "2027-05-28", "23.2": "2027-06-04", "23.3": "2027-06-14", "23.4": "2027-06-18" };
  // Perbup tepat waktu: Selesai dan 100, walau input SIPD belum dan sudah lewat batasnya. Rumus Excel memberi Lewat batas.
  const done = run(onTime, "2027-07-15");
  assert.deepEqual([done.state, done.speed, done.done, done.total, done.current?.no, done.due], ["Selesai", 100, 4, 5, "23.5", "2027-06-20"]);
  assert.equal(done.stages[4].state, "Lewat batas");
  // Input SIPD sepuluh hari setelah batasnya tidak menurunkan nilai Perbup yang tepat waktu.
  assert.equal(run({ ...onTime, "23.5": "2027-07-10" }, "2027-07-15").speed, 100);
  assert.equal(run({ ...onTime, "23.4": "2027-06-25" }, "2027-07-15").speed, 50);
  assert.equal(run({ ...onTime, "23.4": "2027-06-28" }, "2027-07-15").speed, 0);
  assert.equal(run({ ...onTime, "23.4": "2027-06-25" }, "2027-07-15").stages[3].state, "Selesai, terlambat");
  // Tahap sebelum hasil akhir tetap harus bertanggal, seperti rumus Excel: 23.2 yang terlewat membuatnya Lewat batas.
  const gap = Object.fromEntries(Object.entries(onTime).filter(([no]) => no !== "23.2"));
  const skipped = run(gap, "2027-06-19");
  assert.deepEqual([skipped.state, skipped.speed, skipped.current?.no], ["Lewat batas", null, "23.2"]);
  assert.equal(run(gap, "2027-06-03").state, "Berjalan");
  // Belum selesai: nilai 0 baru diberikan lebih dari tujuh hari setelah batas langkah.
  assert.deepEqual([run({ "23.1": "2027-05-28" }, "2027-06-01").state, run({ "23.1": "2027-05-28" }, "2027-06-01").speed], ["Berjalan", null]);
  assert.deepEqual([run({ "23.1": "2027-05-28" }, "2027-06-10").state, run({ "23.1": "2027-05-28" }, "2027-06-10").speed], ["Lewat batas", null]);
  assert.equal(run({ "23.1": "2027-05-28" }, "2027-06-27").speed, null);
  assert.equal(run({ "23.1": "2027-05-28" }, "2027-06-28").speed, 0);
  assert.deepEqual([run({}, "2027-05-01").state, run({}, "2027-05-01").speed], ["Belum mulai", null]);
  // Langkah tanpa tanggal batas tidak punya Nilai Kecepatan meski selesai.
  const [, undated] = [...stagesByStep(table)].find(([, rows]) => !rows.find((s) => s.final)!.dueRule)!;
  const finished = stepProgress(undated, () => "2027-03-01", sample, "2027-04-01");
  assert.deepEqual([finished.state, finished.speed, finished.current], ["Selesai", null, null]);
});

test("only the administrator edits stages, and numbering and the final stage stay fixed", async () => {
  const users = { admin: "Admin KSKK", operator: "Operator OPD" } as const;
  const ids = { admin: "00000000-0000-4000-8000-000000000301", operator: "00000000-0000-4000-8000-000000000302" };
  for (const [name, role] of Object.entries(users)) {
    const id = ids[name as keyof typeof ids];
    await db.query("insert into auth.users(id,email) values ($1,$2)", [id, `${name}.tahapan@example.test`]);
    await db.query('update public.profiles set name=$1,role=$2,"opdId"=$3,active=true where id=$4',
      [name, role, name === "operator" ? "pupr" : null, id]);
  }
  const reject = async (sql: string, code: string) => {
    await db.exec("savepoint expected_error");
    await assert.rejects(db.query(sql), (e: { code: string }) => e.code === code);
    await db.exec("rollback to expected_error; release expected_error");
  };
  const as = (user: keyof typeof ids) => db.query("select set_config('request.jwt.claim.sub',$1,true)", [ids[user]]);
  const stage = "D01.03.10-4";
  await db.exec("begin");
  try {
    await db.exec("set local role anon");
    await reject("select 1 from public.instrument_stages", "42501");
    await db.exec("reset role; set local role authenticated");
    await as("operator");
    assert.equal((await db.query("select 1 from public.instrument_stages")).rows.length, 738);
    const denied = await db.query(`update public.instrument_stages set name='Ubah' where id='${stage}'`);
    assert.equal(denied.affectedRows, 0);
    await as("admin");
    await db.query(`update public.instrument_stages set "dueRule"='{"kind":"date","month":6,"day":25}', "proposedDate"=true where id='${stage}'`);
    const changed = (await db.query<InstrumentStage & { version: number }>(`select * from public.instrument_stages where id='${stage}'`)).rows[0];
    assert.deepEqual([changed.dueRule, changed.proposedDate, changed.version], [{ kind: "date", month: 6, day: 25 }, true, 2]);
    await reject(`update public.instrument_stages set "dueRule"='{"kind":"date","month":6}' where id='${stage}'`, "23514");
    await reject(`update public.instrument_stages set "dueRule"='{"kind":"days","from":"besok","days":1}' where id='${stage}'`, "23514");
    await reject(`update public.instrument_stages set final=false where id='${stage}'`, "42501");
    await reject(`update public.instrument_stages set no='23.9' where id='${stage}'`, "42501");
    await reject(`delete from public.instrument_stages where id='${stage}'`, "42501");
    await reject(`insert into public.instrument_stages(id,"stepId",position,no,name) values ('D01.03.10-6','D01.03.10',6,'23.6','Baru')`, "42501");
  } finally {
    await db.exec("rollback; reset role");
  }
});
