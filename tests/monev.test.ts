import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { createDatabase } from "./support/database";
import source from "../docs/prd/monev-kskk/katalog-indikator.json";
import sectionData from "../src/components/sites/kskk/section-data.json";
import { menuFor, placeOf, visiblePages } from "../src/components/sites/kskk/menu";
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
import stepsByGroup from "../src/lib/kskk/monev-steps.json";
import { cycleFor, stageDeadline } from "../src/lib/kskk/workflow";
import {
  emptyState,
  type AppState,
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
const links = (role: Role) =>
  menuFor(role).flatMap((section) =>
    section.items.flatMap((item) => [
      ...(item.href ? [item.href] : []),
      ...(item.blocks ?? []).flatMap((block) => block.links.map((link) => link.href)),
    ]),
  );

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
  const controller = profile("Tim Pengendali KSKK");
  const all = stageRecord(data, controller, "musdes", "", "2027-10-16")!;
  assert.deepEqual([all.tally?.reported, all.tally?.total, all.done, all.late], [1, 2, false, true]);
  const own = stageRecord(data, controller, "musdes", "pupr", "2027-10-16")!;
  assert.deepEqual([own.done, own.late, own.waiting], [true, false, false]);
  const operator = profile("Operator OPD", "dikbud");
  assert.equal(stageRecord(data, operator, "musdes", "dikbud", "2027-10-16")?.waiting, true);
});

test("the sidebar lists every submenu once and keeps every page that existed before", () => {
  const instrument = groups.map(({ href }) => href);
  for (const role of ["Admin KSKK", "Operator OPD", "Pimpinan Daerah"] as const) {
    const hrefs = links(role);
    assert.equal(new Set(hrefs).size, hrefs.length, role);
    assert.deepEqual(hrefs.filter((href) => href.startsWith("/monev/")), instrument, role);
    assert.deepEqual(
      menuFor(role).map((section) => section.label),
      ["Ruang Kerja", "Instrumen Monev", "Monitoring", "Evaluasi", "Sistem"],
    );
  }
  const admin = links("Admin KSKK");
  assert.deepEqual(Object.keys(sectionData).filter((href) => !admin.includes(href)), []);
  const operator = links("Operator OPD");
  for (const href of [
    "/dashboard",
    "/kotak-masuk",
    "/alur-kerja",
    "/kalender",
    "/perencanaan",
    "/perencanaan?section=dokumen-perencanaan",
    "/perencanaan?section=rpjmd-renstra",
    "/perencanaan?section=apbd-perubahan",
    "/perencanaan?section=data-sektoral",
    "/perencanaan?section=desa",
    "/monitoring",
    "/early-warning",
    "/pengadaan",
    "/apip",
    "/opd",
    "/scorecard",
    "/laporan",
    "/pengaturan",
  ])
    assert.ok(operator.includes(href), href);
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
    const found = placeOf(role, href, module);
    return found && `${found.section.label} > ${found.item.label}`;
  };
  const spip = "/monev/apip/spip";
  assert.equal(place("Admin KSKK", spip, "monev"), "Instrumen Monev > APIP & Pencegahan");
  assert.equal(place("Admin KSKK", "/perencanaan?section=ssh", "perencanaan"), "Instrumen Monev > Penganggaran");
  // Halaman data yang dibuka operator dari "Akses terkait" tetap menandai dimensinya.
  assert.equal(place("Operator OPD", "/monitoring?section=target-pad", "monitoring"), "Instrumen Monev > Optimalisasi PAD");
  assert.equal(place("Operator OPD", "/laporan?section=kinerja", "laporan"), "Evaluasi > Laporan");
  assert.equal(place("Operator OPD", "/opd?section=master-opd", "opd"), "Sistem > Perangkat Daerah");
  assert.equal(place("Tim Penyusun Renja", "/pengadaan", "pengadaan"), null);
});
