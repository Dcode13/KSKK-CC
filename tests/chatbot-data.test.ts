import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, type HelpContext, type Reply } from "../src/components/sites/kskk/chatbot-help";
import { menuGuide } from "../src/components/sites/kskk/chatbot-pages";
import { itemPages, menuFor, recapHref, uploadsHref } from "../src/components/sites/kskk/menu";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { instrumentStages, renjaStages } from "../e2e/support/supabase-mock";
import { apbdChecks, apbdPhases } from "../src/lib/kskk/apbd";
import { reviewerFor } from "../src/lib/kskk/reviewers";
import { emptyState, roles, type ApbdEntry, type AppState, type Role } from "../src/lib/supabase/types";

const entry = (checkCode: string, opdId: string, status: ApbdEntry["status"]): ApbdEntry => ({
  id: checkCode + opdId, checkCode, opdId, year: "2027", reviewer: "D01", activity: "Bukti " + checkCode, completedOn: "2027-01-11",
  result: "Selesai", status, reviewNote: "", history: [], evidence: [],
} as unknown as ApbdEntry);
const full = {
  ...emptyState(), ...seed, opd: organizations, stages: renjaStages, apbdAvailable: true, draftsAvailable: true,
  settings: { ...emptyState().settings, year: "2027" },
  activities: seed.activities.map((a) => ({ ...a, year: "2027" })),
  // Kominfo mengirim P1.1 dan P2.1, PUPR mengirim L1.1. Draf Dinas Kesehatan belum dihitung.
  apbdEntries: [entry("P1.1", "kominfo", "Terverifikasi"), entry("P2.1", "kominfo", "Dikembalikan"), entry("L1.1", "pupr", "Diajukan"), entry("P1.1", "kesehatan", "Draf")],
  approvalDrafts: [{ id: "d1", opdId: "kominfo", createdBy: "u1", title: "SK Tim Website", note: "", approvers: ["SEKDA", "BUPATI"], step: 1, status: "Diajukan", reviewNote: "", evidence: [],
    history: [{ at: "2027-01-01T00:00:00Z", by: "u1", name: "Operator", role: "Operator OPD", from: "Draf", to: "Diajukan", note: "" }] }],
} as unknown as AppState;

/** Meniru pembatasan basis data: akun PD hanya menerima baris PD-nya, pemeriksa hanya kiriman dimensinya. */
function visibleTo(role: Role): { state: AppState; opdId: string | null } {
  if (["Kepala OPD", "Operator OPD", "Tim Penyusun Renja"].includes(role)) {
    const own = <T extends { opdId: string | null }>(rows: T[]) => rows.filter((r) => r.opdId === "kominfo");
    const activities = own(full.activities), ids = new Set(activities.map((a) => a.id));
    return { opdId: "kominfo", state: { ...full, opd: full.opd.filter((o) => o.id === "kominfo"), activities, lhp: own(full.lhp), apbdEntries: role === "Tim Penyusun Renja" ? [] : own(full.apbdEntries),
      warnings: full.warnings.filter((w) => ids.has(w.activityId)), procurement: full.procurement.filter((p) => ids.has(p.activityId)) } };
  }
  const reviewer = reviewerFor(role);
  if (!reviewer) return { opdId: null, state: full };
  return { opdId: null, state: { ...full, activities: [], warnings: [], procurement: [], approvalDrafts: [], lhp: reviewer.code === "D08" ? full.lhp : [], apbdEntries: full.apbdEntries.filter((e) => e.reviewer === reviewer.code) } };
}
function context(role: Role, href = "/dashboard", extra: Partial<HelpContext> = {}): HelpContext {
  const { state, opdId } = visibleTo(role);
  return { role, menu: menuFor(role, state), href, steps: [], pending: 0, year: "2027", stages: state.stages, instrumentStages: instrumentStages("D01") as HelpContext["instrumentStages"],
    live: { state, session: { id: "u", name: "Uji", role, opdId, active: true }, unit: "", today: "2027-01-20" }, ...extra };
}
const after = (reply: Reply): Partial<HelpContext> => ({ previousGroup: reply.planningGroup, previousStep: reply.planningStep, previousMenu: reply.menu, previousPage: reply.page, previousCode: reply.code });
const fact = (reply: Reply, label: string) => reply.facts?.find(([name]) => name === label)?.[1];
const lost = /belum mengenali|belum yakin|tidak menemukan halaman/;
const pagesOf = (ctx: HelpContext) => ctx.menu.flatMap((s) => s.items.flatMap(itemPages));

