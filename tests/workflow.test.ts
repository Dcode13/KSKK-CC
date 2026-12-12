import { test } from "node:test";
import assert from "node:assert/strict";
import { flowPages, villageSteps } from "../src/lib/kskk/flows";
import {
  addToDate,
  canAttachDocument,
  categoryFor,
  crossOpd,
  cycleFor,
  cycleLabel,
  deadlineFor,
  documentActions,
  documentFileError,
  documentName,
  gateFor,
  hasStageRole,
  inbox,
  involvedIn,
  mainBudgetStages,
  nextOpd,
  parseVillages,
  pdfOnly,
  pendingRole,
  previousPeriod,
  readsOnly,
  renjaSteps,
  renjaYear,
  reportDueDate,
  slotFor,
  slotsFor,
  stageDeadline,
  stageHref,
  stageTiming,
  stageWindow,
  stepTone,
  villageSlot,
  villageTally,
  windowLabel,
  workSlots,
} from "../src/lib/kskk/workflow";
import {
  emptyState,
  type AppState,
  type Profile,
  type Stage,
  type StageDocument,
  type Village,
  type VillageProgress,
} from "../src/lib/supabase/types";

const stage = (s: Partial<Stage> & Pick<Stage, "id">): Stage => ({
  phase: "perencanaan",
  dimension: "II",
  reference: "2.5",
  sort: 1,
  name: s.id,
  output: s.id,
  scope: "opd",
  author: "OPD",
  verifier: null,
  approver: "KEPALA_OPD",
  yearOffset: -1,
  dueMonth: null,
  dueDay: null,
  dueNote: "",
  prerequisites: [],
  workspace: null,
  ...s,
});
const stages = [
  stage({ id: "se-renja", scope: "daerah", author: "BUPATI", approver: "BUPATI", dueMonth: 2, dueDay: 1 }),
  stage({ id: "renja-pd", verifier: "BAPPEDA", approver: "BUPATI", dueMonth: 7, dueDay: 30, prerequisites: ["se-renja"] }),
  stage({ id: "lk-opd", phase: "pelaporan", yearOffset: 1, dueMonth: 2, dueDay: 29 }),
  stage({ id: "lkpd", phase: "pelaporan", scope: "daerah", author: "BPKAD", approver: "BUPATI", yearOffset: 1, prerequisites: ["lk-opd"] }),
  stage({ id: "rok", yearOffset: 0, prerequisites: ["renja-pd"], workspace: "/perencanaan" }),
];
const profile = (role: Profile["role"], opdId: string | null = null): Profile => ({
  id: role,
  name: role,
  role,
  opdId,
  active: true,
});
const doc = (d: Partial<StageDocument> & Pick<StageDocument, "id" | "stageId">): StageDocument => ({
  year: "2027",
  opdId: "pupr",
  title: d.id,
  note: "",
  reviewNote: "",
  decreeNumber: "",
  status: "Draf",
  history: [],
  evidence: [],
  ...d,
});
const state = (patch: Partial<AppState> = {}): AppState => ({
  ...emptyState(),
  stages,
  opd: [
    { id: "pupr", name: "PUPR", short: "Dinas PUPR", head: "", budget: 0, scores: [] },
    { id: "dikbud", name: "Dikbud", short: "Dinas Pendidikan", head: "", budget: 0, scores: [] },
  ],
  ...patch,
});

test("deadlines follow the N-1/N/N+1 offsets and clamp to month length", () => {
  assert.equal(stageDeadline(stages[1], "2027"), "2026-07-30");
  assert.equal(stageDeadline(stages[2], "2026"), "2027-02-28");
  assert.equal(stageDeadline(stages[2], "2027"), "2028-02-29");
  assert.equal(stageDeadline(stages[3], "2026"), null);
});

test("stage roles mirror the database mapping", () => {
  const operator = profile("Operator OPD", "pupr");
  assert.equal(hasStageRole(operator, "OPD", "pupr"), true);
  assert.equal(hasStageRole(operator, "OPD", "dikbud"), false);
  assert.equal(hasStageRole(operator, "KEPALA_OPD", "pupr"), false);
  assert.equal(hasStageRole(profile("Pimpinan Daerah"), "BUPATI", null), true);
  assert.equal(hasStageRole(profile("Sekretaris Daerah"), "SEKDA", null), true);
  assert.equal(hasStageRole(profile("Sekretaris Daerah"), "BUPATI", null), false);
  assert.equal(hasStageRole(profile("Tim Pengendali KSKK"), "SEKDA", null), false);
  assert.equal(hasStageRole(profile("Admin KSKK"), "BUPATI", null), true);
  assert.equal(hasStageRole(profile("Admin KSKK"), "BUPATI", null, true), false);
  assert.equal(hasStageRole({ ...profile("Bappeda"), active: false }, "BAPPEDA", null), false);
});

