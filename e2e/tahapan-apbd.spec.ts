import { expect, test } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, signIn, tables, type Row } from "./support/supabase-mock";

const email = "pd@example.test";
const opd = organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id));
const file = { name: "sk.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 SK") };

test("PD mengisi P1, mengirim bukti, dan memantau pemeriksaan dari langkah RKPD", async ({ page }) => {
  const data = tables({ opd });
  data.settings[0].year = "2027";
  const profile: Row = { name: "Kepala", role: "Kepala OPD", opdId: "pupr" };
  const { errors, saved } = await mockSupabase(page, { email, profile, data });
  await signIn(page, email);
  const menu = page.getByRole("navigation", { name: "Navigasi utama" });
  await menu.getByRole("link", { name: "Tahapan Perencanaan" }).click();
  const phases = page.getByRole("navigation", { name: "Siklus APBD" });
  await expect(phases.locator("b")).toHaveText(["P1","P2","P3","P4","P5","P6"]);
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toBeDisabled();
  const point = page.locator('[id="titik-P1.1"]');
  await point.getByRole("button", { name: "Isi subkegiatan" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Pemeriksa")).toHaveValue("D01");
  await dialog.getByLabel("Nama subkegiatan").fill("Orientasi teknis RKPD");
  await dialog.getByLabel("Tanggal kegiatan").fill("2027-01-12");
  await dialog.getByLabel("Indikator dan capaian").fill("22 PD hadir");
  await dialog.getByRole("button", { name: "Kirim bukti" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Pilih bukti");
  await dialog.getByLabel("Unggah bukti kegiatan").setInputFiles(file);
  await dialog.getByRole("button", { name: "Kirim bukti" }).click();
  await expect(point).toContainText("Diajukan");
  await expect(dialog).toHaveCount(0);
  expect(saved.map((c) => [c.table, c.record.status])).toEqual([["apbd_entries","Draf"],["apbd_entries","Diajukan"]]);
  expect(data.evidence[0].apbdEntryId).toEqual(data.apbd_entries[0].id);
  expect(data.apbd_entries[0]).toMatchObject({ opdId: "pupr", checkCode: "P1.1", reviewer: "D01", year: "2027" });
  await point.getByRole("link", { name: /D01.03.01/ }).click();
  await expect(page).toHaveURL(/monev\/perencanaan-data\/rkpd\?apbd=P1.1.*opd=pupr/);
  const check = page.locator('[id="pantau-D01.03.01-P1.1"]');
  await expect(check).toContainText("Orientasi teknis RKPD");
  await check.getByRole("button", { name: "Lihat bukti" }).click();
  await expect(dialog).toContainText("sk.pdf");
  await expect(dialog.getByRole("button", { name: "Verifikasi bukti" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await check.getByRole("link", { name: "Buka tahapan P1" }).click();
  await expect(point).toContainText("Diajukan");

  Object.assign(profile, { role: "Pemeriksa D01", opdId: null, name: "Pemeriksa" });
  await page.goto("/kotak-masuk");
  await page.locator(".inbox-item").filter({ hasText: "Orientasi teknis RKPD" }).click();
  await check.getByRole("button", { name: "Periksa bukti" }).click();
  await expect(dialog).toContainText("22 PD hadir");
  await dialog.getByRole("button", { name: "Kembalikan" }).click();
  await expect(dialog.getByRole("alert")).toContainText("alasan");
  await dialog.getByLabel("Catatan pemeriksaan").fill("Sesuai");
  await dialog.getByRole("button", { name: "Verifikasi bukti" }).click();
  await expect(check).toContainText("Terverifikasi");
  await expect(check).toContainText("Sesuai");
  expect(errors).toEqual([]);
});

test("Operator memilih pemeriksa terkait, menyimpan draf L1 dan melanjutkan lewat ponsel", async ({ page }) => {
  const data = tables({ opd });
  const { errors } = await mockSupabase(page, { email, profile: { name: "Operator", role: "Operator OPD", opdId: "pendidikan" }, data });
  await signIn(page, email);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tahapan-pelaksanaan?opd=pupr");
  const phases = page.getByRole("navigation", { name: "Siklus APBD" });
  await expect(phases.locator("b")).toHaveText(["L1","L2","L3","L4","L5","L6"]);
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toHaveValue("pendidikan");
  await phases.getByRole("link", { name: /L6/ }).click();
  await expect(page.locator(".apbd-content")).toContainText("10–20 Des 2027");
  await phases.getByRole("link", { name: /L1/ }).click();
  const point = page.locator('[id="titik-L1.1"]');
  await expect(point).toBeVisible();
  await point.getByRole("button", { name: "Isi subkegiatan" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("select option")).toHaveText(["Kabag PBJ · Pengadaan Barang dan Jasa", "Inspektur Daerah · Optimalisasi APIP pada Pencegahan"]);
  await dialog.getByLabel("Pemeriksa").selectOption("D08");
  await dialog.getByLabel("Tanggal kegiatan").fill("2027-01-10");
  await dialog.getByLabel("Indikator dan capaian").fill("SK ditandatangani");
  await dialog.getByRole("button", { name: "Simpan draf" }).click();
  await expect(point).toContainText("Draf");
  await page.reload();
  await point.getByRole("button", { name: "Lanjutkan" }).click();
  await dialog.getByLabel("Unggah bukti kegiatan").setInputFiles(file);
  await expect(dialog).toContainText("sk.pdf");
  await dialog.getByRole("button", { name: "Kirim bukti" }).click();
  await expect(point).toContainText("Diajukan");
  await point.getByRole("link", { name: /D08.02.12/ }).click();
  await expect(page.locator(".apbd-checks")).toContainText("Inspektur Daerah");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});

test("unggahan gagal tetap berupa draf, percobaan berikutnya mengirim satu berkas", async ({ page }) => {
  const data = tables({ opd });
  const { errors } = await mockSupabase(page, { email, profile: { name: "Operator", role: "Operator OPD", opdId: "pupr" }, data });
  await page.route("**/storage/v1/object/kskk-evidence/apbd/**", (route) =>
    route.fulfill({ status: 400, json: { message: "Gagal mengunggah" } }), { times: 1 });
  await page.route("**/rest/v1/evidence?*", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    data.evidence.splice(0);
    return route.fulfill({ status: 204 });
  });
  await signIn(page, email);
  await page.goto("/tahapan-perencanaan?tahap=P5");
  const point = page.locator('[id="titik-P5.2"]');
  await point.getByRole("button", { name: "Isi subkegiatan" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tanggal kegiatan").fill("2027-10-02");
  await dialog.getByLabel("Indikator dan capaian").fill("Dokumen diajukan");
  await dialog.getByLabel("Unggah bukti kegiatan").setInputFiles(file);
  await dialog.getByRole("button", { name: "Kirim bukti" }).click();
  await expect(dialog.getByRole("alert")).toContainText("belum berhasil");
  expect(data.apbd_entries[0].status).toBe("Draf");
  await dialog.getByLabel("Unggah bukti kegiatan").setInputFiles({ ...file, name: "baru.pdf" });
  await expect(dialog).toContainText("baru.pdf");
  await dialog.getByRole("button", { name: "Kirim bukti" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(point).toContainText("Diajukan");
  expect(data.evidence.map((row) => row.name)).toEqual(["baru.pdf"]);
  expect(data.apbd_entries).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("pemantau lintas PD melihat status, pemeriksa, dan daftar PD yang belum mengirim", async ({ page }) => {
  const data = tables({ opd, apbd_entries: [{
    id: "p1", year: "2027", checkCode: "P1.1", opdId: "pupr", reviewer: "D01",
    activity: "Pembentukan tim", completedOn: "2027-01-03", result: "Selesai",
    status: "Terverifikasi", reviewNote: "Lengkap",
    history: [{ name: "Pemeriksa contoh", to: "Terverifikasi", role: "Pemeriksa D01", at: "2027-01-12T08:00:00Z" }],
  }] });
  const { errors } = await mockSupabase(page, { email, profile: { name: "Pemantau", role: "Bappeda", opdId: null }, data });
  await signIn(page, email);
  await page.goto("/tahapan-perencanaan");
  await expect(page.locator(".apbd-overview")).toContainText("1/2 PD");
  await expect(page.getByRole("button", { name: "Isi subkegiatan" })).toHaveCount(0);
  await page.locator('[id="titik-P1.1"]').getByRole("link", { name: /D01.03.01/ }).click();
  const check = page.locator('[id="pantau-D01.03.01-P1.1"]');
  await expect(check).toContainText("Pemeriksa contoh");
  await check.getByText("1 PD belum mengirim bukti").click();
  await expect(check).toContainText("Dinas Pendidikan");
  await page.getByLabel("Perangkat Daerah", { exact: true }).selectOption("pendidikan");
  await expect(check).not.toContainText("Pembentukan tim");
  await expect(check).toContainText("Belum ada subkegiatan");
  expect(errors).toEqual([]);
});

test("pemeriksaan bukti tetap tersedia saat langkah resmi dinonaktifkan", async ({ page }) => {
  const data = tables({ opd, instrument_steps: [{ id: "D08.02.12", active: false }], apbd_entries: [{
    id: "sk", year: "2027", checkCode: "L1.1", opdId: "pupr", reviewer: "D08",
    activity: "Bukti pengesahan DPA", completedOn: "2027-01-12", result: "Selesai",
    status: "Diajukan", reviewNote: "", history: [],
  }] });
  const { errors } = await mockSupabase(page, { email, profile: { name: "Inspektur", role: "Pemeriksa D08", opdId: null }, data });
  await signIn(page, email, "Dasbor Inspektur Daerah");
  await page.goto("/kotak-masuk");
  await page.locator(".inbox-item").filter({ hasText: "Bukti pengesahan DPA" }).click();
  const point = page.locator('[id="pantau-D08.02.12-L1.1"]');
  await expect(point).toContainText("dinonaktifkan");
  await expect(point.getByRole("button", { name: "Periksa bukti" })).toBeVisible();
  expect(errors).toEqual([]);
});
