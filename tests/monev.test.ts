import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { createDatabase } from "./support/database";
import source from "../docs/prd/monev-kskk/katalog-indikator.json";
import sectionData from "../src/components/sites/kskk/section-data.json";
import { dimensionHome, itemPages, menuFor, placeOf, reviewerCanOpen, reviewerDimension, tabsOf, visiblePages, type MenuSource } from "../src/components/sites/kskk/menu";
import { instrumentDeadline, stageRecord } from "../src/lib/kskk/monev";
import {
  dimensions,
  findGroup,
  handledAt,
  monevHref,
  partOfStage,
  recordedIn,
  type MonevStep,
} from "../src/lib/kskk/monev-catalog";
import { reviewers } from "../src/lib/kskk/reviewers";
import { reviewerUploads } from "../src/lib/kskk/reviewer-uploads";
import { pendingApprovals, submissionGroups } from "../src/lib/kskk/submissions";
import seed from "../src/components/sites/kskk/seed.json";
import { canScore, canReview } from "../src/lib/kskk/workflow";
import { roles } from "../src/lib/supabase/types";
import stepsByGroup from "../src/lib/kskk/monev-steps.json";
import { cycleFor, inbox, instrumentSummary, periodsOf, stageDeadline } from "../src/lib/kskk/workflow";
import {
  emptyState,
  type AppState,
  type InstrumentRecord,
  type InstrumentStep,
  type Profile,
  type Role,
  type Stage,
  type StageDocument,
} from "../src/lib/supabase/types";

const groups = dimensions.flatMap((dimension) =>
  dimension.groups.map((group) => ({ dimension, group, href: monevHref(dimension, group) })),
);
const catalog: Record<string, MonevStep[]> = stepsByGroup;
const steps = Object.values(catalog).flat();
const step = (id: string) => steps.find((s) => s.id === id)!;
let menuSource: MenuSource;
before(async () => {
  const db = await createDatabase();
  menuSource = {
    stages: (await db.query<Stage>("select * from public.stages")).rows,
    instrumentSteps: (await db.query<InstrumentStep>("select * from public.instrument_steps order by id")).rows,
  };
  await db.close();
});
/** Halaman yang dapat dibuka dari menu role ini, termasuk lewat tab. */
const links = (role: Role) =>
  menuFor(role, menuSource).flatMap((section) => section.items.flatMap(itemPages).map((page) => page.href));

test("the instrument has 9 dimensions, 36 groups, and 173 steps that match the Excel sheets", () => {
  assert.equal(dimensions.length, 9);
  assert.equal(groups.length, 36);
  assert.deepEqual(Object.keys(catalog), groups.map(({ group }) => group.id));
  assert.equal(new Set(groups.map(({ href }) => href)).size, 36);
  assert.equal(steps.length, 173);
  assert.equal(new Set(steps.map((s) => s.id)).size, 173);
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
  assert.deepEqual(
    groups.flatMap(({ dimension, group }) =>
      catalog[group.id].map((s) =>
        [Number(dimension.no), s.row, s.no, s.name, s.variable, s.evidence, s.deadline, s.target]
          .map(String)
          .map(tidy),
      ),
    ),
    source.indicators.map((i) =>
      [
        i.dimension_no,
        i.source_row,
        i.source_number_raw,
        i.step_raw,
        i.variable_raw,
        i.evidence_raw,
        i.deadline_raw,
        i.accuracy_target_raw,
      ]
        .map(String)
        .map(tidy),
    ),
  );
});

test("original numbers stay as they are in the sheets and IDs carry the relations", () => {
  assert.deepEqual([step("D02.04.04").no, step("D02.04.05").no], ["19", "19"]);
  assert.equal(step("D07.03.01").no, "");
  assert.deepEqual([step("D08.01.01").no, step("D08.02.01").no], ["1", "1"]);
  // Baris 27 Penganggaran belum memiliki tenggat dan target.
  assert.deepEqual(
    steps.filter((s) => !s.deadline || !s.target).map((s) => [s.id, s.row]),
    [["D02.04.04", 27]],
  );
  const linked = [recordedIn, partOfStage, handledAt].flatMap(Object.keys);
  assert.equal(new Set(linked).size, linked.length);
  assert.deepEqual(linked.filter((id) => !step(id)), []);
  for (const { group } of groups)
    for (const part of group.parts ?? []) assert.equal(step(part.from).id, part.from);
});

