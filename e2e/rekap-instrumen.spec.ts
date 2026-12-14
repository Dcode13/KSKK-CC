import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, signIn, stage, stageDocument, tables, type Row } from "./support/supabase-mock";

// Skor 100/50/0 ditetapkan Tim Pengendali pada lembar penilaian; PD membaca rekapnya sendiri.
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

test("Tim Pengendali scores a dimension from the sheet and reads the recap", async ({ page }) => {
  const { saved, errors } = await mockSupabase(page, {
    email: "tim@example.test", profile: { name: "Tim", role: "Tim Pengendali KSKK", opdId: null }, data: rows(),
  });
  await signIn(page, "tim@example.test");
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
  await expect(page.getByRole("row", { name: /^1 Standar Pelayanan Publik/ })).toContainText("Skor kecepatan 50 · ketepatan 50");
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