test("gates need decided prerequisites, every OPD for kabupaten stages, or an unlock", () => {
  const renja = stages[1], lkpd = stages[3];
  assert.equal(gateFor(state(), renja, "2027", "pupr").open, false);
  const se = doc({ id: "se", stageId: "se-renja", opdId: null, status: "Ditetapkan" });
  assert.equal(gateFor(state({ stageDocuments: [se] }), renja, "2027", "pupr").open, true);
  const partial = state({ stageDocuments: [doc({ id: "a", stageId: "lk-opd", year: "2026", status: "Ditetapkan" })] });
  const closed = gateFor(partial, lkpd, "2026", null);
  assert.equal(closed.open, false);
  assert.deepEqual(closed.missing[0].opdIds, ["dikbud"]);
  const unlocked = state({
    stageUnlocks: [{ id: "u", stageId: "lkpd", year: "2026", opdId: null, reason: "Rekonsiliasi manual" }],
  });
  assert.equal(gateFor(unlocked, lkpd, "2026", null).unlocked, true);
  assert.equal(slotFor(state(), stages[4], "2027", "pupr").status, "Terkunci");
});

test("document actions follow the verification and approval chain", () => {
  const renja = stages[1], se = stages[0];
  const labels = (d: StageDocument, p: Profile) => documentActions(renja, d, p).map((a) => a.to);
  const draft = doc({ id: "r", stageId: "renja-pd" });
  assert.deepEqual(labels(draft, profile("Operator OPD", "pupr")), ["Diajukan"]);
  assert.deepEqual(labels(draft, profile("Operator OPD", "dikbud")), []);
  const submitted = { ...draft, status: "Diajukan" as const };
  assert.deepEqual(labels(submitted, profile("Bappeda")), ["Diverifikasi", "Revisi"]);
  assert.deepEqual(labels(submitted, profile("Pimpinan Daerah")), []);
  const verified = { ...draft, status: "Diverifikasi" as const };
  assert.deepEqual(labels(verified, profile("Pimpinan Daerah")), ["Ditetapkan", "Revisi"]);
  assert.deepEqual(labels({ ...draft, status: "Ditetapkan" }, profile("Admin KSKK")), []);
  const circular = doc({ id: "s", stageId: "se-renja", opdId: null });
  assert.deepEqual(
    documentActions(se, circular, profile("Pimpinan Daerah")).map((a) => a.to),
    ["Diajukan", "Ditetapkan"],
  );
});

test("after one PD, the next is the following PD whose document waits for this account", () => {
  const renja = stages[1];
  const opd = ["bappeda", "bpkad", "inspektorat", "kominfo"].map((id) => ({
    id, name: id, short: id, head: "", budget: 0, scores: [],
  }));
  const se = doc({ id: "se", stageId: "se-renja", opdId: null, status: "Ditetapkan" });
  const s = state({
    opd,
    stageDocuments: [
      se,
      doc({ id: "a", stageId: "renja-pd", opdId: "bappeda", status: "Diverifikasi" }),
      doc({ id: "b", stageId: "renja-pd", opdId: "bpkad", status: "Ditetapkan" }),
      doc({ id: "d", stageId: "renja-pd", opdId: "kominfo", status: "Diverifikasi" }),
    ],
  });
  const next = (from: string | null, p: Profile, data = s) =>
    nextOpd(data, renja, "2027", from, p)?.opd.id ?? null;
  const bupati = profile("Pimpinan Daerah");
  // Inspektorat belum mengunggah: dilewati Bupati, tetapi dapat dikerjakan administrator.
  assert.equal(next("bpkad", bupati), "kominfo");
  assert.equal(next("bpkad", profile("Admin KSKK")), "inspektorat");
  // Setelah PD terakhir kembali ke awal daftar; PD yang sedang dibuka tidak ditawarkan lagi.
  assert.equal(next("kominfo", bupati), "bappeda");
  assert.equal(next("bpkad", profile("Kepala OPD", "bpkad")), null);
  assert.equal(next(null, bupati), null);
  // Tahapan yang masih terkunci tidak ditawarkan.
  assert.equal(next("bpkad", profile("Admin KSKK"), { ...s, stageDocuments: [] }), null);
});

test("report periods and categories", () => {
  assert.equal(reportDueDate("2026-11", 10), "2026-12-10");
  assert.equal(reportDueDate("2026-12", 10), "2027-01-10");
  assert.equal(previousPeriod("2027-01-15"), "2026-12");
  assert.equal(previousPeriod("2026-12-10"), "2026-11");
  assert.equal(categoryFor(75), "Sesuai Rencana");
  assert.equal(categoryFor(74.9), "Perlu Perhatian");
  assert.equal(categoryFor(59.9), "Deviasi");
});