test("instrument deadlines become dates only when day, month, and year are certain", () => {
  // Tahun kerja 2027: KUA-PPAS TA 2028 disusun 25 Juni dan diserahkan 1 Juli.
  assert.deepEqual(instrumentDeadline(step("D02.03.01").deadline, "2027"), {
    date: "2027-06-25",
    year: "2028",
  });
  assert.deepEqual(instrumentDeadline(step("D02.03.02").deadline, "2027"), {
    date: "2027-07-01",
    year: "2028",
  });
  assert.deepEqual(instrumentDeadline("Paling lambat 15 Juli tahun berjalan", "2027"), {
    date: "2027-07-15",
    year: "2027",
  });
  assert.deepEqual(instrumentDeadline("Paling lambat 10 Januari setelah TA berakhir", "2027"), {
    date: "2027-01-10",
    year: "2026",
  });
  for (const text of [
    "",
    "Paling lambat 15 September",
    "Sebelum 1 Juli N-1",
    "Paling lambat 45 hari setelah KDH dilantik",
    "Paling lambat 31 Januari; 30 hari kerja sejak perubahan struktur atau pejabat",
    "Berkelanjutan",
  ])
    assert.equal(instrumentDeadline(text, "2027"), null, text);
});

describe("instrument steps and the guideline stages", () => {
  let db: PGlite;
  let stages: Stage[];
  before(async () => {
    db = await createDatabase();
    stages = (await db.query<Stage>("select * from public.stages")).rows;
  });
  after(() => db.close());

  test("every linked stage exists and no stage is left out of the submenus", () => {
    const supporting = groups.flatMap(({ group }) => group.supporting ?? []);
    const used = new Set([...Object.values(recordedIn).flat(), ...supporting]);
    const known = stages.map((s) => s.id);
    assert.deepEqual([...used, ...Object.values(partOfStage)].filter((id) => !known.includes(id)), []);
    // ROK dikerjakan di halamannya sendiri dan tidak termasuk instrumen.
    assert.deepEqual(known.filter((id) => !used.has(id)), ["rok"]);
  });

  test("a dated instrument deadline equals the deadline of the stage that records it", () => {
    for (const [id, stageIds] of Object.entries(recordedIn)) {
      const due = instrumentDeadline(step(id).deadline, "2027");
      if (!due) continue;
      const [stage] = stageIds.map((stageId) => stages.find((s) => s.id === stageId)!);
      const year = cycleFor(stage, "2027");
      assert.deepEqual({ date: stageDeadline(stage, year), year }, due, `${id} ${stage.id}`);
    }
  });
});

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
  dueMonth: 2,
  dueDay: 10,
  dueNote: "",
  prerequisites: [],
  workspace: null,
  ...s,
});
const document = (d: Pick<StageDocument, "id" | "stageId" | "opdId" | "status">): StageDocument => ({
  year: "2028",
  title: d.id,
  note: "",
  reviewNote: "",
  decreeNumber: "",
  history: [],
  evidence: [],
  ...d,
});
const profile = (role: Role, opdId: string | null = null): Profile => ({
  id: role,
  name: role,
  role,
  opdId,
  active: true,
});
const unit = (id: string) => ({ id, name: id, short: id, head: "", budget: 0, scores: [] });
const state = (patch: Partial<AppState>): AppState => {
  const empty = emptyState();
  return {
    ...empty,
    settings: { ...empty.settings, year: "2027" },
    opd: [unit("pupr"), unit("dikbud")],
    ...patch,
  };
};

test("a step is finished only when every organization's document is decided", () => {
  const stages = [stage({ id: "usulan-ssh" })];
  const decided = document({ id: "a", stageId: "usulan-ssh", opdId: "pupr", status: "Ditetapkan" });
  const draft = document({ id: "b", stageId: "usulan-ssh", opdId: "dikbud", status: "Draf" });
  const data = state({ stages, stageDocuments: [decided, draft] });
  const operator = profile("Operator OPD", "dikbud");
  const all = stageRecord(data, operator, "usulan-ssh", "", "2027-02-11")!;
  assert.deepEqual(
    [all.year, all.slots.length, all.done, all.waiting, all.late, all.deadline],
    ["2028", 2, false, true, true, "2027-02-10"],
  );
  const own = stageRecord(data, operator, "usulan-ssh", "pupr", "2027-02-11")!;
  assert.deepEqual([own.slots.length, own.done, own.waiting, own.late], [1, true, false, false]);
  assert.equal(stageRecord(data, operator, "belum-dimigrasi", "", "2027-02-11"), null);
});

