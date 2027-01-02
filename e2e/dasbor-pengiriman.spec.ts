import { expect, test } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, signIn, stage, stageDocument, tables } from "./support/supabase-mock";

const email = "pemeriksaan@example.test";
const sk = {
  id: "sk", year: "2027", checkCode: "L1.1", opdId: "pupr", reviewer: "D03",
  activity: "SK Pengelola Kegiatan", completedOn: "2027-01-11", result: "Tim ditetapkan",
  status: "Diajukan", reviewNote: "", history: [], version: 1,
};
const dataFor = () => {
  const data = tables({
    opd: organizations,
    apbd_entries: [
      sk, { ...sk, id: "ulang", status: "Terverifikasi" },
      { ...sk, id: "draf", opdId: "kesehatan", status: "Draf" },
      { ...sk, id: "lain", activity: "SK Pemeriksa lain", opdId: "pendidikan", reviewer: "D08" },
      { ...sk, id: "rencana", activity: "SK RKPD", checkCode: "P1.1", opdId: "kominfo", reviewer: "D01", status: "Dikembalikan" },
    ],
    evidence: [{ id: "file", name: "sk-pengelola.pdf", apbdEntryId: "sk", size: 100,
      path: "apbd/sk/file", mime: "application/pdf", date: "2027-01-11" }],
  });
  data.settings[0].year = "2027";
  return data;
};

test("Bupati dapat memilah PD menurut dimensi, tahun kerja, dan tahap APBD serta menetapkan SK", async ({ page }) => {
  const data = dataFor();
  data.stages = [stage("sk-tim", 1, "Penetapan SK Tim", { approver: "BUPATI", scope: "daerah", author: "BAPPEDA" })];
  data.stage_documents = [stageDocument("surat", "sk-tim", null, { title: "SK Tim RKPD", status: "Diajukan" })];
  data.evidence.push({ ...data.evidence[0], id: "surat-file", name: "sk-tim.pdf", apbdEntryId: null, documentId: "surat" });
  const { errors, saved } = await mockSupabase(page, { email, profile: { name: "Bupati", role: "Pimpinan Daerah", opdId: null }, data });
  await signIn(page, email, "Dasbor Bupati");
  const chart = page.getByRole("region", { name: "Pengiriman data PD" });
  const sent = chart.getByRole("region", { name: "Sudah mengirim" });
  const missing = chart.getByRole("region", { name: "Belum mengirim" });
  await expect(page.locator(".pd-updates, .dashboard-v2-metrics, .dashboard-v2-grid")).toHaveCount(0);
  await expect(sent.getByRole("listitem")).toHaveCount(3);
  await expect(missing.getByRole("listitem")).toHaveCount(organizations.length - 3);
  await expect(missing).toContainText("Dinas Kesehatan");
  await expect(sent).toContainText("Dinas Kominfo");
  await chart.getByLabel("Tahap APBD").selectOption("P1");
  await expect(sent.getByRole("listitem")).toHaveText(["Dinas Kominfo"]);
  await chart.getByLabel("Dimensi Monev").selectOption("D03");
  await expect(sent.getByRole("listitem")).toHaveText(["Dinas Pendidikan", "Dinas PUPR"]);
  await page.getByLabel("Tahun kerja", { exact: true }).selectOption("2026");
  await expect(sent.getByRole("listitem")).toHaveCount(0);
  await expect(chart.getByRole("img")).toHaveAccessibleName(/0 dari/);
  const queue = page.getByRole("region", { name: "Persetujuan dokumen" });
  await expect(queue.getByRole("button")).toHaveCount(1);
  await queue.getByRole("button", { name: /Tinjau SK Tim RKPD/ }).click();
  const doc = page.getByRole("dialog", { name: /Penetapan SK Tim/ });
  await expect(doc).toContainText("sk-tim.pdf");
  await doc.getByRole("button", { name: "Tetapkan" }).click();
  const confirm = page.getByRole("dialog", { name: "Tetapkan", exact: true });
  await confirm.getByLabel(/Nomor dokumen penetapan/).fill("SK 01/2027");
  await confirm.getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(queue).toContainText("Tidak ada dokumen");
  expect(saved).toMatchObject([{ table: "stage_documents", record: { status: "Ditetapkan", decreeNumber: "SK 01/2027" } }]);
  expect(errors).toEqual([]);
});

