import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, signIn, stage, stageDocument, tables, type Row, openStep } from "./support/supabase-mock";

// Skor 100/50/0 ditetapkan Administrator pada lembar penilaian; PD membaca rekapnya sendiri.
const opd = organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id));
const standard = instrumentStep("D04.01.01", "Standar Pelayanan Publik");
const quarterly = instrumentStep("D04.01.05", "Survei Kepuasan Masyarakat", { frequency: "triwulan" });
const grant = instrumentStep("D03.06.02", "Verifikasi Calon Penerima", { dueMonth: 3, dueDay: 1 });
const budget = stage("rka-pd", 200, "Penyusunan RKA PD", { phase: "penganggaran", dueMonth: 8, dueDay: 15 });
const rows = (patch: Record<string, Row[]> = {}) =>
  tables({
    opd,
    stages: [budget],
    instrument_steps: [standard, quarterly, grant],
    stage_documents: [stageDocument("rka", "rka-pd", "pupr", { approvedAt: "2026-08-18T02:00:00Z" })],
    ...patch,
  });
const score = (id: string, stepId: string, patch: Row): Row => ({
  id, stepId, year: "2026", opdId: "pupr", period: "", recordId: null, applicable: true, speed: 100, accuracy: 100,
  note: "", history: [], version: 1, ...patch,
});

test("dua tahapan yang terkunci tetap tampil tanpa key React ganda", async ({ page }) => {
  const duplicateKeys: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Encountered two children with the same key"))
      duplicateKeys.push(message.text());
  });
  const email = "admin@example.test";
  const stages = [
    stage("data-sektoral-pengumpulan", 522, "Pengumpulan", { yearOffset: 0 }),
    stage("data-sektoral-verifikasi", 523, "Verifikasi", {
      yearOffset: 0, prerequisites: ["data-sektoral-pengumpulan"],
    }),
    stage("data-sektoral-rekonsiliasi", 524, "Rekonsiliasi", {
      yearOffset: 0, prerequisites: ["data-sektoral-verifikasi"],
    }),
  ];
  await mockSupabase(page, {
    email, profile: { name: "Admin", role: "Admin KSKK", opdId: null }, data: tables({ opd, stages }),
  });
  await signIn(page, email);
  await page.goto("/evaluasi?tab=rekap&unit=pupr&dimensi=01");
  const row = page.getByRole("row", { name: /D01\.06\.03/ });
  const locked = "Terkunci, menunggu tahapan sebelumnya";
  await expect(row.locator("td").nth(1).locator("small")).toHaveCount(2);
  expect(duplicateKeys).toEqual([]);
  await expect(row.locator("td").nth(1).locator("small")).toHaveText([
    `Verifikasi: ${locked}`, `Rekonsiliasi: ${locked}`,
  ]);
});