test("five-year and village stages are read from their own cycle and reports", () => {
  const stages = [
    stage({ id: "rpjmd-tim", scope: "daerah", cycle: "periode", yearOffset: 0 }),
    stage({ id: "musdes", scope: "desa", dueMonth: 10, dueDay: 15 }),
  ];
  const villages = [
    { id: "v1", name: "Satu", district: "Uji", opdId: "pupr", version: 1 },
    { id: "v2", name: "Dua", district: "Uji", opdId: "dikbud", version: 1 },
  ];
  const report = {
    id: "p1",
    villageId: "v1",
    stageId: "musdes",
    year: "2028",
    completedOn: "2027-10-01",
    documentNumber: "1",
    note: "",
    status: "Terverifikasi" as const,
    reviewNote: "",
    history: [],
    evidence: [],
  };
  const data = state({ stages, villages, villageProgress: [report] });
  // Siklus RPJMD menunggu tanggal pelantikan KDH.
  assert.deepEqual(stageRecord(data, null, "rpjmd-tim", "")?.slots, []);
  assert.equal(stageRecord(data, null, "rpjmd-tim", "")?.done, false);
  const controller = profile("Pemeriksa D01");
  const all = stageRecord(data, controller, "musdes", "", "2027-10-16")!;
  assert.deepEqual([all.tally?.reported, all.tally?.total, all.done, all.late], [1, 2, false, true]);
  const own = stageRecord(data, controller, "musdes", "pupr", "2027-10-16")!;
  assert.deepEqual([own.done, own.late, own.waiting], [true, false, false]);
  const operator = profile("Operator OPD", "dikbud");
  assert.equal(stageRecord(data, operator, "musdes", "dikbud", "2027-10-16")?.waiting, true);
});

test("every step is recorded in exactly one place and the master repeats the instrument text", () => {
  const { instrumentSteps } = menuSource;
  const elsewhere = [recordedIn, partOfStage, handledAt].flatMap(Object.keys);
  assert.equal(instrumentSteps.length, 90);
  assert.deepEqual([...elsewhere, ...instrumentSteps.map((s) => s.id)].sort(), steps.map((s) => s.id).sort());
  for (const s of instrumentSteps) {
    const original = step(s.id);
    assert.deepEqual(
      [s.no, s.name, s.variable, s.evidence, s.deadline, s.target],
      [original.no, original.name, original.variable, original.evidence, original.deadline, original.target],
      s.id,
    );
    // Tenggat yang pasti pada teks instrumen sama dengan tenggat yang dihitung dari master.
    const due = instrumentDeadline(s.deadline, "2027");
    const year = cycleFor(s, "2027");
    if (due) assert.deepEqual({ date: stageDeadline(s, year), year }, due, s.id);
  }
});

