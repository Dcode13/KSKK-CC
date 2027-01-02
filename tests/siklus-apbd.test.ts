import assert from "node:assert/strict";
import { test } from "node:test";
import phases from "../src/lib/kskk/siklus-apbd-2027.json";
import catalog from "../src/lib/kskk/monev-steps.json";
import { apbdChecks, apbdHref, apbdInstrumentHref } from "../src/lib/kskk/apbd";
import { findGroup, monevHref } from "../src/lib/kskk/monev-catalog";
import { unitDocuments } from "../src/lib/kskk/submissions";
import { inbox } from "../src/lib/kskk/workflow";
import { emptyState, type ApbdEntry, type AppState, type Profile } from "../src/lib/supabase/types";

test("setiap pemeriksaan APBD 2027 merujuk langkah DIM yang tersedia", () => {
  const ids = new Set(Object.values(catalog).flat().map((step) => step.id));
  const linked = new Set<string>();
  assert.deepEqual(phases.map((p) => p.id), [
    "P1", "P2", "P3", "P4", "P5", "P6", "L1", "L2", "L3", "L4", "L5", "L6",
  ]);
  const checks = phases.flatMap((phase) => phase.checks);
  assert.equal(checks.length, 31);
  for (const check of checks) {
    assert.ok(check.date && check.target && check.evidence && check.note);
    assert.ok(check.steps.length);
    assert.equal(check.steps.length, new Set(check.steps).size);
    for (const id of check.steps) {
      assert.ok(ids.has(id), id);
      linked.add(id);
    }
  }
  assert.equal(linked.size, 49);
  assert.deepEqual([...new Set([...linked].map((id) => id.slice(0, 3)))].sort(),
    ["D01", "D02", "D03", "D06", "D07", "D08", "D09"]);
});

test("tautan siklus membuka titik dan PD yang sama di setiap kelompok instrumen", () => {
  for (const check of apbdChecks) {
    const unit = "pd & bagian";
    const phase = new URL(apbdHref(check.code, unit), "https://kskk.local");
    assert.equal(phase.searchParams.get("tahap"), check.phase.id);
    assert.equal(phase.searchParams.get("opd"), unit);
    assert.equal(phase.hash, "#titik-" + check.code);
    for (const step of check.steps) {
      const { dimension, group } = findGroup(step.slice(0, 6))!;
      const link = new URL(apbdInstrumentHref(check.code, step, unit), phase);
      assert.equal(link.pathname, monevHref(dimension, group));
      assert.equal(link.searchParams.get("opd"), unit);
      assert.equal(link.searchParams.get("langkah"), step);
      assert.equal(link.hash, `#pantau-${step}-${check.code}`);
    }
  }
});

test("tugas pemeriksaan dan revisi APBD mengikuti dimensi tujuan dan PD pengirim", () => {
  const row: ApbdEntry = {
    id: "satu", year: "2027", checkCode: "L1.1", activity: "SK PPK", opdId: "pupr",
    completedOn: "2027-01-10", result: "Selesai", reviewer: "D08", status: "Diajukan",
    history: [], reviewNote: "", evidence: [],
  };
  const tasks = (role: Profile["role"], opdId: string | null = null) =>
    inbox({ ...emptyState(), apbdEntries: [row] }, { role, opdId, id: "u", active: true, name: "A" })
      .filter((item) => item.key === "apbd-satu");
  assert.deepEqual(tasks("Pemeriksa D03"), []);
  assert.equal(tasks("Pemeriksa D08")[0].href, apbdInstrumentHref(row.checkCode, "D08.02.12", "pupr"));
  row.status = "Dikembalikan";
  assert.deepEqual(tasks("Pemeriksa D08"), []);
  assert.deepEqual(tasks("Kepala OPD", "pendidikan"), []);
  assert.equal(tasks("Operator OPD", "pupr")[0].href, apbdHref(row.checkCode, "pupr"));
});

test("dokumen tiap PD dihitung per titik pantau tanpa draf dan tanpa hitungan ganda", () => {
  const entry = (id: string, checkCode: string, opdId: string, status: ApbdEntry["status"]): ApbdEntry => ({
    id, year: "2027", checkCode, activity: id, opdId, completedOn: "2027-01-10", result: "Selesai",
    reviewer: "D03", status, history: [], reviewNote: "", evidence: [],
  });
  const opd = [["a", "Arsip"], ["p", "PUPR"], ["k", "Kominfo"]].map(([id, short]) =>
    ({ id, short, name: short }) as AppState["opd"][number]);
  const state = { opd, apbdEntries: [
    entry("satu", "L1.1", "p", "Diajukan"), entry("dua", "L1.1", "p", "Terverifikasi"),
    entry("tiga", "P1.1", "p", "Dikembalikan"), entry("draf", "L1.1", "k", "Draf"),
  ] };
  const all = unitDocuments(state, apbdChecks);
  assert.deepEqual(all.map((u) => [u.short, u.sent, u.documents.length]), [["PUPR", 2, 31], ["Arsip", 0, 31], ["Kominfo", 0, 31]]);
  assert.deepEqual(all[0].documents.filter((d) => d.entries.length).map((d) => [d.check.code, d.entries.length]), [["P1.1", 1], ["L1.1", 2]]);
  const scoped = unitDocuments(state, apbdChecks.filter((check) => check.phase.id === "L1"));
  assert.deepEqual([scoped[0].sent, scoped[0].documents.length], [1, 2]);
});