test("each role's inbox lists only the work waiting for it", () => {
  const today = "2026-07-20";
  const s = state({
    stageDocuments: [
      doc({ id: "se", stageId: "se-renja", opdId: null, status: "Ditetapkan" }),
      doc({ id: "submitted", stageId: "renja-pd", status: "Diajukan" }),
      doc({ id: "verified", stageId: "renja-pd", opdId: "dikbud", status: "Diverifikasi" }),
    ],
    reports: [
      { id: "rep", opdId: "pupr", period: "2026-06", status: "Dikirim", note: "", category: null, recommendation: "", history: [], evidence: [] },
    ],
    decisions: [
      { id: "dec", kind: "Penghargaan", period: "2026-06", opdId: "pupr", recipient: "", basis: "Terbaik", status: "Diusulkan", decreeNumber: "", decisionNote: "", history: [], evidence: [] },
    ],
  });
  const keys = (p: Profile) => inbox(s, p, today).map((i) => i.key);
  assert.deepEqual(keys(profile("Bappeda")), ["doc-submitted"]);
  assert.deepEqual(keys(profile("Pimpinan Daerah")), ["doc-verified", "decision-dec"]);
  assert.deepEqual(keys(profile("Tim Pengendali KSKK")), ["evaluate-rep"]);
  assert.deepEqual(keys(profile("Admin KSKK")), ["doc-submitted", "doc-verified", "evaluate-rep", "decision-dec"]);
  const operator = keys(profile("Operator OPD", "dikbud"));
  assert.ok(operator.includes("report-2026-06"));
  assert.ok(operator.includes("stage-renja-pd-2027-dikbud") === false);
  assert.ok(operator.every((k) => !k.startsWith("doc-")));
});

test("the inbox follows the work year: TA 2027 work means Renja TA 2028 and reports for TA 2026", () => {
  const s = state({ settings: { ...emptyState().settings, year: "2027" } });
  const keys = (role: Profile["role"], today: string, opdId: string | null = null) =>
    inbox(s, profile(role, opdId), today).map((i) => i.key);
  // Tahun kerja 2027: SE Bupati yang terbit 2027 adalah untuk Renja TA 2028 (tenggat 1 Feb 2027).
  assert.ok(keys("Pimpinan Daerah", "2027-01-15").includes("stage-se-renja-2028-null"));
  // Siklus TA 2027 (tenggat 2026) sudah dikerjakan di luar sistem dan tidak ditagih.
  assert.ok(!keys("Pimpinan Daerah", "2027-01-15").some((k) => k.includes("-2027-")));
  // Terlambat tetap ditagih sepanjang tahun tenggatnya.
  assert.ok(keys("Pimpinan Daerah", "2027-04-15").includes("stage-se-renja-2028-null"));
  // Pelaporan yang dikerjakan 2027 adalah pertanggungjawaban TA 2026.
  assert.ok(keys("Kepala OPD", "2027-02-10", "pupr").includes("stage-lk-opd-2026-pupr"));
  // Tenggat tahun kerja berikutnya masuk 30 hari sebelumnya, walau TA aktif belum diganti.
  assert.ok(!keys("Pimpinan Daerah", "2027-12-20").includes("stage-se-renja-2029-null"));
  assert.ok(keys("Pimpinan Daerah", "2028-01-05").includes("stage-se-renja-2029-null"));
});

test("work years map each stage to its TA cycle", () => {
  assert.deepEqual(
    stages.map((s) => [s.id, cycleFor(s, "2027"), stageDeadline(s, cycleFor(s, "2027"))?.slice(0, 4) ?? null]),
    [
      ["se-renja", "2028", "2027"],
      ["renja-pd", "2028", "2027"],
      ["lk-opd", "2026", "2027"],
      ["lkpd", "2026", null],
      ["rok", "2027", null],
    ],
  );
  assert.equal(renjaYear("2027"), "2028");
  assert.deepEqual(
    workSlots(state(), "2027", ["pupr"]).map((slot) => `${slot.stage.id}:${slot.year}`),
    ["se-renja:2028", "renja-pd:2028", "lk-opd:2026", "lkpd:2026", "rok:2027"],
  );
});

test("Renja steps open in Dokumen Perencanaan, other stages in the KSKK calendar", () => {
  assert.equal(stageHref("se-renja"), "/perencanaan?section=dokumen-perencanaan");
  assert.equal(
    stageHref("sop-rkpd-renja", { year: "2028", opdId: null }),
    "/perencanaan?section=dokumen-perencanaan&year=2028&stage=sop-rkpd-renja",
  );
  assert.equal(
    stageHref("renja-pd", { year: "2028", opdId: "pupr" }),
    "/perencanaan?section=dokumen-perencanaan&year=2028&stage=renja-pd&opd=pupr",
  );
  assert.equal(stageHref("lkpd"), "/kalender");
  assert.equal(
    stageHref("lk-opd", { year: "2026", opdId: "pupr" }),
    "/kalender?year=2026&stage=lk-opd&opd=pupr",
  );
  // Bupati menerbitkan SE dari Dokumen Perencanaan.
  const s = state({ settings: { ...emptyState().settings, year: "2027" } });
  const se = inbox(s, profile("Pimpinan Daerah"), "2027-01-15").find(
    (i) => i.key === "stage-se-renja-2028-null",
  );
  assert.equal(se?.href, "/perencanaan?section=dokumen-perencanaan&year=2028&stage=se-renja");
});

