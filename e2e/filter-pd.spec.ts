import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { instrumentStep, mockSupabase, signIn, tables, openStep } from "./support/supabase-mock";

const opd = organizations.filter((o) => ["kominfo", "pupr"].includes(o.id));
const data = () => tables({
  opd,
  activities: opd.map(({ id }) => ({
    ...seed.activities[0], id, opdId: id, name: "Kegiatan " + id, year: "2026",
    physical: id === "pupr" ? 100 : 10, financial: 50,
  })),
  section_rows: opd.map(({ id, short }) => ({
    id, module: "monitoring", section: "evaluasi-opd", opdId: id, unit: short,
    description: "Evaluasi " + id, status: "Terverifikasi", code: id, period: "2026", value: "80%",
  })),
  instrument_steps: [instrumentStep("D04.01.01", "Standar Pelayanan Publik")],
  instrument_records: [{
    id: "spp", stepId: "D04.01.01", year: "2026", opdId: "pupr", period: "", object: "",
    status: "Terverifikasi", completedOn: "2026-02-01", document: "SK PUPR", history: [],
  }],
});

test("pilihan Kominfo mengikuti menu, ekspor dan rekap sampai PD diganti", async ({ page }) => {
  const email = "admin@example.test";
  const { errors } = await mockSupabase(page, {
    email, profile: { name: "Admin", role: "Admin KSKK", opdId: null }, data: data(),
  });
  await signIn(page, email);
  await page.goto("/monitoring");
  const table = page.getByRole("table").first();
  await page.getByLabel("OPD", { exact: true }).selectOption("kominfo");
  await expect(table).toContainText("Kegiatan kominfo");
  await expect(table).not.toContainText("Kegiatan pupr");

  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await nav.getByRole("link", { name: "Pemantauan & Evaluasi" }).click();
  await page.getByRole("navigation", { name: "Halaman Pemantauan & Evaluasi" })
    .getByRole("link", { name: "Evaluasi OPD" }).click();
  const filter = page.getByLabel("Perangkat Daerah", { exact: true });
  await expect(filter).toHaveValue("kominfo");
  await expect(table).toContainText("Evaluasi kominfo");
  await expect(table).not.toContainText("Dinas PUPR");
  await expect(page.locator(".kpi strong").first()).toHaveText("1");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Ekspor CSV" }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain("Dinas Kominfo");
  expect(csv).not.toContain("Dinas PUPR");

  await nav.getByRole("link", { name: "Evaluasi & Penghargaan" }).click();
  // Evaluasi memakai tab di halamannya sendiri, tanpa tab tambahan dari menu.
  await expect(page.locator(".page-tabs")).toHaveCount(0);
  await expect(filter).toHaveValue("kominfo");
  await expect(table).toContainText("Dinas Kominfo");
  await expect(table).not.toContainText("Dinas PUPR");
  await page.getByRole("tab", { name: "Evaluasi & Peringkat" }).click();
  await expect(table.locator(".rank")).toHaveText("2");
  await page.getByRole("tab", { name: "Tren KSKK" }).click();
  await expect(page.getByRole("heading", { name: /Tren Nilai KSKK/ })).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("tab", { name: "Rekap Instrumen Monev" }).click();
  await expect(page.getByLabel("Unit yang dinilai")).toHaveValue("kominfo");

  await page.goto("/monev/pelayanan-publik/transparansi");
  await expect(filter).toHaveValue("kominfo");
  const step = await openStep(page, "Standar Pelayanan Publik");
  await expect(step).not.toContainText("Terverifikasi");
  await filter.selectOption("pupr");
  await expect(step).toContainText("Terverifikasi");
  await page.reload();
  await expect(filter).toHaveValue("pupr");
  await page.goto("/evaluasi?tab=laporan");
  await expect(table).toContainText("Dinas PUPR");
  await expect(table).not.toContainText("Dinas Kominfo");
  await filter.selectOption("");
  await expect(table).toContainText("Dinas Kominfo");
  await page.goto("/evaluasi?tab=rekap");
  await page.getByRole("button", { name: "Buka rekap Dinas Kominfo" }).click();
  await expect(page.getByLabel("Unit yang dinilai")).toHaveValue("kominfo");
  await page.getByRole("tab", { name: "Laporan KSKK PD" }).click();
  await expect(filter).toHaveValue("kominfo");
  await expect(table).not.toContainText("Dinas PUPR");
  expect(errors).toEqual([]);
});

test("akun PD tetap terkunci meski tautan meminta PD lain", async ({ page }) => {
  const email = "kominfo@example.test";
  const { errors } = await mockSupabase(page, {
    email, profile: { name: "Operator Kominfo", role: "Operator OPD", opdId: "kominfo" }, data: data(),
  });
  await signIn(page, email);
  for (const path of ["/monitoring?opd=pupr", "/evaluasi?tab=laporan&opd=pupr", "/monitoring?section=evaluasi-opd&opd=pupr"]) {
    await page.goto(path);
    const select = page.getByRole("combobox", { name: /^(OPD|Perangkat Daerah)$/ });
    await expect(select).toBeDisabled();
    await expect(select).toHaveValue("kominfo");
    await expect(select.locator("option")).toHaveCount(1);
    await expect(page.getByRole("table")).toContainText("Dinas Kominfo");
    await expect(page.getByRole("table")).not.toContainText("Dinas PUPR");
  }
  expect(errors).toEqual([]);
});

test("membuka unggahan Kominfo membatasi antrean pemeriksa dan penilaian", async ({ page }) => {
  const email = "pemeriksa@example.test";
  const rows = data();
  rows.instrument_records = opd.map(({ id, short }) => ({
    ...rows.instrument_records[0], id, opdId: id, document: "SK " + short, status: "Dilaporkan",
  }));
  rows.evidence = opd.map(({ id }) => ({
    id, name: id + ".pdf", path: "instruments/" + id, size: 100,
    instrumentRecordId: id, date: "2026-02-02", mime: "application/pdf",
  }));
  const { errors } = await mockSupabase(page, {
    email, profile: { name: "Pemeriksa", role: "Pemeriksa D04", opdId: null }, data: rows,
  });
  await signIn(page, email, "Dasbor Asisten Pemerintahan dan Kesra");
  await page.getByRole("link", { name: "Unggahan PD" }).click();
  const uploads = page.locator(".pd-uploads");
  await uploads.locator("summary").filter({ hasText: "Dinas Kominfo" }).click();
  await expect(uploads.getByText("kominfo.pdf")).toBeVisible();
  await expect(uploads).not.toContainText("Dinas PUPR");
  await page.getByRole("link", { name: "Menunggu pemeriksaan" }).click();
  await expect(page.locator(".inbox-list")).toContainText("1 catatan menunggu pemeriksaan");
  await page.getByRole("link", { name: "Standar Pelayanan Publik" }).click();
  await expect(page.getByRole("dialog")).toContainText("SK Dinas Kominfo");
  await expect(page.getByRole("dialog")).not.toContainText("PUPR");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Penilaian dimensi" }).click();
  await expect(page.getByLabel("Unit yang dinilai")).toHaveValue("kominfo");
  expect(errors).toEqual([]);
});
