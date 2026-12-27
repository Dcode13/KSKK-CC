import { expect, test, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { mockSupabase, signIn, tables } from "./support/supabase-mock";

async function openDashboard(page: Page) {
  const email = "admin@example.test";
  const mock = await mockSupabase(page, {
    email,
    profile: { name: "Administrator Sistem", role: "Admin KSKK", opdId: null },
    data: tables({ opd: organizations, activities: [seed.activities[0]] }),
  });
  await signIn(page, email);
  return mock;
}

test("formulir masuk langsung terlihat di ponsel", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "MASUK", exact: true })).toBeInViewport({ ratio: 1 });
});

test("ringkasan kinerja, pencarian global dan tautan kotak masuk", async ({ page }) => {
  const { errors, saved } = await openDashboard(page);
  const score = page.getByRole("button", { name: /^Nilai KSKK/ });
  await score.click();
  const dialog = page.getByRole("dialog", { name: "Nilai KSKK" });
  await expect(dialog.getByText(/× bobot/)).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(score).toBeFocused();
  await page.keyboard.press("Control+k");
  const search = page.getByLabel("Pencarian global");
  await expect(search).toBeFocused();
  await search.fill(seed.activities[0].name);
  await expect(page.locator(".search-results")).toContainText(seed.activities[0].code);
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await page.locator(".dashboard-v2-actions a").first().click();
  await expect(page).toHaveURL("/kotak-masuk");
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
});

test("navigasi ponsel, pencarian submenu, dan kartu daftar kegiatan", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const { errors, saved } = await openDashboard(page);
  const bar = page.getByRole("navigation", { name: "Navigasi cepat" });
  await expect(bar).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navigasi utama" })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", { name: "Buka pencarian" }).click();
  await expect(page.getByLabel("Pencarian global")).toBeFocused();
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Menu utama" });
  await drawer.getByLabel("Cari menu").fill("dokumen perencanaan");
  await drawer.getByRole("link", { name: /Dokumen Perencanaan/ }).click();
  await expect(page).toHaveURL("/perencanaan?section=dokumen-perencanaan");
  await expect(drawer).toBeHidden();
  await bar.getByRole("link", { name: "Dasbor" }).click();
  await expect(page).toHaveURL("/dashboard");
  await page.goto("/monitoring");
  const table = page.locator(".record-cards .table-scroll");
  await expect(table).toBeVisible();
  expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await table.getByRole("button", { name: "Detail" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("pintasan dan pencarian menu pemeriksa terbatas pada pekerjaannya", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = "pbj@example.test";
  const { errors } = await mockSupabase(page, {
    email, profile: { name: "Kabag PBJ", role: "Pemeriksa D03", opdId: null },
    data: tables({ opd: organizations }),
  });
  await signIn(page, email, "Persiapan Administrasi Kegiatan");
  const bar = page.getByRole("navigation", { name: "Navigasi cepat" });
  await expect(bar.getByRole("link")).toHaveText(["Instrumen", /Kotak masuk/, "Unggahan", "Penilaian"]);
  await bar.getByRole("button", { name: "Menu" }).click();
  const search = page.getByLabel("Cari menu");
  await search.fill("pengaturan");
  await expect(page.getByText("Menu tidak ditemukan")).toBeVisible();
  await search.fill("persiapan pengadaan");
  await expect(page.locator(".menu-matches a")).toHaveAttribute("href", "/monev/pbj/persiapan");
  await page.getByRole("button", { name: "Tutup navigasi" }).click();
  await expect(bar.getByRole("button", { name: "Menu" })).toBeFocused();
  await bar.getByRole("link", { name: "Unggahan" }).click();
  await expect(page).toHaveURL("/kotak-masuk?tab=unggahan");
  expect(errors).toEqual([]);
});

test("administrator sees actual SOTK assignments, including unfilled positions and inactive users", async ({ page }) => {
  const email = "admin@example.test";
  const { saved, errors } = await mockSupabase(page, {
    email,
    profile: { name: "Administrator Sistem", role: "Admin KSKK", opdId: null },
    data: tables({
      opd: organizations,
      profiles: [
        { id: "1", name: "Kepala BPBD", role: "Kepala OPD", opdId: "bpbd", active: true },
        { id: "2", name: "Petugas BPBD", role: "Operator OPD", opdId: "bpbd", active: false },
        { id: "3", name: "Operator Setda", role: "Operator OPD", opdId: "setda", active: true },
      ],
    }),
  });
  await signIn(page, email);
  await page.goto("/opd?section=master-opd");
  const rows = page.getByRole("table").locator("tbody tr");
  await expect(rows).toHaveCount(22);
  await expect(rows.first()).toContainText("Sekretariat Daerah");
  await expect(rows.first()).toContainText("Operator Setda");
  await expect(rows.last().locator("td")).toHaveText([
    "22", "Badan Penanggulangan Bencana Daerah", "A", "Kepala BPBD", "Belum ditugaskan",
  ]);
  await page.getByLabel("Cari Data Induk Perangkat Daerah").fill("perikanan");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Dinas Lingkungan Hidup, Perikanan dan Perhubungan");

  await page.goto("/pengaturan?section=role-hak-akses");
  await expect(rows.filter({ hasText: "Operator PD / Tim Penyusun Renja" }).locator("td").nth(1)).toHaveText("1");
  await page.goto("/pengaturan?section=user-management");
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: "Petugas BPBD" })).toContainText("Nonaktif");
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});
