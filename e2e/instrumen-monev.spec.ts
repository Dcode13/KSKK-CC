import { test, expect, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, renjaStages, signIn, stage, stageDocument, tables, type Row, openStep, stepRow } from "./support/supabase-mock";

// Langkah instrumen tanpa tahapan sendiri: PD mencatat, pemeriksa memverifikasi, administrator mengubah masternya.
const standard = instrumentStep("D04.01.01", "Standar Pelayanan Publik");
const progress = instrumentStep("D03.04.04", "Pengendalian Waktu Pekerjaan", {
  frequency: "bulanan", objectLabel: "Paket pekerjaan",
});
const spip = instrumentStep("D08.02.01", "Satgas SPIP");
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

test("PBJ can browse, open and download its uploads by PD across groups and years", async ({ page }) => {
  const email = "pbj@example.test";
  const { saved, errors } = await mockSupabase(page, {
    email, profile: { name: "Kabag PBJ", role: "Pemeriksa D03", opdId: null },
    data: tables({
      opd, instrument_steps: [standard, progress],
      instrument_records: [
        record({ opdId: "pendidikan" }),
        record({ id: "work", stepId: progress.id, object: "Jembatan", document: "Laporan progres" }),
      ],
      stages: [stage("sk-pengelola", 1, "SK Pengelola", {}), stage("rup", 2, "Rencana Umum Pengadaan", {})],
      stage_documents: [stageDocument("plan", "rup", "pupr", { title: "RUP PUPR" })],
      evidence: [
        file,
        { ...file, id: "a", name: "progres.pdf", instrumentRecordId: "work", path: "instruments/work/a" },
        { ...file, id: "b", name: "rup.pdf", instrumentRecordId: null, documentId: "plan", date: "2025-12-30", path: "documents/plan/b" },
      ],
    }),
  });
  await page.context().route("**/storage/v1/object/sign/kskk-evidence/instruments/work/a?token=signed*", (route) => {
    const download = new URL(route.request().url()).searchParams.get("download");
    return download
      ? route.fulfill({ headers: { "content-disposition": `attachment; filename="${download}"` }, body: "%PDF-1.4" })
      : route.fulfill({ contentType: "text/html", body: "Pratinjau progres" });
  });
  await signIn(page, email, "Dasbor Pemeriksa D03");
  await page.getByRole("navigation", { name: "Navigasi dimensi" }).getByRole("link", { name: "Pengadaan Barang dan Jasa" }).click();
  await page.getByLabel("Perangkat Daerah", { exact: true }).selectOption("pupr");
  await page.getByRole("link", { name: "Unggahan PD" }).click();
  await expect(page.getByRole("heading", { name: "Unggahan PD" })).toBeVisible();
  const panel = page.locator(".pd-uploads");
  const unit = page.getByRole("combobox", { name: "Perangkat Daerah", exact: true });
  await expect(unit).toHaveValue("pupr");
  await expect(panel.getByText("progres.pdf")).toBeVisible();
  await expect(panel.getByText("rup.pdf")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Hapus" })).toHaveCount(0);
  await unit.selectOption("");
  await expect(panel.locator("summary")).toContainText("2 berkas");
  await expect(panel.locator(".pd-no-files")).toContainText("Dinas Pendidikan");
  await expect(panel).not.toContainText("spp.pdf");
  await page.getByLabel("Status unggahan").selectOption("kosong");
  await expect(panel).not.toContainText("Dinas PUPR");
  await page.getByLabel("Status unggahan").selectOption("ada");
  await page.getByLabel("Tahun unggah").selectOption("2026");
  await expect(panel.locator("summary")).toContainText("1 berkas");
  await expect(panel).not.toContainText("rup.pdf");
  await page.getByLabel("Tahun unggah").selectOption("");
  await page.getByPlaceholder("PD, dokumen, atau berkas").fill("PROGRES.PDF");
  await expect(panel.getByText("progres.pdf")).toBeVisible();
  await expect(panel).not.toContainText("rup.pdf");
  const [preview] = await Promise.all([page.waitForEvent("popup"), panel.getByRole("button", { name: "Buka" }).click()]);
  await expect(preview.getByText("Pratinjau progres")).toBeVisible();
  await preview.close();
  const [download] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Unduh" }).click()]);
  expect(download.suggestedFilename()).toBe("progres.pdf");
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("a PD operator records a step with its evidence and repeats packages by month", async ({ page }) => {
  const data = tables({ opd: opd.slice(0, 1), instrument_steps: [standard, progress] });
  const { saved, errors } = await mockSupabase(page, {
    email: "pupr@example.test", profile: { name: "Operator PUPR", role: "Operator OPD", opdId: opd[0].id }, data,
  });
  await signIn(page, "pupr@example.test");
  await page.goto("/monev/pelayanan-publik/transparansi");
  const row = stepRow(page, "Standar Pelayanan Publik");
  const detail = await openStep(page, "Standar Pelayanan Publik");
  await expect(detail).toContainText("Belum dilaporkan");
  await expect(detail.getByRole("button", { name: /^Ubah langkah/ })).toHaveCount(0);
  await row.getByRole("button", { name: "Catat realisasi" }).click();
  const dialog = page.getByRole("dialog", { name: "Standar Pelayanan Publik · TA 2026" });
  await dialog.getByLabel("Realisasi waktu pelaksanaan").fill("2026-02-01");
  await dialog.getByLabel("Realisasi dokumen / bukti").fill("SK SPP 01/2026");
  await dialog.locator('input[type="file"]').setInputFiles(pdf);
  await dialog.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(page.locator(".toast")).toContainText("Catatan realisasi tersimpan.");
  await expect(dialog).toContainText("Menunggu verifikasi Asisten Pemerintahan dan Kesra (D04)");
  await expect(dialog).toContainText("bukti.pdf");
  await expect(dialog.getByRole("button", { name: "Verifikasi", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(detail).toContainText("Menunggu Asisten Pemerintahan dan Kesra (D04)");

  // Langkah per paket dicatat berulang; periode dan paketnya wajib diisi.
  await page.goto("/monev/pbj/kontrak");
  await stepRow(page, "Pengendalian Waktu Pekerjaan").getByRole("button", { name: "Catat realisasi" }).click();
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
    email: "pemeriksa@example.test", profile: { name: "Asisten Pemerintahan dan Kesra", role: "Pemeriksa D04", opdId: null }, data,
  });
  await signIn(page, "pemeriksa@example.test", "Dasbor Pemeriksa D04");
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
  await expect(dialog.getByRole("button", { name: "Laporkan kembali" })).toHaveCount(0);
  // PD mengirim ulang setelah memperbaiki catatan.
  data.instrument_records[0].status = "Dilaporkan";
  await page.reload();
  await dialog.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await expect(dialog).toContainText("Catatan ini selesai dan terkunci.");
  await expect(dialog.getByRole("button", { name: "Hapus" })).toHaveCount(0);
  await expect(dialog.getByText("Ubah atau hapus catatan")).toHaveCount(0);
  expect(saved.map((c) => c.record.status)).toEqual(["Dikembalikan", "Terverifikasi"]);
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
  const row = stepRow(page, "Standar Pelayanan Publik");
  const detail = await openStep(page, "Standar Pelayanan Publik");
  await page.getByRole("button", { name: "Ubah langkah Standar Pelayanan Publik" }).click();
  const form = page.getByRole("dialog", { name: "Ubah langkah D04.01.01" });
  // Frekuensi terkunci karena langkah ini sudah dicatat.
  await expect(form.getByLabel("Frekuensi")).toBeDisabled();
  await form.getByLabel("Bukti").fill("SK dan foto papan layanan");
  await expect(form.getByLabel("Pemeriksa")).toHaveValue("Asisten Pemerintahan dan Kesra (D04)");
  await form.getByLabel("Bulan tenggat").selectOption("Maret");
  await form.getByRole("button", { name: "Simpan langkah" }).click();
  await expect(page.locator(".toast")).toContainText("Isi bulan dan tanggal tenggat");
  await form.getByLabel("Tanggal tenggat").fill("31");
  await form.getByRole("button", { name: "Simpan langkah" }).click();
  await expect(form).toHaveCount(0);
  await expect(detail).toContainText("SK dan foto papan layanan");
  await expect(row).toContainText("31 Mar 2026");
  await expect(detail).toContainText("31 Mar 2026 · TA 2026");
  expect(saved[0]).toMatchObject({
    table: "instrument_steps", operation: "update",
    record: { evidence: "SK dan foto papan layanan", approver: "D04", dueMonth: 3, dueDay: 31, frequency: "tahunan" },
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
        scope: "daerah", author: "SEKDA", approver: "D01",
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