test("pemeriksa hanya menindaklanjuti bukti yang ditugaskan meski dua dimensi memantau kiriman", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors, saved } = await mockSupabase(page, { email, profile: { name: "Kabag PBJ", role: "Pemeriksa D03", opdId: null }, data: dataFor() });
  await signIn(page, email, "Dasbor Kabag PBJ");
  await expect(page.getByLabel("Dimensi Monev")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Sudah mengirim" }).getByRole("listitem")).toHaveText(["Dinas Pendidikan", "Dinas PUPR"]);
  await expect(page.getByLabel("Tahap APBD").locator('option[value="P1"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const queue = page.getByRole("region", { name: "Persetujuan dokumen" });
  await expect(queue.getByRole("button")).toHaveCount(1);
  await queue.getByRole("button", { name: /Tinjau SK Pengelola/ }).click();
  const dialog = page.getByRole("dialog", { name: /Periksa bukti/ });
  await expect(dialog).toContainText("sk-pengelola.pdf");
  await dialog.getByRole("button", { name: "Verifikasi bukti" }).click();
  await expect(queue).toContainText("Tidak ada dokumen");
  expect(saved).toMatchObject([{ id: "sk", table: "apbd_entries", record: { status: "Terverifikasi" } }]);
  expect(errors).toEqual([]);
});

test("pemeriksa bisa mengembalikan hasil akhir dengan alasan saat tahap sebelumnya belum lengkap", async ({ page }) => {
  const stepId = "D04.01.01";
  const data = tables({
    opd: organizations, instrument_steps: [instrumentStep(stepId, "Standar Pelayanan")],
    instrument_stages: [{ id: "awal", stepId, position: 1, final: false, name: "Penyusunan" },
      { id: "akhir", stepId, position: 2, final: true, name: "Pengesahan" }],
    instrument_stage_entries: [{ id: "spp", stepId, stageId: "akhir", opdId: "pupr", year: "2026",
      completedOn: "2026-01-02", document: "SK Pelayanan", object: "", status: "Dilaporkan", version: 1 }],
  });
  const { errors, saved } = await mockSupabase(page, { email, profile: { name: "Asisten", role: "Pemeriksa D04", opdId: null }, data });
  await signIn(page, email, "Dasbor Asisten Pemerintahan dan Kesra");
  await page.getByRole("button", { name: /Tinjau SK Pelayanan/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Verifikasi" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Kembalikan" })).toBeDisabled();
  await dialog.getByLabel("Alasan pengembalian").fill("Lengkapi penyusunan.");
  await dialog.getByRole("button", { name: "Kembalikan" }).click();
  await expect(page.getByRole("region", { name: "Persetujuan dokumen" })).toContainText("Tidak ada dokumen");
  expect(saved).toMatchObject([{ table: "instrument_stage_entries", record: { status: "Dikembalikan", reviewNote: "Lengkapi penyusunan." } }]);
  expect(errors).toEqual([]);
});