test("the administrator keeps every page and each role sees only the groups it works on", () => {
  const admin = links("Admin KSKK");
  assert.equal(new Set(admin).size, admin.length);
  assert.deepEqual(admin.filter((href) => href.startsWith("/monev/")), groups.map(({ href }) => href));
  assert.deepEqual(Object.keys(sectionData).filter((href) => !admin.includes(href)), []);

  const instrument = (role: Role) =>
    links(role).filter((href) => href.startsWith("/monev/")).map((href) => href.slice("/monev/".length));
  const workspace = ["/dashboard", "/kotak-masuk", "/persetujuan", "/alur-kerja", "/kalender"];
  for (const role of roles) {
    const hrefs = links(role);
    assert.equal(new Set(hrefs).size, hrefs.length, role);
    // Tim Penyusun Renja hanya menyusun dokumen Renja, jadi tanpa draf persetujuan.
    const expected = workspace.filter((href) => role !== "Tim Penyusun Renja" || href !== "/persetujuan");
    if (!reviewerDimension(role)) assert.deepEqual(hrefs.slice(0, expected.length), expected, role);
    if (role !== "Admin KSKK") assert.ok(instrument(role).length < groups.length, role);
  }
  assert.deepEqual(instrument("Sekretaris Daerah"), ["perencanaan-data/rkpd", "pelaporan/evaluasi-kskk"]);
  assert.deepEqual(instrument("BPKAD/TAPD"), [
    "penganggaran/ssh-reguler",
    "penganggaran/ssh-perubahan",
    "penganggaran/kua-ppas-apbd",
    "penganggaran/apbd-perubahan",
    "pelaporan/lkpd",
  ]);
  assert.ok(instrument("Pemeriksa D08").includes("apip/spip"));
  for (const href of ["pelayanan-publik/transparansi", "manajemen-asn/sistem-merit", "pbj/kontrak"]) {
    assert.ok(instrument("Operator OPD").includes(href), href);
    for (const role of ["Inspektorat/APIP", "Bappeda", "Pimpinan Daerah", "Pemeriksa D01"] as const)
      assert.ok(!instrument(role).includes(href), `${role} ${href}`);
  }
  assert.ok(!instrument("Operator OPD").includes("perencanaan-data/rpjmd"));
  assert.ok(links("Operator OPD").includes("/monitoring"));
  for (const role of ["Operator OPD", "Bappeda", "Pimpinan Daerah"] as const)
    assert.ok(!links(role).includes("/pengaturan"), role);
  assert.ok(links("Admin KSKK").includes("/pengaturan?section=role-hak-akses"));
});

test("the sidebar lists main pages only and opens similar pages as tabs", () => {
  const menu = menuFor("Admin KSKK", menuSource);
  const sidebar = menu.flatMap((s) =>
    s.items.flatMap((i) => [...(i.href ? [i.href] : []), ...(i.blocks ?? []).flatMap((b) => b.links.map((l) => l.href))]),
  );
  assert.equal(sidebar.length, 61);
  assert.equal(links("Admin KSKK").length, 129);
  for (const role of ["Admin KSKK", "Kepala OPD", "Operator OPD"] as const) {
    const sections = menuFor(role, menuSource);
    assert.deepEqual(sections.slice(1, 3).map((s) => s.label), ["Tahapan Kegiatan", "Instrumen Monev"]);
    assert.deepEqual(sections[1].items.map((i) => i.href), ["/tahapan-perencanaan", "/tahapan-pelaksanaan"]);
  }
  // Halaman data dimensi menjadi satu tautan yang membuka halaman pertamanya.
  const planning = menu.find((s) => s.label === "Instrumen Monev")!.items[0].blocks!.at(-1)!;
  assert.deepEqual(planning.links.map((l) => [l.label, l.href]), [["Dokumen & Data", "/perencanaan?section=dokumen-perencanaan"]]);
  const tabs = tabsOf(menu, "/pengadaan?section=kontrak");
  assert.equal(tabs?.label, "Pengadaan Barang/Jasa");
  assert.deepEqual(tabs?.tabs.map((t) => t.label), ["RUP", "KAK & HPS", "Tender / Seleksi", "Kontrak", "Mobilisasi", "Pemantauan PBJ"]);
  assert.equal(tabsOf(menu, "/early-warning?section=deviasi-fisik")?.label, "Peringatan Dini");
  assert.equal(tabsOf(menu, "/monev/pbj/persiapan"), null);
  // Tab mengikuti menu role: halaman yang tidak ada di menunya tidak ditawarkan.
  const leader = tabsOf(menuFor("Pimpinan Daerah", menuSource), "/evaluasi?tab=peringkat");
  assert.deepEqual(leader?.tabs.map((t) => t.href), ["/evaluasi?tab=peringkat", "/evaluasi?tab=keputusan", "/evaluasi?tab=tren", "/evaluasi?tab=rekap"]);
  // Satu halaman saja tetap tautan biasa tanpa tab.
  const team = menuFor("Tim Penyusun Renja", menuSource);
  assert.equal(tabsOf(team, "/perencanaan?section=dokumen-perencanaan"), null);
  assert.ok(team[1].items[0].blocks!.at(-1)!.links.some((l) => l.label === "Dokumen Perencanaan"));
});

