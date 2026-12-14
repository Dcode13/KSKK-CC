import { test } from "node:test";
import assert from "node:assert/strict";
import seed from "../src/components/sites/kskk/seed.json";
import { findingDeadline, findingRules } from "../src/lib/kskk/findings";

test("finding deadlines follow the rule of each type", () => {
  for (const { type, date, deadline, rule } of seed.lhp) {
    assert.equal(findingDeadline(type, date), deadline, type);
    assert.equal(findingRules[type].days, rule, type);
  }
  // Diterima Jumat: sepuluh hari kerja berakhir pada Jumat dua pekan berikutnya.
  assert.equal(findingDeadline("Rencana Aksi", "2027-01-08"), "2027-01-22");
});
