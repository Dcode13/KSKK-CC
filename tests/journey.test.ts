import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import seed from "../src/components/sites/kskk/seed.json";
import { journeys, journeyMetrics, guidePath, phaseTone, phaseWindow } from "../src/lib/kskk/journey";
import { dimensions } from "../src/lib/kskk/monev-catalog";
import type { Slot } from "../src/lib/kskk/workflow";
import { emptyState, type AppState, type Profile } from "../src/lib/supabase/types";
import { createDatabase } from "./support/database";

const profile = (role: Profile["role"], opdId: string | null = null): Profile => ({
  id: role, name: role, role, opdId, active: true,
});
const activity = (id: string, opdId: string, year = "2026", status = "On Track") => ({
  ...seed.activities[0], id, opdId, year, status, evidence: [],
});
const warning = (activityId: string, patch = {}) => ({
  ...seed.warnings[0], id: `warning-${activityId}`, activityId, resolved: false, ...patch,
});

test("workflow monitoring counts only the active year and the user's PD, without treating missing data as success", () => {
  const state: AppState = {
    ...emptyState(),
    activities: [activity("own", "pupr"), activity("other", "pendidikan"), activity("old", "pupr", "2025"), activity("safe", "pupr")],
    warnings: [warning("own"), warning("other"), warning("old"), warning("missing"), warning("safe", { resolved: true })],
  };
  const own = journeyMetrics(state, profile("Operator OPD", "pupr"));
  assert.equal(own.activities, 2);
  assert.equal(own.warnings, 1);
  assert.equal(own.critical, 1);
  assert.equal(own.onTrack, 1); // A stale On Track status cannot override an open warning.
  assert.equal(journeyMetrics(state, profile("Pimpinan Daerah")).warnings, 2);
  assert.equal(journeyMetrics(state, null).activities, 0);
  assert.equal(journeyMetrics(state, { ...profile("Admin KSKK"), active: false }).activities, 0);
  assert.equal(journeyMetrics(emptyState(), profile("Admin KSKK")).onTrack, 0);
});

test("evaluation distinguishes submitted reports and proposed decisions from completed work", () => {
  const state = emptyState();
  const report = { id: "r", opdId: "pupr", period: "2026-11", status: "Dikirim" as const,
    note: "", category: null, recommendation: "", history: [], evidence: [] };
  const decision = { id: "d", opdId: "pupr", period: "2026-11", kind: "Penghargaan" as const,
    recipient: "", basis: "", status: "Diusulkan" as const, decreeNumber: "", decisionNote: "", history: [], evidence: [] };
  state.reports = [report, { ...report, id: "evaluated", status: "Dievaluasi" }, { ...report, id: "old", period: "2025-11" },
    { ...report, id: "other", opdId: "pendidikan", status: "Dievaluasi" }];
  state.decisions = [decision, { ...decision, id: "decided", status: "Ditetapkan" }, { ...decision, id: "old", period: "2025-11" }];
  const actual = journeyMetrics(state, profile("Kepala OPD", "pupr"));
  assert.equal(actual.reports, 2);
  assert.equal(actual.submitted, 1);
  assert.equal(actual.evaluated, 1);
  assert.equal(actual.proposed, 1);
  assert.equal(actual.decided, 1);
});

test("the timeline shows document deadlines per phase and never marks a phase done on partial or missing records", () => {
  const phase = (id: string) => journeys.find((p) => p.id === id)!;
  const slot = (status: Slot["status"], deadline: string | null = null, late = false) => ({ status, deadline, late }) as Slot;
  const none = journeyMetrics(emptyState(), profile("Admin KSKK"));
  const slots = [slot("Ditetapkan", "2026-07-30"), slot("Ditetapkan"), slot("Ditetapkan", "2026-02-01")];
  assert.equal(phaseWindow(phase("perencanaan"), slots, "2026"), "1 Feb – 30 Jul 2026");
  assert.equal(phaseWindow(phase("perencanaan"), [slot("Terbuka", "2026-02-01")], "2026"), "Paling lambat 1 Feb 2026");
  assert.equal(phaseWindow(phase("penganggaran"), [], "2026"), "Sesuai jadwal");
  assert.equal(phaseWindow(phase("pelaksanaan"), slots, "2026"), "Sepanjang tahun 2026");
  assert.equal(phaseTone(phase("perencanaan"), slots, none), "done");
  assert.equal(phaseTone(phase("pelaksanaan"), slots, none), "progress"); // Realisasi tidak punya dokumen tahapan.
  assert.equal(phaseTone(phase("perencanaan"), [...slots, slot("Terbuka", "2026-05-15", true)], none), "late");
  assert.equal(phaseTone(phase("pelaporan"), [], none), "locked");
  assert.equal(phaseTone(phase("monev"), [], none), "locked");
  assert.equal(phaseTone(phase("monev"), [], { ...none, activities: 2 }), "progress");
  assert.equal(phaseTone(phase("monev"), [], { ...none, activities: 2, critical: 1 }), "late");
  assert.equal(phaseTone(phase("evaluasi"), [], none), "locked");
  assert.equal(phaseTone(phase("evaluasi"), [], { ...none, reports: 1, evaluated: 1 }), "progress");
});

test("workflow actions point to real migrated stages and existing instrument pages, with the supplied guide available", async () => {
  const db = await createDatabase();
  try {
    const { rows } = await db.query<{ id: string }>("select id from public.stages");
    const stages = new Set(rows.map((row) => row.id));
    const pages = new Set(dimensions.flatMap((d) => d.groups.map((g) => `/monev/${d.slug}/${g.slug}`)));
    const phases = new Set(journeys.map((p) => p.id));
    for (const phase of journeys) {
      for (const step of phase.steps) {
        for (const id of step.stages ?? []) assert.ok(stages.has(id), `Unknown stage ${id}`);
        assert.ok(step.page >= 1 && step.page <= 134);
      }
      for (const link of phase.related) if (link.href.startsWith("/monev/")) assert.ok(pages.has(link.href), link.href);
      for (const branch of phase.branches) assert.ok(phases.has(branch.to));
    }
    const pdf = await readFile(`public${guidePath}`);
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  } finally { await db.close(); }
});