test("the sidebar follows the responsible role set by the administrator", () => {
  const spip = "/monev/apip/spip";
  const moved = {
    ...menuSource,
    instrumentSteps: menuSource.instrumentSteps.map((s) =>
      s.groupId === "D04.01" ? { ...s, author: "BAPPEDA" as const } : s.groupId === "D08.02" ? { ...s, active: false } : s,
    ),
  };
  const hrefs = (role: Role) =>
    menuFor(role, moved).flatMap((s) => s.items.flatMap(itemPages).map((page) => page.href));
  assert.ok(hrefs("Bappeda").includes("/monev/pelayanan-publik/transparansi"));
  assert.ok(!hrefs("Inspektorat/APIP").includes(spip));
  assert.ok(hrefs("Admin KSKK").includes(spip));
});

const entry = (patch: Partial<InstrumentRecord> & Pick<InstrumentRecord, "id" | "stepId">): InstrumentRecord => ({
  year: "2027",
  opdId: "pupr",
  period: "",
  object: "",
  completedOn: "2027-01-05",
  document: "Dokumen",
  note: "",
  status: "Dilaporkan",
  reviewNote: "",
  history: [],
  evidence: [],
  ...patch,
});
test("dasbor membatasi data tiap pemeriksa dan membedakan kiriman, draf, dan persetujuan", () => {
  const data = state({
    instrumentSteps: menuSource.instrumentSteps,
    instrumentRecords: [
      entry({ id: "spp", stepId: "D04.01.01" }),
      entry({ id: "lain", stepId: "D04.01.05", status: "Dikembalikan" }),
      entry({ id: "lama", stepId: "D04.01.01", year: "2026", opdId: "dikbud", status: "Terverifikasi" }),
    ],
    stages: [stage({ id: "renja-pd", approver: "BUPATI" }), stage({ id: "sk-tim-renja-pd" })],
    stageDocuments: [
      document({ id: "renja", stageId: "renja-pd", opdId: "dikbud", status: "Diajukan" }),
      document({ id: "sk", stageId: "sk-tim-renja-pd", opdId: "pupr", status: "Draf" }),
    ],
    reports: [
      { id: "r", opdId: "pupr", period: "2027-03", status: "Dikirim", note: "", category: null,
        recommendation: "", history: [], evidence: [] },
      { id: "draft", opdId: "dikbud", period: "2027-03", status: "Draf", note: "", category: null,
        recommendation: "", history: [], evidence: [] },
    ],
  });
  const byDimension: Record<string, string[]> = { D01: ["dikbud"], D04: ["pupr"], D09: ["pupr"] };
  const pending: Record<string, string[]> = { D04: ["spp"], D09: ["r"] };
  for (const reviewer of reviewers) {
    const { submitted, missing } = submissionGroups(data, "2027", reviewer);
    assert.deepEqual(submitted.map((u) => u.id), byDimension[reviewer.code] ?? [], reviewer.code);
    assert.equal(submitted.length + missing.length, 2);
    assert.deepEqual(pendingApprovals(data, profile(reviewer.role)).map((i) => i.id), pending[reviewer.code] ?? [], reviewer.code);
  }
  assert.deepEqual(submissionGroups(data, "2027").missing, []);
  assert.deepEqual(submissionGroups(data, "2026").submitted.map((u) => u.id), ["dikbud"]);
  assert.deepEqual(submissionGroups(data, "2028").submitted, []);
  assert.deepEqual(pendingApprovals(data, profile("Pimpinan Daerah")).map((i) => i.id), ["renja"]);
  assert.deepEqual(pendingApprovals(data, profile("Operator OPD", "pupr")), []);
});

