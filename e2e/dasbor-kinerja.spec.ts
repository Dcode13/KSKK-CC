import { expect, test } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { mockSupabase, renjaStages, signIn, stage, stageDocument, tables } from "./support/supabase-mock";

const email = "kinerja@example.test";
const data = () => tables({
  settings: [{ ...seed.settings, id: "global", year: "2027", weights: [40, 30, 20, 10] }],
  opd: organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id)),
  stages: [
    ...renjaStages,
    stage("sk-tim-ssh", 110, "SK Tim SSH", { phase: "penganggaran", scope: "daerah" }),
    stage("sk-pengelola", 200, "SK pengelola kegiatan & pakta integritas", { phase: "pelaksanaan", dueMonth: 12, dueDay: 25 }),
    stage("rup", 210, "Pengumuman RUP", { phase: "pelaksanaan", dueMonth: 12, dueDay: 30, prerequisites: ["sk-pengelola"] }),
    stage("dokumen-pemilihan", 220, "Dokumen pemilihan penyedia", {
      phase: "pelaksanaan", yearOffset: 0, dueMonth: 2, dueDay: 28, prerequisites: ["rup"],
    }),
  ],
  stage_documents: [
    stageDocument("se", "se-renja", null, { year: "2028" }),
    stageDocument("sop", "sop-rkpd-renja", null, { year: "2028" }),
    stageDocument("pemilihan", "dokumen-pemilihan", "pupr"),
    stageDocument("rup-lama", "rup", "pupr"),
  ],
});

test("grafik membandingkan target dan capaian PD tahun aktif, tahapan membuka siklus yang tepat", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1560, height: 1080 });
  const rows = data();
  const activity = { ...seed.activities[0], year: "2027", opdId: "pupr" };
  rows.activities = [
    { ...activity, id: "a", budget: 1000000000, financialTarget: 50, financial: 30, target: 60, physical: 40 },
    { ...activity, id: "b", budget: 3000000000, financialTarget: 90, financial: 70, target: 90, physical: 70 },
    { ...activity, id: "c", opdId: "pendidikan" },
    { ...activity, id: "d", year: "2026" },
  ];
  const { errors, saved } = await mockSupabase(page, {
    email, profile: { name: "Operator", role: "Operator OPD", opdId: "pupr" }, data: rows,
  });
  await signIn(page, email);
  const summary = page.getByRole("region", { name: "Ringkasan kinerja" });
  await expect(summary.getByRole("img", { name: "Anggaran, target 80%, realisasi 60%" })).toBeVisible();
  await expect(summary.getByRole("img", { name: "Fisik, target 75%, realisasi 55%" })).toBeVisible();
  await expect(summary.getByRole("link", { name: /Tahapan Perencanaan/ })).toContainText("2/6 langkah selesai");
  const execution = summary.getByRole("link", { name: /Tahapan Pelaksanaan/ });
  await expect(execution).toContainText("1/3 langkah selesai");
  await expect(page.locator(".splash")).toHaveCount(0);
  await summary.screenshot({ path: testInfo.outputPath("kinerja.png") });
  await summary.getByRole("button", { name: "Bobot" }).click();
  await expect(summary.getByRole("region", { name: "Bobot indikator KSKK" })).toContainText("40%");
  await summary.getByRole("button", { name: "Capaian" }).click();
  await page.setViewportSize({ width: 320, height: 720 });
  const chart = summary.getByRole("region", { name: "Target dan realisasi" });
  await chart.screenshot({ path: testInfo.outputPath("grafik-ponsel.png") });
  expect(await chart.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1560, height: 1080 });
  await expect(summary.getByRole("link", { name: /^P4 / })).toHaveAttribute("href", "/tahapan-perencanaan?tahap=P4&opd=pupr");
  await execution.click();
  const track = page.locator("#timeline-pelaksanaan");
  await expect(track).toBeInViewport();
  const steps = track.getByRole("group", { name: "Langkah Timeline Pelaksanaan" });
  await expect(steps.getByRole("link")).toHaveCount(3);
  await expect(steps.getByRole("link").first()).toHaveAttribute("href", "/kalender?year=2027&stage=dokumen-pemilihan&opd=pupr");
  await expect(steps.getByRole("link", { name: /Pengumuman RUP/ })).toHaveAttribute("href", "/kalender?year=2028&stage=rup&opd=pupr");
  await expect(page.getByRole("button", { name: /Timeline Pelaksanaan/ })).toContainText("1/3 langkah selesai");
  await page.screenshot({ path: testInfo.outputPath("pelaksanaan.png") });
  await track.getByRole("switch", { name: "Informasi" }).click();
  await steps.getByRole("button", { name: /Pengumuman RUP/ }).click();
  await expect(page.getByRole("dialog", { name: "Pengumuman RUP · TA 2028" })).toContainText("26 – 30 Des 2027");
  await page.keyboard.press("Escape");
  await track.getByRole("link", { name: /^L6 / }).click();
  await expect(page.getByRole("heading", { name: /L6 · Tutup buku/ })).toBeVisible();
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
});