test("Administrator scores a dimension from the sheet and reads the recap", async ({ page }) => {
  const { saved, errors } = await mockSupabase(page, {
    email: "admin@example.test", profile: { name: "Tim", role: "Admin KSKK", opdId: null }, data: rows(),
  });
  await signIn(page, "admin@example.test");
  await page.goto("/evaluasi?tab=rekap");
  await page.getByRole("button", { name: "Buka rekap Dinas PUPR" }).click();
  await expect(page).toHaveURL("/evaluasi?tab=rekap&unit=pupr");
  await expect(page.getByRole("row", { name: /^04 Pelayanan Publik/ })).toContainText("Belum Dinilai");
  await page.getByRole("button", { name: "Nilai Pelayanan Publik" }).click();
  await expect(page.getByRole("heading", { name: "Dimensi 04 · Pelayanan Publik" })).toBeVisible();

  // Ketepatan di bawah 100 wajib bercatatan.
  await page.getByLabel("Kecepatan Standar Pelayanan Publik").selectOption("100");
  await page.getByLabel("Ketepatan Standar Pelayanan Publik").selectOption("50");
  await expect(page.getByLabel("Unit yang dinilai")).toBeDisabled();
  await page.getByRole("button", { name: "Simpan penilaian" }).click();
  await expect(page.locator(".toast")).toContainText("Lengkapi 1 baris");
  expect(saved).toEqual([]);
  await page.getByLabel("Catatan Standar Pelayanan Publik").fill("Biaya layanan belum dimuat.");
  await page.getByLabel("Kecepatan Survei Kepuasan Masyarakat Triwulan 1", { exact: true }).selectOption("100");
  await page.getByLabel("Ketepatan Survei Kepuasan Masyarakat Triwulan 1", { exact: true }).selectOption("100");
  await page.getByRole("button", { name: "Simpan penilaian" }).click();
  await expect(page.locator(".toast")).toContainText("Penilaian disimpan.");
  expect(saved.map((c) => [c.table, c.operation, c.record.stepId, c.record.period, c.record.opdId, c.record.year, c.record.speed, c.record.accuracy])).toEqual([
    ["instrument_scores", "insert", "D04.01.01", "", "pupr", "2026", 100, 50],
    ["instrument_scores", "insert", "D04.01.05", "T1", "pupr", "2026", 100, 100],
  ]);

  // Saran dihitung dari tanggal penetapan: tiga hari setelah tenggat 15 Agustus.
  await page.getByLabel("Dimensi", { exact: true }).selectOption("02");
  const rka = page.getByRole("row", { name: /D02\.03\.03/ });
  await expect(rka).toContainText("terlambat 3 hari");
  await rka.getByRole("button", { name: "Saran: kecepatan 50" }).click();
  await expect(rka.getByLabel(/^Kecepatan/)).toHaveValue("50");
  await expect(rka.getByLabel(/^Ketepatan/)).toHaveValue("");
  await page.getByRole("button", { name: "Batalkan" }).click();

  await page.getByRole("button", { name: "Rekap Dinas PUPR" }).click();
  const service = page.getByRole("row", { name: /^04 Pelayanan Publik/ });
  await expect(service).toContainText("87,5");
  await expect(service).toContainText("Sangat Baik");
  await expect(service).toContainText("2/2");
  await expect(page.getByRole("row", { name: /Keseluruhan, metode B/ })).toContainText("87,5");

  // Langkah yang tidak berlaku keluar dari penyebut.
  await page.getByRole("button", { name: "Nilai Pengadaan Barang dan Jasa" }).click();
  await page.getByRole("button", { name: /^Tandai tidak berlaku/ }).click();
  await page.getByLabel("Alasan").fill("Tidak menyalurkan hibah.");
  await page.getByRole("button", { name: "Tandai", exact: true }).click();
  await page.getByRole("button", { name: "Simpan penilaian" }).click();
  await expect(page.locator(".toast")).toContainText("Penilaian disimpan.");
  expect(saved.at(-1)!.record).toMatchObject({ stepId: "D03.06.02", applicable: false, speed: null, note: "Tidak menyalurkan hibah." });
  expect(errors).toEqual([]);
});