test("each reviewer sees actual attachments grouped by their source PD, including shared and regional stages", () => {
  const file = (id: string) => ({
    id, name: id + ".pdf", path: id, date: "2027-02-03", size: 123, mime: "application/pdf",
    activityId: null, lhpId: null,
  });
  const data = state({
    ...menuSource,
    instrumentRecords: [
      ...menuSource.instrumentSteps.map(({ id }) => entry({ id, stepId: id, evidence: [file(id)] })),
      entry({ id: "empty", stepId: "D03.04.04", opdId: "dikbud" }),
    ],
    stageDocuments: ["perbup-rkpd", "rup", "inventarisasi-aset"].map((id) => ({
      ...document({ id, stageId: id, opdId: id === "perbup-rkpd" ? null : "pupr", status: "Ditetapkan" }),
      evidence: [file(id)],
    })),
    villages: [{ id: "v", opdId: "dikbud", name: "Contoh", district: "Kecamatan" }],
    villageProgress: [{
      id: "apb", villageId: "v", stageId: "apbdes-rancangan", year: "2027", completedOn: "2027-02-03",
      documentNumber: "1", note: "", status: "Dilaporkan", reviewNote: "", history: [], evidence: [file("desa")],
    }],
    lhp: [{ ...seed.lhp[0], opdId: "dikbud", evidence: [file("temuan")] }],
    reports: [{
      id: "r", opdId: "dikbud", period: "2027-02", status: "Dikirim", note: "", category: null,
      recommendation: "", history: [], evidence: [file("laporan")],
    }],
    decisions: [{
      id: "d", opdId: "dikbud", period: "2027-02", kind: "Penghargaan", recipient: "PD", basis: "",
      status: "Diusulkan", decreeNumber: "", decisionNote: "", history: [], evidence: [file("keputusan")],
    }],
  });
  const other: Record<string, string[]> = { D02: ["desa"], D08: ["temuan"], D09: ["laporan", "keputusan"] };
  for (const reviewer of reviewers) {
    const units = reviewerUploads(data, reviewer);
    const attachments = (id: string) => units.find((u) => u.id === id)?.documents.flatMap((doc) => doc.files.map((f) => f.id));
    const steps = data.instrumentSteps.filter((s) => s.dimension === reviewer.code.slice(1)).map((s) => s.id);
    if (["D03", "D08"].includes(reviewer.code)) steps.push("rup");
    if (reviewer.code === "D06") steps.push("inventarisasi-aset");
    assert.deepEqual(attachments("pupr"), steps, reviewer.code);
    assert.deepEqual(attachments("dikbud"), other[reviewer.code] ?? [], reviewer.code);
    assert.deepEqual(attachments(""), reviewer.code === "D01" ? ["perbup-rkpd"] : undefined, reviewer.code);
  }
});

test("instrument status counts every PD and period, and packages are not counted as missing periods", () => {
  const find = (id: string) => menuSource.instrumentSteps.find((s) => s.id === id)!;
  assert.deepEqual(
    (["tahunan", "semester", "caturwulan", "triwulan", "bulanan"] as const).map((f) => periodsOf(f).length),
    [1, 2, 3, 4, 12],
  );
  const data = state({
    instrumentSteps: menuSource.instrumentSteps,
    instrumentRecords: [
      entry({ id: "t1", stepId: "D04.01.05", period: "T1", status: "Terverifikasi" }),
      entry({ id: "t2", stepId: "D04.01.05", period: "T2" }),
      entry({ id: "p1", stepId: "D03.04.04", period: "03", object: "Jalan A", status: "Terverifikasi" }),
      entry({ id: "h", stepId: "D03.06.02", status: "Dikembalikan" }),
    ],
  });
  const kepala = profile("Kepala OPD", "pupr");
  const reviewer = profile("Pemeriksa D04");
  const quarterly = instrumentSummary(data, reviewer, find("D04.01.05"), "pupr", "2027-04-01");
  assert.deepEqual(
    [quarterly.slots.length, quarterly.reported, quarterly.verified, quarterly.done, quarterly.waiting],
    [4, 2, 1, false, true],
  );
  assert.equal(instrumentSummary(data, kepala, find("D04.01.05"), "", "2027-04-01").slots.length, 8);
  assert.equal(instrumentSummary(data, kepala, find("D03.04.04"), "pupr", "2027-04-01").done, true);
  // Catatan yang dikembalikan tetap dihitung terlambat setelah tenggat 1 Maret.
  const returned = instrumentSummary(data, kepala, find("D03.06.02"), "pupr", "2027-03-02");
  assert.deepEqual([returned.deadline, returned.late, returned.done], ["2027-03-01", true, false]);

  const items = (p: Profile, today = "2027-03-02") =>
    inbox(data, p, today).filter((i) => i.key.startsWith("instrumen-")).map((i) => [i.key, i.href]);
  assert.ok(items(reviewer).some(([key, href]) =>
    key === "instrumen-periksa-D04.01.05" && href === "/monev/pelayanan-publik/transparansi?step=D04.01.05"));
  assert.ok(items(kepala).some(([key]) => key === "instrumen-revisi-D03.06.02"));
  // Pengajuan SK penerima bertenggat 1 April: ditagih mulai 30 hari sebelumnya.
  assert.ok(items(kepala).some(([key]) => key === "instrumen-catat-2027-D03.06.03"));
  assert.ok(!items(kepala, "2027-02-01").some(([key]) => key === "instrumen-catat-2027-D03.06.03"));
  assert.deepEqual(items(profile("Pimpinan Daerah")), []);
  assert.deepEqual(items(profile("Admin KSKK")), []);
});

