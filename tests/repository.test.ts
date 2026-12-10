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