test("a PD reads only its own recap and cannot score", async ({ page }) => {
  const data = rows({
    instrument_scores: [score("a", standard.id, { speed: 50, accuracy: 50, note: "Standar belum lengkap." })],
  });
  const { errors } = await mockSupabase(page, {
    email: "kepala@example.test", profile: { name: "Kepala", role: "Kepala OPD", opdId: "pupr" }, data,
  });
  await signIn(page, "kepala@example.test");
  await page.goto("/monev/pelayanan-publik/transparansi");
  await expect(await openStep(page, "Standar Pelayanan Publik")).toContainText("Skor kecepatan 50 · ketepatan 50");
  await page.getByRole("navigation", { name: "Akses terkait" }).getByRole("link", { name: "Rekap Instrumen Monev" }).click();
  await expect(page).toHaveURL("/evaluasi?tab=rekap&unit=pupr&dimensi=04");
  await expect(page.getByLabel("Unit yang dinilai")).toBeDisabled();
  await expect(page.getByRole("row", { name: /D04\.01\.01/ })).toContainText("Standar belum lengkap.");
  await expect(page.getByLabel(/^Kecepatan/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Simpan penilaian|Isi dari saran/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Rekap Dinas PUPR" }).click();
  await expect(page.getByRole("row", { name: /^04 Pelayanan Publik/ })).toContainText("Kurang");
  expect(errors).toEqual([]);
});

test("D04 only scores its assigned dimension, including via direct links", async ({ page }) => {
  const { errors } = await mockSupabase(page, {
    email: "review@example.test",
    profile: { name: "Asisten Pemerintahan dan Kesra", role: "Pemeriksa D04", opdId: null },
    data: rows(),
  });
  await signIn(page, "review@example.test", "Dasbor Asisten Pemerintahan dan Kesra");
  await page.getByRole("link", { name: "Penilaian" }).click();
  await expect(page.getByRole("heading", { name: /Rekap Pelayanan Publik/ })).toBeVisible();
  await expect(page.getByLabel("Dimensi", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
  await page.getByRole("button", { name: "Nilai Dinas PUPR" }).click();
  await expect(page.getByLabel("Kecepatan Standar Pelayanan Publik")).toBeEnabled();
  await page.getByRole("button", { name: "Semua unit" }).click();
  await expect(page.getByRole("heading", { name: /Rekap Pelayanan Publik/ })).toBeVisible();
  await page.goto("/evaluasi?tab=rekap&unit=pupr&dimensi=02");
  await expect(page).toHaveURL("/monev/pelayanan-publik/transparansi");
  await expect(page.getByRole("button", { name: "Simpan penilaian" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Kabag PBJ sees only the procurement instrument on login and after navigation", async ({ page }) => {
  const filters = new Map<string, string | null>();
  page.on("request", (req) => {
    const url = new URL(req.url());
    const table = url.pathname.split("/").at(-1)!;
    if (table.startsWith("instrument_"))
      filters.set(table, url.searchParams.get(table === "instrument_steps" ? "id" : "stepId"));
  });
  const { errors } = await mockSupabase(page, {
    email: "kabanpbj@example.test", profile: { name: "Kabag PBJ", role: "Pemeriksa D03", opdId: null }, data: rows(),
  });
  await signIn(page, "kabanpbj@example.test", "Dasbor Kabag PBJ");
  await expect(page).toHaveURL("/dashboard");
  await page.getByRole("navigation", { name: "Navigasi dimensi" }).getByRole("link", { name: "Pengadaan Barang dan Jasa" }).click();
  await expect(page).toHaveURL("/monev/pbj/administrasi");
  const sidebar = page.getByRole("navigation", { name: "Navigasi utama" });
  await expect(sidebar.getByRole("group")).toHaveCount(2);
  await expect(sidebar.getByRole("button", { name: /Pengadaan Barang dan Jasa/ })).toHaveCount(1);
  await expect(sidebar.locator("a")).toHaveCount(8);
  await expect(sidebar.locator('a:not([href^="/monev/pbj/"])')).toHaveText([/Dasbor/, /Draf Persetujuan Dokumen/]);
  await expect(page.getByLabel("Pencarian global")).toHaveCount(0);
  await expect(page.locator('a[href^="/pengadaan"]')).toHaveCount(0);
  for (const table of ["instrument_steps","instrument_records","instrument_scores"])
    expect(filters.get(table)).toEqual("like.D03.%");
  await sidebar.getByRole("link", { name: "Persiapan Pengadaan" }).click();
  await expect(page).toHaveURL("/monev/pbj/persiapan");
  for (const href of ["/monev/apip/spip", "/evaluasi?tab=laporan", "/pengaturan"]) {
    await page.goto(href);
    await expect(page).toHaveURL("/monev/pbj/administrasi");
    await expect(page.getByRole("heading", { name: "Persiapan Administrasi Kegiatan" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