test("the Renja drafting team sees only the Renja submenu", () => {
  const role = "Tim Penyusun Renja";
  assert.deepEqual(links(role), [
    "/dashboard",
    "/kotak-masuk",
    "/alur-kerja",
    "/kalender",
    "/monev/perencanaan-data/renja-pd",
    "/perencanaan?section=dokumen-perencanaan",
  ]);
  assert.deepEqual(visiblePages(role, findGroup("D01.04")!.group.related), [
    "/perencanaan?section=dokumen-perencanaan",
    "/alur-kerja",
  ]);
});

test("every page is placed under the menu that covers it", () => {
  const place = (role: Role, href: string, module: string) => {
    const found = placeOf(menuFor(role, menuSource), href, module);
    return found && `${found.section.label} > ${found.item.label}`;
  };
  const spip = "/monev/apip/spip";
  assert.equal(place("Admin KSKK", spip, "monev"), "Instrumen Monev > APIP & Pencegahan");
  assert.equal(place("Admin KSKK", "/perencanaan?section=ssh", "perencanaan"), "Instrumen Monev > Penganggaran");
  // Halaman data yang dibuka operator dari "Akses terkait" tetap menandai dimensinya.
  assert.equal(place("Operator OPD", "/monitoring?section=target-pad", "monitoring"), "Instrumen Monev > Optimalisasi PAD");
  assert.equal(place("Operator OPD", "/laporan?section=kinerja", "laporan"), "Monitoring & Evaluasi > Laporan");
  assert.equal(place("Admin KSKK", "/opd?section=master-opd", "opd"), "Sistem > Data Induk");
  assert.equal(place("Operator OPD", "/opd?section=master-opd", "opd"), null);
  assert.equal(place("Tim Penyusun Renja", "/pengadaan", "pengadaan"), null);
});

test("each reviewer has the full menu and review rights only for their dimension", () => {
  assert.equal(reviewers.length, 9);
  assert.ok(!roles.some((role: string) => role === "Tim Pengendali KSKK"));
  for (const { role, code } of reviewers) {
    const actor = profile(role);
    const menu = links(role);
    assert.deepEqual(menu,
      ["/dashboard", "/persetujuan", ...groups.filter((g) => "D" + g.dimension.no === code).map((g) => g.href)]);
    const assigned = reviewerDimension(role)!;
    assert.equal(dimensionHome(assigned), menu[2]);
    assert.equal(reviewerCanOpen(assigned, "/dashboard"), true);
    for (const { href } of groups) assert.equal(reviewerCanOpen(assigned, href), menu.includes(href));
    for (const path of ["/pengaturan", "/monitoring", "/kalender", "/alur-kerja", "/opd"])
      assert.equal(reviewerCanOpen(assigned, path), false);
    assert.equal(reviewerCanOpen(assigned, "/evaluasi?tab=rekap"), true);
    assert.equal(reviewerCanOpen(assigned, "/evaluasi?tab=laporan"), code === "D09");
    assert.equal(reviewerCanOpen(assigned, "/apip"), code === "D08");
    assert.equal(reviewerCanOpen(assigned, "/perencanaan?section=desa"), ["D01","D02"].includes(code));
    for (const step of menuSource.instrumentSteps) {
      assert.equal(canReview(actor, step, "pupr"), step.id.startsWith(code));
    }
    for (const d of dimensions) assert.equal(canScore(actor, d.no), "D" + d.no === code);
  }
});
