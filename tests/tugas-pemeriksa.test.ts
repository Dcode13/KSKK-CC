import { test } from "node:test";
import assert from "node:assert/strict";
import { approvalRows } from "../src/lib/kskk/drafts";
import { actingAs, reviewDuties, scopeState } from "../src/lib/kskk/duties";
import { reviewers } from "../src/lib/kskk/reviewers";
import { groupUnits, monthlySubmissions, pendingApprovals, submissions, tally } from "../src/lib/kskk/submissions";
import { inbox, roleLabel } from "../src/lib/kskk/workflow";
import { emptyState, type AppState, type ApprovalDraft, type InstrumentRecord, type InstrumentStep, type Profile, type Stage, type StageDocument } from "../src/lib/supabase/types";

const kepala: Profile = { id: "kb", name: "Kepala Bapperida", role: "Kepala OPD", opdId: "bappeda", active: true, reviewDimensions: ["D01", "D09"] };
const profile = (role: Profile["role"], opdId: string | null = null): Profile => ({ id: role, name: role, role, opdId, active: true });
const step = (id: string): InstrumentStep => ({
  id, groupId: id.slice(0, 6), dimension: id.slice(1, 3), sort: 1, no: "1", name: id, variable: "", evidence: "", deadline: "", target: "",
  scope: "opd", author: "OPD", approver: id.slice(0, 3) as "D01", frequency: "tahunan", objectLabel: "", yearOffset: 0, dueMonth: null, dueDay: null, active: true,
});
const record = (id: string, stepId: string, opdId: string, status: InstrumentRecord["status"], at: string): InstrumentRecord => ({
  id, stepId, opdId, status, year: "2027", period: "", object: "", completedOn: "2027-01-02", document: id, note: "", reviewNote: "", evidence: [],
  history: [{ at, by: null, name: "", role: "", from: null, to: "Dilaporkan", note: "" }],
});
const draft = (patch: Partial<ApprovalDraft>): ApprovalDraft => ({
  id: "a", opdId: "pupr", createdBy: "op", title: "SK Tim", note: "", approvers: ["SEKDA", "BUPATI"], step: 0, status: "Diajukan",
  reviewNote: "", history: [], evidence: [], ...patch,
});
const state = (patch: Partial<AppState>): AppState => {
  const empty = emptyState();
  return { ...empty, settings: { ...empty.settings, year: "2027" },
    opd: ["bappeda", "pupr", "kominfo"].map((id) => ({ id, name: id, short: id, head: "", budget: 0, scores: [] })), ...patch };
};
const data = state({
  instrumentSteps: ["D01.01.01", "D01.02.01", "D04.01.01", "D09.01.01"].map(step),
  instrumentRecords: [
    record("rpjmd", "D01.01.01", "pupr", "Dilaporkan", "2027-01-31T17:00:00Z"),
    record("renstra", "D01.02.01", "pupr", "Terverifikasi", "2027-03-04T01:00:00Z"),
    record("milik", "D01.01.01", "bappeda", "Dikembalikan", "2026-12-04T01:00:00Z"),
    record("layanan", "D04.01.01", "bappeda", "Dilaporkan", "2027-02-04T01:00:00Z"),
  ],
});

