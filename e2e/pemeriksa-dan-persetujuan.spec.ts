import { expect, test } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, signIn, tables } from "./support/supabase-mock";

const email = "kepala.bappeda@example.test";
const profile = { name: "Kepala Bapperida", role: "Kepala OPD", opdId: "bappeda", reviewDimensions: ["D01", "D09"] };
const record = {
  id: "rpjmd", stepId: "D01.01.01", year: "2026", opdId: "pupr", period: "", object: "", completedOn: "2026-12-02",
  document: "SK Tim RPJMD", note: "", status: "Dilaporkan", reviewNote: "", version: 1, created_at: "2026-12-02T03:00:00Z",
  history: [{ at: "2026-12-02T03:00:00Z", by: null, name: "Operator", role: "Operator OPD", from: null, to: "Dilaporkan", note: "" }],
};
const file = { id: "f1", name: "sk-tim.pdf", path: "instruments/rpjmd/f1", date: "2026-12-02", size: 2048, mime: "application/pdf", instrumentRecordId: "rpjmd" };
const dataFor = () => tables({
  opd: organizations,
  instrument_steps: [instrumentStep("D01.01.01", "Pembentukan Tim RPJMD"), instrumentStep("D01.02.01", "Persiapan Renstra PD")],
  instrument_records: [record, { ...record, id: "renstra", stepId: "D01.02.01", opdId: "kominfo", document: "SK Renstra", status: "Terverifikasi" }],
  evidence: [file],
  kskk_reports: [{ id: "lap", opdId: "pupr", period: "2026-11", status: "Dikirim", submittedAt: "2026-12-03T08:00:00Z", note: "",
    category: null, recommendation: "", version: 1, history: [] }],
});