for (const role of roles) test("semua menu " + role + " punya ringkasan data dan saran yang terjawab", () => {
  const base = context(role), pages = pagesOf(base);
  const allowed = [...pages.map((p) => p.href), "/kotak-masuk", ...(reviewerFor(role) ? [uploadsHref, recapHref] : []),
    ...(role === "Admin KSKK" ? ["/monitoring", "/perencanaan", "/laporan", "/pengadaan", "/apip", "/early-warning"] : [])];
  const check = (question: string, ctx: HelpContext, previous?: Reply) => {
    const reply = answer(question, previous ? { ...ctx, ...after(previous) } : ctx, previous?.topic);
    const where = role + " · " + ctx.href + " · " + question;
    assert.doesNotMatch(reply.text, lost, where);
    assert.ok(Array.isArray(reply.steps) && Array.isArray(reply.suggestions), where);
    for (const { href } of reply.links)
      assert.ok(href.endsWith(".pdf") || allowed.some((a) => href === a || href.startsWith(a + "?") || href.startsWith(a + "#") || href.startsWith(a + "&period=")), where + " → " + href);
    return reply;
  };
  const tried = new Set<string>();
  for (const page of pages) {
    const named = pages.filter((p) => p.label === page.label);
    const summary = check("Ringkasan data " + page.label, { ...base, href: page.href });
    assert.ok(summary.text.includes(page.label) || named.length > 1, page.href + " · " + summary.text);
    const phases = page.href === "/tahapan-perencanaan" ? ["P1", "P6"] : page.href === "/tahapan-pelaksanaan" ? ["L1", "L6"] : [undefined];
    for (const phase of phases) for (const question of menuGuide({ ...base, href: page.href, phase })?.suggestions ?? []) {
      if (tried.has(question)) continue;
      tried.add(question);
      const ctx = { ...base, href: page.href, phase }, reply = check(question, ctx);
      for (const next of reply.suggestions.filter((q) => !tried.has(q)).slice(0, 4)) { tried.add(next); check(next, ctx, reply); }
    }
  }
});

test("setiap kode P dan L menjawab bukti, pemeriksa, jadwal, target dan urutan", () => {
  for (const role of ["Operator OPD", "Pimpinan Daerah", "Pemeriksa D01"] as const) {
    const ctx = context(role);
    for (const check of apbdChecks) {
      assert.ok(answer("apa bukti " + check.code + "?", ctx).text.includes(check.evidence), check.code);
      assert.ok(answer("target " + check.code, ctx).text.includes(check.target), check.code);
      const examiner = String(fact(answer("siapa pemeriksa " + check.code, ctx), "Pemeriksa bukti"));
      for (const reviewer of check.reviewers) assert.ok(examiner.includes(reviewer.title), check.code);
      assert.match(String(fact(answer("kapan " + check.code + "?", ctx), "Tanggal pantau")), / 2027$/);
    }
    for (const phase of apbdPhases) assert.equal(answer("apa itu " + phase.id.toLowerCase(), ctx).steps.length, phase.checks.length);
  }
  const ctx = context("Operator OPD"), first = answer("apa itu P1.1", ctx);
  assert.match(answer("kapan tenggatnya?", { ...ctx, ...after(first) }).text, /^P1\.1 · /);
  assert.match(answer("setelah P6 apa", ctx).text, /terakhir/);
  assert.match(answer("P9", ctx).text, /P9 tidak ada/);
  assert.match(answer("bukti P1.7", ctx).text, /hanya punya titik P1\.1, P1\.2/);
});

test("pengiriman P dan L dihitung per PD tanpa draf", () => {
  const ctx = context("Pimpinan Daerah");
  const phase = answer("PD mana yang belum mengirim P1?", ctx);
  assert.equal(fact(phase, "Sudah mengirim"), "1 PD");
  assert.equal(fact(phase, "Belum mengirim"), organizations.length - 1 + " PD");
  assert.match(phase.text, /Belum mengirim · .*Dinas Kesehatan/);
  assert.match(phase.text, /Sudah mengirim · Dinas Kominfo/);
  const unit = answer("dokumen kominfo yang belum dikirim", ctx);
  assert.equal(fact(unit, "Sudah dikirim"), 2);
  assert.equal(fact(unit, "Belum dikirim"), apbdChecks.length - 2);
  assert.equal(fact(unit, "Dikembalikan"), 1);
  assert.match(unit.steps[0], /^L1\.1 .*15 Jan 2027, sudah lewat$/);
  // Bupati tidak mengirim bukti, jadi jawabannya tanpa langkah pengisian.
  assert.deepEqual(answer("cara kirim bukti P2", ctx).steps, []);
  assert.match(answer("cara kirim bukti P2", context("Operator OPD")).steps.join(" "), /Isi subkegiatan/);
  assert.match(answer("cara kirim bukti P2", context("Pemeriksa D01")).steps.join(" "), /Periksa bukti/);
});

