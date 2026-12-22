// Isi Excel tahapan KSKK 2027 (docs/prd/monev-kskk/tahapan-kskk-2027.json, dari scripts/import-tahapan-kskk.mjs)
// harus tetap sesuai dengan katalog 173 langkah di aplikasi dan dengan angka di PDF KSKK 2027 Evaluasi dan Perencanaan.
import { test } from "node:test";
import assert from "node:assert/strict";
import excel from "../docs/prd/monev-kskk/tahapan-kskk-2027.json";
import stepsByGroup from "../src/lib/kskk/monev-steps.json";
import type { MonevStep } from "../src/lib/kskk/monev-catalog";

type Rule = { kind: string; from?: string; to?: string; plus?: string };
type Stage = { id: string; no: string; final: boolean; dueDate: Rule | null; proposedDate: boolean; conditional: boolean; findings: number[] };
type Step = {
  stepId: string; no: string; name: string; variable: string | null; evidence: string | null; deadline: string | null;
  target: string | null; findings: number[]; stages: Stage[];
};
type Source = {
  inputs: { key: string; type: string }[];
  dimensions: { no: number; steps: Step[] }[];
  findings: { no: number }[];
  glossary: { section: string | null }[];
  snapshot: { stepStates: Record<string, string | null>; stageStates: Record<string, string | null> };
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