test("Kepala Bapperida memakai satu akun untuk PD dan dua dimensi, dengan beberapa jenis grafik", async ({ page }) => {
  const { errors } = await mockSupabase(page, { email, profile, data: dataFor() });
  await signIn(page, email, "Dasbor Kepala Bapperida");
  await expect(page.getByRole("main")).not.toContainText(/Pemeriksa D0\d/);
  for (const name of ["Pengiriman data PD", "Kiriman per bulan", "Kiriman per kelompok instrumen", "Hasil pemeriksaan per PD"])
    await expect(page.getByRole("region", { name })).toBeVisible();
  await expect(page.getByRole("region", { name: "Kiriman per bulan" }).getByRole("listitem", { name: "Desember 2026: 2 kiriman" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sudah mengirim" }).getByRole("listitem")).toHaveText(["Dinas Kominfo", "Dinas PUPR"]);

  // Dari grafik langsung ke dokumen dan bukti PD itu.
  const evidence = page.getByRole("region", { name: "Dokumen dan bukti per PD" });
  await expect(evidence).not.toContainText("sk-tim.pdf");
  await page.getByRole("button", { name: /Dinas PUPR: 1 menunggu pemeriksaan/ }).click();
  await expect(evidence).toContainText("SK Tim RPJMD");
  await expect(evidence).toContainText("sk-tim.pdf");
  await evidence.getByLabel("Status pengiriman").selectOption("belum");
  await expect(evidence.getByText("Belum mengirim", { exact: true })).toHaveCount(organizations.length - 2 + 1); // termasuk pilihan saringan
  await expect(evidence).not.toContainText("Dinas PUPR");

  const duties = page.getByRole("navigation", { name: "Tugas akun" });
  await duties.getByRole("button", { name: /Pemeriksa Pelaporan/ }).click();
  await expect(page.getByText("Pemeriksa Pelaporan", { exact: true }).last()).toBeVisible();
  await expect(page.getByRole("region", { name: "Sudah mengirim" }).getByRole("listitem")).toHaveText(["Dinas PUPR"]);
  await page.reload();
  await expect(duties.getByRole("button", { name: /Pemeriksa Pelaporan/ })).toHaveAttribute("aria-pressed", "true");

  // Sebagai Kepala PD, data PD lain dari dimensi yang diperiksa tidak ikut tampil.
  await duties.getByRole("button", { name: "Kepala PD" }).click();
  await expect(page.locator(".dashboard-v2")).toHaveAttribute("data-role", "Kepala OPD");
  await page.goto("/monitoring");
  await expect(page).toHaveURL("/monitoring");
  await duties.getByRole("button", { name: /Pemeriksa Perencanaan/ }).click();
  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByRole("heading", { name: "Dasbor Kepala Bapperida" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("dasbor pemeriksa dan halaman persetujuan muat di layar ponsel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await mockSupabase(page, { email, profile, data: dataFor() });
  await signIn(page, email, "Dasbor Kepala Bapperida");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(await fits()).toBe(true);
  await page.goto("/persetujuan");
  await expect(page.getByRole("heading", { name: "Draf Persetujuan Dokumen", level: 1 })).toBeVisible();
  expect(await fits()).toBe(true);
  expect(errors).toEqual([]);
});

test("operator mengajukan draf ke Sekda dan Bupati, lalu Bupati menyetujui dari dasbornya", async ({ page, browser }) => {
  const data = dataFor();
  const operator = await mockSupabase(page, { email: "pupr@example.test", profile: { name: "Operator Dinas PUPR", role: "Operator OPD", opdId: "pupr" }, data });
  await signIn(page, "pupr@example.test");
  await page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Draf Persetujuan Dokumen" }).click();
  await page.getByRole("button", { name: "Buat draf" }).click();
  const form = page.getByRole("dialog", { name: "Buat draf dokumen" });
  await form.getByLabel("Judul dokumen").fill("Rancangan SK Tim Jalan");
  await form.getByRole("button", { name: "Ajukan persetujuan" }).click();
  await expect(form.getByRole("alert")).toHaveText("Pilih minimal satu pejabat yang menyetujui.");
  await form.getByLabel("Bupati").check();
  await form.getByLabel("Sekda").check();
  await expect(form).toContainText("Berurutan: Sekda → Bupati");
  await form.getByRole("button", { name: "Ajukan persetujuan" }).click();
  await expect(form.getByRole("alert")).toHaveText("Pilih berkas dokumen sebelum mengajukan.");
  await form.locator('input[type="file"]').setInputFiles({ name: "sk-jalan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await form.getByRole("button", { name: "Ajukan persetujuan" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(operator.saved.map((c) => [c.table, c.operation, c.record.status])).toEqual([
    ["approval_drafts", "insert", "Draf"], ["approval_drafts", "update", "Diajukan"],
  ]);
  expect(operator.saved[1].record).toMatchObject({ approvers: ["SEKDA", "BUPATI"], title: "Rancangan SK Tim Jalan" });
  await expect(page.getByRole("region", { name: "Daftar persetujuan" })).toContainText("Menunggu persetujuan");
  expect(operator.errors).toEqual([]);

  // Sekda sudah menyetujui; giliran Bupati.
  Object.assign(data.approval_drafts[0], { step: 1, opdId: "pupr" });
  const context = await browser.newContext();
  const leader = await context.newPage();
  const bupati = await mockSupabase(leader, { email: "bupati@example.test", profile: { name: "Bupati", role: "Pimpinan Daerah", opdId: null }, data });
  await signIn(leader, "bupati@example.test", "Dasbor Bupati");
  await leader.getByRole("button", { name: /Tinjau Rancangan SK Tim Jalan/ }).click();
  const review = leader.getByRole("dialog", { name: "Tinjau draf dokumen" });
  await expect(review).toContainText("sk-jalan.pdf");
  await review.getByRole("button", { name: "Kembalikan" }).click();
  await expect(review.getByRole("alert")).toHaveText("Tuliskan alasan pengembalian.");
  await review.getByRole("button", { name: "Setujui" }).click();
  await expect(leader.getByRole("dialog")).toHaveCount(0);
  expect(bupati.saved.at(-1)).toMatchObject({ table: "approval_drafts", record: { status: "Disetujui" } });
  await leader.goto("/persetujuan");
  await expect(leader.getByRole("button", { name: "Buat draf" })).toHaveCount(0);
  expect(bupati.errors).toEqual([]);
  await context.close();
});
