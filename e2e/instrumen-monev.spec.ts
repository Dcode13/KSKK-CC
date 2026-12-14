import { test, expect, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, renjaStages, signIn, stage, tables, type Row } from "./support/supabase-mock";

// Langkah instrumen tanpa tahapan sendiri: PD mencatat, pemeriksa memverifikasi, administrator mengubah masternya.
const standard = instrumentStep("D04.01.01", "Standar Pelayanan Publik");
const progress = instrumentStep("D03.04.04", "Pengendalian Waktu Pekerjaan", {
  frequency: "bulanan", objectLabel: "Paket pekerjaan",
});
const spip = instrumentStep("D08.02.01", "Satgas SPIP", { approver: "APIP" });
const merit = instrumentStep("D05.02.01", "Penerapan SKP");
const opd = organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id));
const record = (patch: Row) => ({
  id: "spp", stepId: standard.id, year: "2026", opdId: "pupr", period: "", object: "", completedOn: "2026-02-01",
  document: "SK SPP 01/2026", note: "", status: "Dilaporkan", reviewNote: "", history: [], version: 1, ...patch,
});
const file = {
  id: "file-spp", name: "spp.pdf", path: "instruments/spp/file-spp", size: 100, mime: "application/pdf", date: "2026-02-01",
  activityId: null, lhpId: null, documentId: null, reportId: null, decisionId: null, villageProgressId: null,
  instrumentRecordId: "spp",
};
const pdf = { name: "bukti.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 bukti") };
const nav = (page: Page) => page.getByRole("navigation", { name: "Navigasi utama" });