test("tanpa kegiatan, dasbor menampilkan bobot dan progres seluruh PD, termasuk di ponsel", async ({ page }, testInfo) => {
  const { errors } = await mockSupabase(page, {
    email, profile: { name: "Admin", role: "Admin KSKK", opdId: null }, data: data(),
  });
  await signIn(page, email);
  const summary = page.getByRole("region", { name: "Ringkasan kinerja" });
  await expect(summary.getByRole("region", { name: "Bobot indikator KSKK" })).toContainText("TA 2027");
  await expect(summary.getByRole("link", { name: /Tahapan Pelaksanaan/ })).toContainText("0/3 langkah selesai");
  await expect(page.locator(".splash")).toHaveCount(0);
  await summary.screenshot({ path: testInfo.outputPath("tanpa-kegiatan.png") });
  await page.getByRole("button", { name: "Aktifkan mode malam" }).click();
  await page.setViewportSize({ width: 320, height: 1550 });
  await summary.screenshot({ path: testInfo.outputPath("ponsel.png") });
  expect(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await summary.getByRole("link", { name: /^L1 / }).click();
  await expect(page).toHaveURL("/tahapan-pelaksanaan?tahap=L1");
  await page.goto("/alur-kerja");
  const card = page.getByRole("button", { name: /Timeline Pelaksanaan/ });
  await card.click();
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#timeline-pelaksanaan")).toContainText("1/2 PD ditetapkan");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator("#timeline-pelaksanaan").getByRole("link", { name: /Dokumen pemilihan penyedia/ }).click();
  const overview = page.getByRole("dialog", { name: "Dokumen pemilihan penyedia · TA 2027" });
  await expect(overview.getByRole("button", { name: "Buka" })).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("tahun kerja lain menampilkan timeline dokumen tanpa pintasan APBD 2027", async ({ page }) => {
  const rows = data();
  rows.settings[0].year = "2028";
  rows.activities = [{ ...seed.activities[0], year: "2028", budget: 0 }];
  const { errors } = await mockSupabase(page, {
    email, profile: { name: "Admin", role: "Admin KSKK", opdId: null }, data: rows,
  });
  await signIn(page, email);
  const summary = page.getByRole("region", { name: "Ringkasan kinerja" });
  await expect(summary.getByRole("img", { name: "Anggaran tanpa pagu" })).toBeVisible();
  await expect(summary.getByRole("navigation")).toHaveCount(0);
  await summary.getByRole("link", { name: /Tahapan Perencanaan/ }).click();
  await expect(page.locator("#timeline-perencanaan")).toContainText("Renja PD TA 2029");
  await page.getByRole("button", { name: /Timeline Pelaksanaan/ }).click();
  await expect(page.locator("#timeline-pelaksanaan")).toContainText("Dokumen pemilihan penyedia · TA 2028");
  await expect(page.locator("#timeline-pelaksanaan")).toContainText("Pengumuman RUP · TA 2029");
  expect(errors).toEqual([]);
});