test("D09 tetap melihat PD yang pernah mengirim setelah laporan dikembalikan menjadi draf", async ({ page }) => {
  const data = tables({
    opd: organizations,
    kskk_reports: [{ id: "report", opdId: "pupr", period: "2026-10", status: "Dikirim", submittedAt: "2026-11-01T08:00:00Z",
      note: "", category: null, recommendation: "", version: 1, history: [] }],
  });
  const { errors, saved } = await mockSupabase(page, { email, profile: { name: "Kepala Bapperida", role: "Pemeriksa D09", opdId: null }, data });
  await signIn(page, email, "Dasbor Kepala Bapperida");
  await page.getByRole("button", { name: /Tinjau Laporan KSKK PD/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Rekomendasi/).fill("Perbaiki laporan.");
  await dialog.getByRole("button", { name: "Kembalikan ke PD" }).click();
  await expect(page.getByRole("region", { name: "Persetujuan dokumen" })).toContainText("Tidak ada dokumen");
  await expect(page.getByRole("region", { name: "Sudah mengirim" }).getByRole("listitem")).toHaveText(["Dinas PUPR"]);
  expect(saved).toMatchObject([{ table: "kskk_reports", record: { status: "Draf", recommendation: "Perbaiki laporan." } }]);
  expect(errors).toEqual([]);
});

test("Bupati membuka satu PD dari grafik batang untuk melihat dokumen P dan L yang sudah dan belum dikirim", async ({ page }) => {
  const { errors } = await mockSupabase(page, { email, profile: { name: "Bupati", role: "Pimpinan Daerah", opdId: null }, data: dataFor() });
  await signIn(page, email, "Dasbor Bupati");
  const chart = page.getByRole("region", { name: "Dokumen terkirim per PD" });
  await expect(chart.getByRole("button")).toHaveCount(organizations.length);
  await expect(chart.getByRole("button", { name: "Dinas Kesehatan, PPKB dan PPPA: 0 dari 31" })).toBeVisible(); // hanya draf
  await chart.getByRole("button", { name: "Dinas PUPR: 1 dari 31 dokumen terkirim" }).click();
  const dialog = page.getByRole("dialog", { name: "Dinas PUPR" });
  const sent = dialog.getByRole("region", { name: "Sudah dikirim" });
  const missing = dialog.getByRole("region", { name: "Belum dikirim" });
  await expect(dialog.getByRole("button", { name: /^[PL][1-6] / })).toHaveCount(12);
  await expect(sent).toContainText("1 dokumen");
  await expect(sent.getByRole("button", { name: "Lihat bukti" })).toHaveCount(2); // dua subkegiatan pada satu titik
  await expect(missing).toContainText("30 dokumen");
  await dialog.getByRole("button", { name: /^L1 .*: 1 dari 2/ }).click();
  await expect(missing.getByRole("listitem")).toHaveCount(1);
  await expect(missing).toContainText("Pengumuman RUP di SiRUP");
  await sent.getByRole("button", { name: "Lihat bukti" }).first().click();
  const proof = page.getByRole("dialog", { name: /Rincian subkegiatan/ });
  await expect(proof).toContainText("sk-pengelola.pdf");
  await expect(proof.getByRole("button", { name: "Verifikasi bukti" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "Tampilkan semua tahap" }).click();
  await expect(missing).toContainText("30 dokumen");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Saringan di atas grafik berlaku juga untuk batang per PD.
  await page.getByLabel("Tahap APBD").selectOption("P1");
  await expect(chart.getByRole("button", { name: "Dinas Kominfo: 1 dari 2" })).toBeVisible();
  await page.getByLabel("Dimensi Monev").selectOption("D04");
  await expect(chart).toContainText("Dimensi ini tidak memantau dokumen P1–P6 dan L1–L6.");
  await page.getByLabel("Tahun kerja", { exact: true }).selectOption("2026");
  await expect(chart).toContainText("hanya tersedia untuk tahun kerja 2027");
  expect(errors).toEqual([]);
});

test("pemeriksa hanya menghitung dokumen dimensinya dan memeriksa bukti dari rincian PD di ponsel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors, saved } = await mockSupabase(page, { email, profile: { name: "Kabag PBJ", role: "Pemeriksa D03", opdId: null }, data: dataFor() });
  await signIn(page, email, "Dasbor Kabag PBJ");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const chart = page.getByRole("region", { name: "Dokumen terkirim per PD" });
  await expect(chart.getByRole("button")).toHaveCount(organizations.length);
  await chart.getByRole("button", { name: "Dinas PUPR: 1 dari 8 dokumen terkirim" }).click();
  const dialog = page.getByRole("dialog", { name: "Dinas PUPR" });
  await expect(dialog.getByRole("region", { name: "Perencanaan APBD 2028" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /^L[1-6] / })).toHaveCount(4);
  expect(await fits()).toBe(true);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole("button", { name: "Periksa bukti" }).click();
  await page.getByRole("dialog", { name: /Periksa bukti/ }).getByRole("button", { name: "Verifikasi bukti" }).click();
  await expect(dialog.getByRole("button", { name: "Periksa bukti" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Lihat bukti" })).toHaveCount(2);
  expect(saved).toMatchObject([{ id: "sk", table: "apbd_entries", record: { status: "Terverifikasi" } }]);
  expect(errors).toEqual([]);
});
