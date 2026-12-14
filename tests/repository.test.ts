import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stateChanges,
  organizationScores,
} from "../src/lib/supabase/repository";
import { emptyState } from "../src/lib/supabase/types";
import seed from "../src/components/sites/kskk/seed.json";

test("state diffs preserve versions and strip read-only fields", () => {
  const before = {
    ...emptyState(),
    activities: [{ ...seed.activities[0], evidence: [], version: 7 }],
  };
  const after = structuredClone(before);
  after.activities[0].physical = 80;
  const changes = stateChanges(before, after);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].version, 7);
  assert.equal(changes[0].record?.physical, 80);
  assert.equal(changes[0].record?.version, undefined);
  assert.equal(changes[0].record?.evidence, undefined);
  assert.deepEqual(stateChanges(before, structuredClone(before)), []);
});
test("the administrator's edit of an instrument step keeps its evidence text", () => {
  const step = {
    id: "D04.01.01", dimension: "04", groupId: "D04.01", sort: 1, no: "1", name: "SPP", variable: "",
    evidence: "Dokumen SPP", deadline: "", target: "", scope: "opd", author: "OPD", approver: "KEPALA_OPD",
    frequency: "tahunan", objectLabel: "", yearOffset: 0, dueMonth: null, dueDay: null, active: true, version: 2,
  } as const;
  const before = { ...emptyState(), instrumentSteps: [step] };
  const after = { ...before, instrumentSteps: [{ ...step, evidence: "Dokumen SPP dan foto papan" }] };
  const [change] = stateChanges(before, after);
  assert.deepEqual([change.table, change.operation, change.version], ["instrument_steps", "update", 2]);
  assert.equal(change.record?.evidence, "Dokumen SPP dan foto papan");
});
test("empty organizations yield finite scores", () => {
  const [org] = organizationScores(
    [
      {
        id: "empty",
        name: "Empty",
        short: "Empty",
        head: "",
        budget: 0,
        scores: [],
      },
    ],
    [],
  );
  assert.deepEqual(org.scores, [0, 0, 0, 0]);
});