test("waktu pelaksanaan reads like the pedoman table", () => {
  const at = (s: Partial<Stage>) => ({ dueMonth: null, dueDay: null, yearOffset: -1, ...s });
  assert.equal(stageTiming(at({ dueMonth: 2, dueDay: 1 })), "Paling lambat 1 Februari N-1");
  assert.equal(
    stageTiming(at({ dueMonth: 5, dueDay: 15 }), "Musrenbang RKPD"),
    "Bersamaan dengan Musrenbang RKPD (maks. 15 Mei N-1)",
  );
  assert.equal(stageTiming(at({ dueMonth: 3, dueDay: 31, yearOffset: 1 })), "Paling lambat 31 Maret N+1");
  assert.equal(stageTiming(at({})), "Sesuai jadwal");
  assert.deepEqual(
    renjaSteps.map((s) => [s.title, s.pic]),
    [
      ["SE Bupati Penyusunan Renja", "Bupati"],
      ["Penetapan SOP Penyusunan Renja PD", "Sekretaris Daerah"],
      ["Pembentukan Tim Penyusun Renja PD", "Kepala PD"],
      ["Penyusunan Rancangan Awal Renja PD", "Tim Penyusun Renja PD"],
      ["Forum Konsultasi Publik & Musrenbang", "Bappeda / Kepala PD"],
      ["Penetapan Renja PD", "Bupati"],
    ],
  );
});

test("Sekda cannot start the Renja SOP until the Bupati's SE is issued", () => {
  const sop = stage({
    id: "sop-rkpd-renja",
    scope: "daerah",
    author: "SEKDA",
    approver: "SEKDA",
    prerequisites: ["se-renja"],
  });
  const s = (status?: StageDocument["status"]) =>
    state({
      stages: [...stages, sop],
      stageDocuments: status
        ? [doc({ id: "se", stageId: "se-renja", year: "2028", opdId: null, status })]
        : [],
    });
  assert.equal(slotFor(s(), sop, "2028", null).status, "Terkunci");
  assert.equal(slotFor(s("Draf"), sop, "2028", null).status, "Terkunci");
  assert.equal(slotFor(s("Ditetapkan"), sop, "2028", null).status, "Belum dimulai");
});

test("timeline windows run from the last prerequisite deadline to the stage deadline", () => {
  const se = stages[0];
  const sop = stage({ id: "sop", scope: "daerah", dueMonth: 2, dueDay: 10, prerequisites: ["se-renja"] });
  const kua = stage({ id: "kua", dueMonth: 7, dueDay: 1, prerequisites: ["perbup"] });
  const perbup = stage({ id: "perbup", dueMonth: 6, dueDay: 10 });
  const all = [...stages, sop, kua, perbup];
  assert.deepEqual(stageWindow(all, se, "2028"), { start: null, end: "2027-02-01" });
  assert.deepEqual(stageWindow(all, sop, "2028"), { start: "2027-02-02", end: "2027-02-10" });
  assert.equal(windowLabel(stageWindow(all, se, "2028")), "Paling lambat 1 Feb 2027");
  assert.equal(windowLabel(stageWindow(all, sop, "2028")), "2 – 10 Feb 2027");
  assert.equal(windowLabel(stageWindow(all, kua, "2028")), "11 Jun – 1 Jul 2027");
  assert.equal(windowLabel({ start: "2026-12-20", end: "2027-01-05" }), "20 Des 2026 – 5 Jan 2027");
  assert.equal(windowLabel(stageWindow(all, stages[3], "2026")), "Sesuai jadwal");
});

test("timeline steps: done, late, in progress, ready, or waiting", () => {
  const renja = stages[1];
  const tone = (docs: StageDocument[], today: string, opds = ["pupr", "dikbud"]) =>
    stepTone(opds.map((o) => slotFor(state({ stageDocuments: docs }), renja, "2028", o, today)));
  const se = doc({ id: "se", stageId: "se-renja", year: "2028", opdId: null, status: "Ditetapkan" });
  const renjaDoc = (opdId: string, status: StageDocument["status"]) =>
    doc({ id: "r-" + opdId, stageId: "renja-pd", year: "2028", opdId, status });
  assert.equal(tone([], "2027-03-01"), "locked");
  assert.equal(tone([se], "2027-03-01"), "open");
  assert.equal(tone([se, renjaDoc("pupr", "Ditetapkan")], "2027-03-01"), "progress");
  assert.equal(tone([se, renjaDoc("pupr", "Diajukan")], "2027-08-01"), "late");
  // Terkunci tidak ditandai terlambat: keterlambatannya milik langkah sebelumnya.
  assert.equal(tone([], "2027-08-01"), "locked");
  assert.equal(
    tone([se, renjaDoc("pupr", "Ditetapkan"), renjaDoc("dikbud", "Ditetapkan")], "2027-08-01"),
    "done",
  );
});