test("a PD operator records a step with its evidence and repeats packages by month", async ({ page }) => {
  const data = tables({ opd: opd.slice(0, 1), instrument_steps: [standard, progress] });
  const { saved, errors } = await mockSupabase(page, {
    email: "pupr@example.test", profile: { name: "Operator PUPR", role: "Operator OPD", opdId: opd[0].id }, data,
  });
  await signIn(page, "pupr@example.test");
  await page.goto("/monev/pelayanan-publik/transparansi");
  const row = page.getByRole("row", { name: /^1 Standar Pelayanan Publik/ });
  await expect(row).toContainText("Belum dilaporkan");
  await expect(row.getByRole("button", { name: /^Ubah langkah/ })).toHaveCount(0);
  await row.getByRole("button", { name: "Catat realisasi" }).click();
  const dialog = page.getByRole("dialog", { name: "Standar Pelayanan Publik · TA 2026" });
  await dialog.getByLabel("Realisasi waktu pelaksanaan").fill("2026-02-01");
  await dialog.getByLabel("Realisasi dokumen / bukti").fill("SK SPP 01/2026");
  await dialog.locator('input[type="file"]').setInputFiles(pdf);
  await dialog.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(page.locator(".toast")).toContainText("Catatan realisasi tersimpan.");
  await expect(dialog).toContainText("Menunggu verifikasi Kepala PD");
  await expect(dialog).toContainText("bukti.pdf");
  await expect(dialog.getByRole("button", { name: "Verifikasi", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(row).toContainText("Menunggu Kepala PD");

  // Langkah per paket dicatat berulang; periode dan paketnya wajib diisi.
  await page.goto("/monev/pbj/kontrak");
  await page.getByRole("row", { name: /^10 / }).getByRole("button", { name: "Catat realisasi" }).click();
  const packages = page.getByRole("dialog", { name: "Pengendalian Waktu Pekerjaan · TA 2026" });
  for (const name of ["Jalan A", "Jalan B"]) {
    await packages.getByRole("button", { name: "Catat realisasi" }).click();
    await packages.getByLabel("Periode").selectOption("Maret");
    await packages.getByLabel("Paket pekerjaan").fill(name);
    await packages.getByLabel("Realisasi waktu pelaksanaan").fill("2026-03-31");
    await packages.getByLabel("Realisasi dokumen / bukti").fill("Laporan kemajuan Maret");
    await packages.getByRole("button", { name: "Simpan catatan" }).click();
    await packages.getByRole("button", { name: "Semua catatan langkah ini" }).click();
    await expect(packages.getByRole("cell", { name, exact: true })).toBeVisible();
  }
  expect(saved.map((c) => [c.table, c.operation, c.record.stepId, c.record.period, c.record.object])).toEqual([
    ["instrument_records", "insert", "D04.01.01", "", ""],
    ["instrument_records", "insert", "D03.04.04", "03", "Jalan A"],
    ["instrument_records", "insert", "D03.04.04", "03", "Jalan B"],
  ]);
  expect(errors).toEqual([]);
});

test("the reviewer opens the record from the inbox, returns it, and later verifies it", async ({ page }) => {
  const data = tables({ opd: opd.slice(0, 1), instrument_steps: [standard], instrument_records: [record({ opdId: opd[0].id })], evidence: [file] });
  const { saved, errors } = await mockSupabase(page, {
    email: "kepala@example.test", profile: { name: "Kepala PUPR", role: "Kepala OPD", opdId: opd[0].id }, data,
  });
  await signIn(page, "kepala@example.test");
  await page.goto("/kotak-masuk");
  await page.getByRole("link", { name: /Standar Pelayanan Publik/ }).click();
  await expect(page).toHaveURL("/monev/pelayanan-publik/transparansi?step=D04.01.01");
  const dialog = page.getByRole("dialog", { name: "Standar Pelayanan Publik · TA 2026" });
  await expect(dialog).toContainText("Catatan ini menunggu verifikasi Anda");
  await dialog.getByRole("button", { name: "Kembalikan", exact: true }).click();
  const reason = page.getByRole("dialog", { name: "Kembalikan catatan" });
  await reason.getByLabel("Catatan perbaikan (wajib)").fill("Lengkapi biaya layanan.");
  await reason.getByRole("button", { name: "Kembalikan", exact: true }).click();
  await expect(dialog).toContainText("Lengkapi biaya layanan.");
  await dialog.getByRole("button", { name: "Laporkan kembali" }).click();
  await dialog.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await expect(dialog).toContainText("Catatan ini selesai dan terkunci.");
  await expect(dialog.getByRole("button", { name: "Hapus" })).toHaveCount(0);
  await expect(dialog.getByText("Ubah atau hapus catatan")).toHaveCount(0);
  expect(saved.map((c) => c.record.status)).toEqual(["Dikembalikan", "Dilaporkan", "Terverifikasi"]);
  expect(errors).toEqual([]);
});

test("the administrator edits a step and corrects a verified record", async ({ page }) => {
  const data = tables({
    opd, instrument_steps: [standard, merit], evidence: [file],
    instrument_records: [record({ status: "Terverifikasi" })],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "admin@example.test", profile: { name: "Admin", role: "Admin KSKK", opdId: null }, data,
  });
  await signIn(page, "admin@example.test");
  await page.goto("/monev/pelayanan-publik/transparansi");
  await page.getByRole("button", { name: "Ubah langkah Standar Pelayanan Publik" }).click();
  const form = page.getByRole("dialog", { name: "Ubah langkah D04.01.01" });
  // Frekuensi terkunci karena langkah ini sudah dicatat.
  await expect(form.getByLabel("Frekuensi")).toBeDisabled();
  await form.getByLabel("Bukti").fill("SK dan foto papan layanan");
  await form.getByLabel("Pemeriksa").selectOption("Bappeda");
  await form.getByLabel("Bulan tenggat").selectOption("Maret");
  await form.getByRole("button", { name: "Simpan langkah" }).click();
  await expect(page.locator(".toast")).toContainText("Isi bulan dan tanggal tenggat");
  await form.getByLabel("Tanggal tenggat").fill("31");
  await form.getByRole("button", { name: "Simpan langkah" }).click();
  await expect(form).toHaveCount(0);
  const row = page.getByRole("row", { name: /^1 Standar Pelayanan Publik/ });
  await expect(row).toContainText("SK dan foto papan layanan");
  await expect(row).toContainText("31 Mar 2026 · TA 2026");
  expect(saved[0]).toMatchObject({
    table: "instrument_steps", operation: "update",
    record: { evidence: "SK dan foto papan layanan", approver: "BAPPEDA", dueMonth: 3, dueDay: 31, frequency: "tahunan" },
  });

  await row.getByRole("button", { name: "Buka" }).click();
  const dialog = page.getByRole("dialog", { name: "Standar Pelayanan Publik · TA 2026" });
  await dialog.getByRole("row", { name: /SK SPP 01/ }).getByRole("button", { name: "Buka" }).click();
  await dialog.getByText("Koreksi atau hapus catatan").click();
  await dialog.getByLabel("Realisasi dokumen / bukti").fill("SK SPP 02/2026");
  await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page.locator(".toast")).toContainText("Perubahan catatan disimpan.");
  expect(saved.at(-1)).toMatchObject({
    table: "instrument_records", id: "spp", record: { document: "SK SPP 02/2026", status: "Terverifikasi" },
  });
  expect(errors).toEqual([]);
});

for (const [role, label, expected] of [
  ["Inspektorat/APIP", "Inspektorat", ["Perencanaan dan Data", "APIP & Pencegahan"]],
  ["BPKAD/TAPD", "BPKAD", ["Penganggaran"]],
  ["Sekretaris Daerah", "Sekda", ["Perencanaan dan Data", "Pelaporan"]],
] as const)
  test(`the sidebar of ${role} lists only its own work`, async ({ page }) => {
    const data = tables({
      opd,
      stages: [
        ...renjaStages,
        stage("kua-ppas", 170, "KUA-PPAS", { phase: "penganggaran", scope: "daerah", author: "BPKAD", approver: "BUPATI" }),
        stage("rpjmd-reviu", 300, "Reviu RPJMD", { scope: "daerah", author: "BAPPEDA", approver: "APIP" }),
      ],
      instrument_steps: [standard, progress, spip, merit, instrumentStep("D01.03.08", "SE Perubahan RKPD", {
        scope: "daerah", author: "SEKDA", approver: "TIM",
      })],
    });
    const { errors } = await mockSupabase(page, {
      email: "akun@example.test", profile: { name: label, role, opdId: null }, data,
    });
    await signIn(page, "akun@example.test");
    const section = nav(page).getByRole("group", { name: "Instrumen Monev", exact: true });
    await expect(section.locator(".nav-item > span:not(.nav-no):not(.nav-chevron)")).toHaveText([...expected]);
    await expect(nav(page).getByRole("group", { name: "Sistem" })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