test("akun PD dan pemeriksa tidak diberi kesimpulan tentang data yang tidak dapat dibaca", () => {
  const operator = context("Operator OPD");
  for (const question of ["dokumen dinas kesehatan yang belum dikirim", "dinkes sudah kirim belum", "pupr sudah mengirim P dan L?", "bagaimana kondisi dinas pertanian"]) {
    const reply = answer(question, operator);
    assert.match(reply.text, /hanya memuat data Dinas Kominfo/, question);
    assert.equal(reply.facts, undefined, question);
  }
  assert.match(answer("PD mana yang belum mengirim P1?", operator).text, /^Dinas Kominfo sudah mengirim 1 dari 2/);
  assert.match(answer("PD nilai terendah", operator).text, /Nilai PD lain tidak tampil/);
  assert.match(answer("PD mana yang belum mengirim P1?", context("Tim Penyusun Renja")).text, /tidak tampil di akun Anda/);
  const reviewer = context("Pemeriksa D02");
  for (const question of ["berapa peringatan dini yang aktif", "temuan LHP yang belum selesai", "berapa paket pengadaan", "kegiatan yang terlambat", "peringkat PD tertinggi"])
    assert.doesNotMatch(answer(question, reviewer).text, /\b(Tidak ada|Belum ada|0)\b/, question);
  assert.match(answer("PD mana yang belum mengirim Renja?", reviewer).text, /dimensi lain/);
  assert.equal(fact(answer("temuan LHP yang belum selesai", context("Pemeriksa D08")), "Selesai"), seed.lhp.filter((l) => l.status === "Selesai").length);
});

test("kebutuhan tiap peran dijawab dari data yang dimuat", () => {
  const leader = context("Pimpinan Daerah");
  assert.match(answer("Dokumen apa yang menunggu keputusan saya?", leader).steps[0], /SK Tim Website/);
  assert.match(answer("PD mana yang belum mengirim Renja?", leader).text, /^Renja PD TA 2028\. 0 dari 22 PD sudah mengirim Pembentukan Tim/);
  const idle = organizations.filter((o) => !seed.activities.some((a) => a.opdId === o.id)).length;
  const lowest = answer("PD dengan nilai terendah", leader);
  assert.match(lowest.text, new RegExp(idle + " PD belum punya kegiatan tahun 2027"));
  assert.doesNotMatch(lowest.steps.join(" "), /— 0$/);
  const open = seed.lhp.filter((l) => l.status !== "Selesai").length;
  assert.match(answer("Temuan mana yang mendekati tenggat tindak lanjut?", context("Inspektorat/APIP")).text, new RegExp("^" + open + " dari " + seed.lhp.length + " temuan"));
  const gaps = organizations.filter((o) => seed.activities.some((a) => a.opdId === o.id)).sort((a, b) => Math.abs(b.scores[1] - b.scores[0]) - Math.abs(a.scores[1] - a.scores[0]));
  assert.ok(answer("Di PD mana selisih realisasi fisik dan anggaran paling besar?", context("BPKAD/TAPD")).steps[0].startsWith(gaps[0].short));
  const active = seed.warnings.filter((w) => !w.resolved).length;
  assert.match(answer("PD mana yang memiliki peringatan terlambat?", context("Admin KSKK")).text, new RegExp("^" + active + " peringatan masih aktif"));
  // Pada Januari yang ditagih adalah laporan Desember, walau halamannya terbuka pada tahun kerja baru.
  const report = answer("Laporan PD saya sudah dikirim untuk periode ini?", context("Kepala OPD"));
  assert.match(report.text, /Desember 2026 untuk Dinas Kominfo: belum disusun\. Batas kirim 10 Jan 2027, sudah lewat/);
  assert.equal(report.links[0].href, "/evaluasi?tab=laporan&period=2026-12");
  assert.match(answer("Tugas saya hari ini apa?", context("Operator OPD")).steps.join(" "), /Perbaiki subkegiatan: Bukti P2\.1/);
  assert.match(answer("berapa draf yang menunggu saya", leader).text, /^1 dokumen menunggu keputusan Anda/);
});

test("fitur aplikasi yang baru dikenali, kata umum tidak ikut dikoreksi", () => {
  const ctx = context("Operator OPD");
  assert.match(answer("cara ganti mode gelap", ctx).text, /ikon bulan/);
  assert.match(answer("notifikasi di mana", ctx).text, /ikon lonceng/);
  assert.match(answer("mode presentasi", ctx).text, /avatar/);
  assert.match(answer("cara buat draf persetujuan", ctx).steps[0], /Buat draf/);
  assert.match(answer("PD mana yang belum mengirim?", context("Pemeriksa D01")).text, /dimensi Perencanaan dan Data/);
  for (const question of ["titik pantau bulan ini", "siapa pemeriksa L3.1", "Renja PD saya sudah sampai mana?", "Laporan PD saya sudah dikirim untuk periode ini?", "PD mana yang masih tertahan di tahap Renja?"])
    assert.equal(answer(question, ctx).correction, undefined, question);
  assert.match(answer("dokumen apa yg blm dikirm", ctx).text, /Dinas Kominfo sudah mengirim 2/);
  for (const question of ["Resep nasi goreng", "Bagaimana cuaca hari ini?"]) assert.match(answer(question, ctx).text, /belum mengenali/, question);
});