test("every Renja step takes its document as a PDF", () => {
  for (const step of renjaSteps) assert.equal(pdfOnly(step), true, step.id);
  assert.equal(pdfOnly({ id: "perbup-rkpd" }), false);
  const pdf = new File(["%PDF-1.4"], "se.pdf", { type: "application/pdf" });
  const docx = new File(["x"], "se.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  assert.equal(documentFileError(pdf, true), null);
  assert.match(documentFileError(docx, true) ?? "", /PDF/);
  assert.equal(documentFileError(docx, false), null);
  assert.match(
    documentFileError(new File(["x"], "arsip.zip", { type: "application/zip" }), false) ?? "",
    /tidak didukung/,
  );
  assert.match(documentFileError(null, true) ?? "", /PDF/);
  assert.match(
    documentFileError(new File([], "kosong.pdf", { type: "application/pdf" }), true) ?? "",
    /10 MB/,
  );
});

test("each PD's operator is its Tim Penyusun Renja; extra team accounts draft the Rancangan Awal only", () => {
  const team = profile("Tim Penyusun Renja", "pupr");
  const operator = profile("Operator OPD", "pupr");
  const kepala = profile("Kepala OPD", "pupr");
  const awal = stage({
    id: "rancangan-renja-pd",
    author: "TIM_RENJA",
    approver: "KEPALA_OPD",
    dueMonth: 3,
    dueDay: 1,
    prerequisites: ["sk-tim-renja-pd"],
  });
  const sk = stage({ id: "sk-tim-renja-pd", dueMonth: 2, dueDay: 15 });
  assert.equal(hasStageRole(team, "TIM_RENJA", "pupr"), true);
  assert.equal(hasStageRole(team, "TIM_RENJA", "dikbud"), false);
  assert.equal(hasStageRole(team, "OPD", "pupr"), false);
  // Operator PD adalah Tim Penyusun PD-nya sendiri; Kepala PD membentuk dan menetapkan, bukan menyusun.
  assert.equal(hasStageRole(operator, "TIM_RENJA", "pupr"), true);
  assert.equal(hasStageRole(operator, "TIM_RENJA", "dikbud"), false);
  assert.equal(hasStageRole(kepala, "TIM_RENJA", "pupr"), false);
  assert.equal(crossOpd(team), false);
  assert.equal(readsOnly(team), true);
  assert.equal(involvedIn(team, awal), true);
  assert.equal(involvedIn(team, sk), false);
  // Kepala PD menetapkan, tetapi bukan penyusun.
  assert.equal(involvedIn(kepala, awal), true);
  assert.equal(involvedIn(operator, awal), true);

  const draft = doc({ id: "awal", stageId: "rancangan-renja-pd", year: "2028" });
  const actions = (d: StageDocument, p: Profile) => documentActions(awal, d, p).map((a) => a.to);
  assert.deepEqual(actions(draft, team), ["Diajukan"]);
  assert.deepEqual(actions(draft, operator), ["Diajukan"]);
  assert.deepEqual(actions(draft, profile("Operator OPD", "dikbud")), []);
  assert.deepEqual(actions(draft, kepala), []);
  assert.deepEqual(actions(draft, profile("Tim Penyusun Renja", "dikbud")), []);
  const submitted = { ...draft, status: "Diajukan" as const };
  assert.deepEqual(actions(submitted, team), []);
  assert.deepEqual(actions(submitted, operator), []);
  assert.deepEqual(actions(submitted, kepala), ["Ditetapkan", "Revisi"]);

  // Kotak masuk: Rancangan Awal muncul setelah SK Tim PD-nya ditetapkan; tidak ada tagihan Laporan KSKK PD.
  const s = (decided: boolean) =>
    state({
      stages: [...stages, sk, awal],
      settings: { ...emptyState().settings, year: "2027" },
      stageDocuments: decided
        ? [doc({ id: "sk", stageId: "sk-tim-renja-pd", year: "2028", status: "Ditetapkan" })]
        : [],
    });
  const keys = (decided: boolean, p: Profile) => inbox(s(decided), p, "2027-02-20").map((i) => i.key);
  assert.deepEqual(keys(false, team), []);
  assert.deepEqual(keys(true, team), ["stage-rancangan-renja-pd-2028-pupr"]);
  assert.deepEqual(keys(true, profile("Tim Penyusun Renja", "dikbud")), []);
  assert.ok(keys(true, operator).includes("stage-rancangan-renja-pd-2028-pupr"));
  assert.ok(keys(true, operator).includes("report-2027-01"));
  assert.ok(!keys(true, kepala).includes("stage-rancangan-renja-pd-2028-pupr"));
  assert.equal(
    inbox(s(true), team, "2027-02-20")[0].href,
    "/perencanaan?section=dokumen-perencanaan&year=2028&stage=rancangan-renja-pd&opd=pupr",
  );
});

test("Renja uploads: Kepala PD the SK Tim, operator the Rancangan Awal, Kepala PD the Rancangan Akhir; Bappeda only verifies it and the Bupati sets it", () => {
  const sk = stage({ id: "sk-tim-renja-pd", author: "KEPALA_OPD", approver: "KEPALA_OPD" });
  const akhir = stage({ id: "rancangan-akhir-renja-pd", author: "KEPALA_OPD", verifier: "BAPPEDA", approver: "BUPATI", dueMonth: 5, dueDay: 15 });
  const renja = stage({ id: "renja-pd", author: "BAPPEDA", approver: "BUPATI", dueMonth: 7, dueDay: 30 });
  const kepala = profile("Kepala OPD", "pupr"), operator = profile("Operator OPD", "pupr");
  const bappeda = profile("Bappeda"), bupati = profile("Pimpinan Daerah");
  const at = (st: Stage, status: StageDocument["status"] = "Draf", sourceId: string | null = null) =>
    doc({ id: st.id, stageId: st.id, status, sourceId });
  const actions = (st: Stage, p: Profile, status?: StageDocument["status"], sourceId?: string) =>
    documentActions(st, at(st, status, sourceId), p).map((a) => a.label);
  // SK Tim: Kepala PD mengunggah lalu langsung menetapkan; operator tidak terlibat.
  assert.deepEqual(actions(sk, kepala), ["Ajukan", "Tetapkan"]);
  assert.deepEqual(actions(sk, operator), []);
  assert.equal(involvedIn(operator, sk), false);
  // Rancangan Akhir: Kepala PD mengajukan; Bappeda hanya memverifikasi, sekaligus mengajukan ke Bupati.
  assert.deepEqual(actions(akhir, kepala), ["Ajukan"]);
  assert.deepEqual(actions(akhir, kepala, "Diajukan"), []);
  assert.deepEqual(actions(akhir, bappeda, "Diajukan"), ["Verifikasi & ajukan ke Bupati", "Kembalikan untuk revisi"]);
  const forward = documentActions(akhir, at(akhir, "Diajukan"), bappeda)[0];
  assert.deepEqual([forward.to, forward.decree ?? false], ["Diverifikasi", false]);
  assert.match(forward.confirm ?? "", /diajukan kepada Bupati/);
  // Rancangan Akhir terverifikasi diputuskan Bupati melalui Penetapan Renja PD, bukan langsung.
  for (const p of [bappeda, bupati, kepala]) assert.deepEqual(actions(akhir, p, "Diverifikasi"), []);
  assert.equal(pendingRole(akhir, at(akhir, "Diverifikasi")), "BUPATI");
  // Penetapan Renja PD: Bupati membuka berkas dan menetapkan dengan nomor Keputusan Bupati, tanpa mengunggah.
  const submitted = at(renja, "Diajukan", "rancangan-akhir-renja-pd");
  assert.deepEqual(actions(renja, bupati, "Diajukan"), ["Tetapkan", "Kembalikan untuk revisi"]);
  assert.equal(documentActions(renja, submitted, bupati)[0].decree, true);
  assert.equal(canAttachDocument(renja, submitted, bupati), false);
  assert.equal(canAttachDocument(akhir, at(akhir, "Diajukan"), bupati), false);
  assert.deepEqual(actions(renja, kepala, "Diajukan"), []);
  assert.deepEqual(actions(renja, bappeda, "Diajukan"), []);
  // Dikembalikan Bupati: menunggu perbaikan Rancangan Akhir oleh Kepala PD; Bappeda tidak mengajukan sendiri.
  assert.deepEqual(actions(renja, bappeda, "Revisi", "rancangan-akhir-renja-pd"), []);
  assert.equal(pendingRole(renja, at(renja, "Revisi", "rancangan-akhir-renja-pd")), "KEPALA_OPD");
  // Bupati tetap mengunggah dokumen yang disusunnya sendiri (SE).
  assert.equal(canAttachDocument(stages[0], doc({ id: "se", stageId: "se-renja", opdId: null }), bupati), true);
  // Kotak masuk: Bappeda diminta memverifikasi, Bupati menetapkan Penetapan Renja PD saja.
  const s = state({
    stages: [...stages.filter((st) => st.id !== "renja-pd"), akhir, renja],
    stageDocuments: [
      { ...at(akhir, "Diajukan"), id: "akhir" },
      { ...at(akhir, "Diverifikasi"), id: "akhir-dikbud", opdId: "dikbud" },
      { ...submitted, id: "renja", opdId: "dikbud" },
    ],
  });
  const items = (p: Profile) =>
    inbox(s, p, "2027-05-01").filter((i) => i.kind === "dokumen").map((i) => [i.key, i.action]);
  assert.deepEqual(items(bappeda), [["doc-akhir", "Verifikasi & ajukan ke Bupati"]]);
  assert.deepEqual(items(bupati), [["doc-renja", "Tetapkan"]]);
  // Rancangan Akhir selesai tepat waktu bila diverifikasi Bappeda sebelum tenggat, walau Bupati
  // menetapkannya kemudian.
  const verified = {
    ...at(akhir, "Ditetapkan"),
    year: "2028",
    verifiedAt: "2027-05-10T02:00:00Z",
    approvedAt: "2027-07-20T02:00:00Z",
  };
  assert.equal(slotFor(state({ stageDocuments: [verified] }), akhir, "2028", "pupr", "2027-08-01").late, false);
  const lateVerified = { ...verified, verifiedAt: "2027-05-20T02:00:00Z" };
  assert.equal(slotFor(state({ stageDocuments: [lateVerified] }), akhir, "2028", "pupr", "2027-08-01").late, true);
  // Judul dan label unggahan memakai kolom Output/Hasil pedoman.
  assert.deepEqual(
    [sk, akhir, renja].map((st) => documentName(st)),
    ["SK Tim Penyusun Renja PD", "Rancangan Akhir Renja PD", "Keputusan Bupati tentang Renja PD"],
  );
  assert.equal(documentName(stages[2]), "lk-opd");
});

const periodStages = [
  stage({ id: "rpjmd-tim", scope: "daerah", author: "BAPPEDA", approver: "BUPATI", yearOffset: 0, cycle: "periode", dueAnchor: "pelantikan", dueOffset: 7, dueUnit: "hari" }),
  stage({ id: "rpjmd-perda", scope: "daerah", author: "BAPPEDA", approver: "BUPATI", yearOffset: 0, cycle: "periode", dueAnchor: "pelantikan", dueOffset: 6, dueUnit: "bulan", prerequisites: ["rpjmd-tim"] }),
  stage({ id: "renstra-perbup", author: "BAPPEDA", approver: "BUPATI", yearOffset: 0, cycle: "periode", dueAnchor: "rpjmd-perda", dueOffset: 1, dueUnit: "bulan", prerequisites: ["rpjmd-perda"] }),
];
const inaugurated = (inaugurationDate: string | null, patch: Partial<AppState> = {}) => {
  const base = state({ stages: [...stages, ...periodStages], ...patch });
  return { ...base, settings: { ...base.settings, inaugurationDate } };
};

test("relative deadlines count from the inauguration or from the anchor document", () => {
  assert.equal(addToDate("2025-02-20", 45, "hari"), "2025-04-06");
  assert.equal(addToDate("2025-08-31", 6, "bulan"), "2026-02-28");
  const [, perda, renstra] = periodStages;
  const data = inaugurated("2025-08-31");
  assert.equal(deadlineFor(data, perda, "2025", null), "2026-02-28");
  // Siklus lain dan tanggal pelantikan kosong tidak memiliki tenggat.
  assert.equal(deadlineFor(data, perda, "2030", null), null);
  assert.equal(deadlineFor(inaugurated(null), perda, "2025", null), null);
  // Renstra PD mengikuti tanggal penetapan Perda RPJMD (WITA), bukan tanggal pelantikan.
  assert.equal(deadlineFor(data, renstra, "2025", "pupr"), null);
  const decided = doc({ id: "perda", stageId: "rpjmd-perda", year: "2025", opdId: null, status: "Ditetapkan", approvedAt: "2026-01-30T17:00:00Z" });
  assert.equal(deadlineFor({ ...data, stageDocuments: [decided] }, renstra, "2025", "pupr"), "2026-02-28");
  assert.equal(stageTiming(perda), "Paling lambat 6 bulan setelah KDH dilantik");
  assert.equal(stageTiming(renstra, undefined, data.stages), "Paling lambat 1 bulan setelah rpjmd-perda ditetapkan");
  assert.equal(cycleLabel(perda, "2025"), "Periode KDH 2025");
  assert.equal(cycleLabel(stages[0], "2027"), "TA 2027");
});

test("five-year documents are only due in the year of their deadline", () => {
  const ids = (data: AppState, work: string) =>
    workSlots(data, work, ["pupr"], "2025-09-01").map((s) => `${s.stage.id}:${s.year}`);
  const data = inaugurated("2025-08-31");
  assert.ok(ids(data, "2025").includes("rpjmd-tim:2025"));
  // Enam bulan setelah pelantikan jatuh pada tahun berikutnya, tetapi siklusnya tetap 2025.
  assert.ok(!ids(data, "2025").includes("rpjmd-perda:2025"));
  assert.ok(ids(data, "2026").includes("rpjmd-perda:2025"));
  for (const year of ["2027", "2028"])
    assert.ok(!ids(data, year).some((id) => /^(rpjmd|renstra)/.test(id)));
  assert.ok(!ids(inaugurated(null), "2025").some((id) => /^(rpjmd|renstra)/.test(id)));
  assert.ok(slotsFor(data, "2025", ["pupr"]).some((s) => s.stage.id === "rpjmd-tim"));
  assert.ok(!slotsFor(data, "2026", ["pupr"]).some((s) => s.stage.cycle === "periode"));
  const due = inbox(inaugurated("2026-02-20"), profile("Bappeda"), "2026-02-22").find((i) => i.key.includes("rpjmd-tim"));
  assert.deepEqual([due?.deadline, due?.subtitle], ["2026-02-27", "Kabupaten · Periode KDH 2026 · tahapan terbuka"]);
  assert.equal(due?.href, "/perencanaan?section=rpjmd-renstra&year=2026&stage=rpjmd-tim");
});

test("every flow has its own page and stays out of the yearly budgeting timeline", () => {
  for (const page of flowPages)
    for (const step of page.flows.flatMap((f) => f.steps)) {
      assert.equal(stageHref(step.id), `/perencanaan?section=${page.id}`);
      assert.equal(documentName({ id: step.id, name: "x" }), step.document);
      assert.equal(pdfOnly({ id: step.id }), false);
    }
  for (const step of villageSteps)
    assert.equal(stageHref(step.id, { year: "2027", opdId: null }), "/perencanaan?section=desa&year=2027");
  const budget = ["perbup-ssh", "perbup-ssh-perubahan", "apbdp-perda"].map((id) => stage({ id, phase: "penganggaran" }));
  assert.deepEqual(
    mainBudgetStages([...budget, stage({ id: "apbdes-perdes", phase: "penganggaran", scope: "desa" })]).map((s) => s.id),
    ["perbup-ssh"],
  );
});

const desa = [
  stage({ id: "musdes", scope: "desa", dueMonth: 10, dueDay: 15 }),
  stage({ id: "rkpdes", scope: "desa", dueMonth: 10, dueDay: 30, prerequisites: ["musdes"] }),
];
const villages: Village[] = [
  { id: "a", name: "A", district: "Timur", opdId: "pupr" },
  { id: "b", name: "B", district: "Timur", opdId: "pupr" },
  { id: "c", name: "C", district: "Barat", opdId: "dikbud" },
];
const progress = (p: Partial<VillageProgress> & Pick<VillageProgress, "villageId" | "stageId">): VillageProgress => ({
  id: `${p.villageId}-${p.stageId}`,
  year: "2027",
  completedOn: "2026-10-10",
  documentNumber: "",
  note: "",
  status: "Dilaporkan",
  reviewNote: "",
  history: [],
  evidence: [],
  ...p,
});

test("village steps: sequence, lateness by completion date, and totals", () => {
  const data = state({
    stages: desa,
    villages,
    villageProgress: [
      progress({ villageId: "a", stageId: "musdes", status: "Terverifikasi", completedOn: "2026-10-20" }),
      progress({ villageId: "b", stageId: "musdes", status: "Dikembalikan" }),
    ],
  });
  const slot = (stageIndex: number, village: number, today = "2026-10-25") =>
    villageSlot(data, desa[stageIndex], villages[village], "2027", today);
  assert.deepEqual([slot(0, 0).status, slot(0, 0).late], ["Terverifikasi", true]);
  assert.deepEqual([slot(0, 1).status, slot(0, 1).late], ["Dikembalikan", true]);
  assert.deepEqual([slot(0, 2).status, slot(0, 2, "2026-10-15").late], ["Belum dilaporkan", false]);
  assert.deepEqual([slot(1, 0).status, slot(1, 2).status], ["Belum dilaporkan", "Terkunci"]);
  const tally = villageTally(data, desa[0], "2027", villages, "2026-10-25");
  assert.deepEqual(
    [tally.total, tally.reported, tally.verified, tally.returned, tally.missing, tally.late],
    [3, 1, 1, 1, 2, 2],
  );
  // Tahapan desa tidak pernah muncul sebagai dokumen.
  assert.deepEqual(workSlots(data, "2026", ["pupr"]), []);
  assert.deepEqual(slotsFor(data, "2027", ["pupr"]), []);
});

test("the inbox sums village work per step for the assigned PD only", () => {
  const data = state({
    stages: desa,
    villages,
    villageProgress: [
      progress({ villageId: "a", stageId: "musdes" }),
      progress({ villageId: "b", stageId: "musdes", status: "Dikembalikan" }),
    ],
  });
  const village = (p: Profile, today = "2026-10-05") =>
    inbox(data, p, today).filter((i) => i.key.startsWith("desa-")).map((i) => `${i.title}: ${i.subtitle}`);
  assert.deepEqual(village(profile("Operator OPD", "pupr")), [
    "musdes: 1 laporan desa dikembalikan · TA 2027",
    "rkpdes: 2 desa belum dilaporkan · TA 2027",
  ]);
  assert.ok(village(profile("Kepala OPD", "pupr")).includes("musdes: 1 laporan desa menunggu verifikasi · TA 2027"));
  assert.ok(!village(profile("Operator OPD", "pupr"), "2026-08-01").some((i) => i.includes("belum dilaporkan")));
  for (const p of [profile("Tim Penyusun Renja", "pupr"), profile("Tim Pengendali KSKK"), profile("Admin KSKK"), profile("Bappeda")])
    assert.deepEqual(village(p), []);
});

test("pasted village lists accept commas or Excel tabs and skip duplicates", () => {
  const result = parseVillages(
    "Desa Satu, Kecamatan Timur\r\nDua\tKec. Timur\n\n  Tiga ; Barat \nsatu, timur\nTanpa kecamatan\nA, Timur\nE, F, G",
    villages,
  );
  assert.deepEqual(result.rows, [
    { name: "Satu", district: "Timur" },
    { name: "Dua", district: "Timur" },
    { name: "Tiga", district: "Barat" },
  ]);
  assert.equal(result.duplicates, 2);
  assert.deepEqual(result.invalid, ["Tanpa kecamatan", "E, F, G"]);
});