test("satu akun kepala bekerja dalam tiga tugas dengan data yang terpisah", () => {
  assert.deepEqual(reviewDuties(kepala).map((r) => r.code), ["D01", "D09"]);
  assert.equal(actingAs(kepala, ""), kepala);
  assert.equal(actingAs(kepala, "D04"), kepala);
  const reviewer = actingAs(kepala, "D01");
  assert.deepEqual([reviewer.id, reviewer.role, reviewer.opdId, roleLabel(reviewer.role)], ["kb", "Pemeriksa D01", null, "Pemeriksa Perencanaan dan Data"]);
  const ids = (duty: "" | "D01" | "D09") => scopeState(data, kepala, actingAs(kepala, duty)).instrumentRecords.map((r) => r.id);
  assert.deepEqual([ids(""), ids("D01"), ids("D09")], [["milik", "layanan"], ["rpjmd", "renstra", "milik"], []]);
  assert.deepEqual(scopeState(data, kepala, kepala).opd.map((o) => o.id), ["bappeda"]);
  assert.equal(scopeState(data, kepala, reviewer).opd.length, 3);
  const plain = profile("Kepala OPD", "pupr");
  assert.equal(scopeState(data, plain, plain), data);
  // Kotak masuk pemeriksa hanya memuat catatan yang menunggu; perbaikan PD-nya ada di tugas Kepala PD.
  const items = (duty: "" | "D01") => { const actor = actingAs(kepala, duty); return inbox(scopeState(data, kepala, actor), actor, "2027-03-10").map((i) => i.key); };
  assert.ok(items("D01").includes("instrumen-periksa-D01.01.01"));
  assert.ok(items("").includes("instrumen-revisi-D01.01.01"));
  assert.ok(!items("").some((key) => key.includes("periksa")));
});

test("grafik dasbor memakai satu daftar kiriman, termasuk bulan menurut WITA", () => {
  const items = submissions(data, "2027", reviewers[0]);
  assert.deepEqual(tally(items), { selesai: 1, proses: 1, perbaikan: 1 });
  assert.deepEqual(items.map((i) => i.groups), [["D01.01"], ["D01.02"], ["D01.01"]]);
  assert.deepEqual(groupUnits(data, items).submitted.map((u) => u.id), ["bappeda", "pupr"]);
  const months = monthlySubmissions(items, "2027-12-01");
  assert.deepEqual([months.length, months[0].id, months[11].id], [12, "2026-04", "2027-03"]);
  // 31 Januari 17.00 UTC sudah 1 Februari di WITA.
  assert.deepEqual(months.filter((m) => m.count).map((m) => [m.id, m.count]), [["2026-12", 1], ["2027-02", 1], ["2027-03", 1]]);
  assert.equal(monthlySubmissions([], "2027-12-01")[11].id, "2027-12");
});

test("draf persetujuan muncul pada pejabat yang mendapat giliran dan kembali ke pengusul", () => {
  const stage = { id: "sop", name: "SOP", scope: "daerah", author: "SEKDA", verifier: null, approver: "SEKDA", prerequisites: [], yearOffset: 0 } as unknown as Stage;
  const document = { id: "d", stageId: "sop", year: "2027", opdId: null, title: "SOP Renja", status: "Ditetapkan", history: [], evidence: [] } as unknown as StageDocument;
  const source = state({ stages: [stage], stageDocuments: [document], approvalDrafts: [draft({}), draft({ id: "b", step: 1 }), draft({ id: "c", status: "Dikembalikan" })] });
  const mine = (p: Profile) => approvalRows(source, p).filter((r) => r.mine).map((r) => r.key);
  assert.deepEqual([mine(profile("Sekretaris Daerah")), mine(profile("Pimpinan Daerah")), mine(profile("Bappeda"))], [["draf-a"], ["draf-b"], []]);
  assert.deepEqual(pendingApprovals(source, profile("Pimpinan Daerah")).map((i) => [i.kind, i.id]), [["draft", "b"]]);
  const drafts = (p: Profile) => inbox(source, p, "2027-03-10").filter((i) => i.key.startsWith("draf-")).map((i) => i.key);
  assert.deepEqual([drafts(profile("Sekretaris Daerah")), drafts(profile("Operator OPD", "pupr")), drafts(profile("Operator OPD", "kominfo"))], [["draf-a"], ["draf-c"], []]);
  const row = approvalRows(source, profile("Sekretaris Daerah")).find((r) => r.key === "tahapan-d");
  assert.deepEqual([row?.status, row?.done, row?.route], ["Disetujui", 1, ["SEKDA"]]);
});
