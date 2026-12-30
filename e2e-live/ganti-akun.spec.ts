import { expect, test } from "@playwright/test";
import type { KskkReport } from "../src/lib/supabase/types";

test("Bupati melihat laporan yang sama setelah beralih dari Kominfo", async ({ page }) => {
  const reports = () => page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/rest/v1/kskk_reports" &&
      response.request().method() === "GET" && response.ok();
  }).then(async (response) => (await response.json()) as KskkReport[]);

  await page.goto("/login");
  const quick = page.getByRole("combobox", { name: "Login cepat" });
  await expect(quick.locator("optgroup option")).toHaveCount(53);
  await expect(quick.locator('optgroup[label="Pemeriksa Instrumen Monev"] option')).toHaveCount(7);
  await expect(quick.locator('optgroup[label="Kepala perangkat daerah lainnya"] option')).toHaveCount(18);
  await expect(quick.locator('optgroup[label="Operator perangkat daerah"] option')).toHaveCount(22);
  await expect(quick.getByRole("option", { name: /Tim Pengendali/ })).toHaveCount(0);
  await quick.selectOption("kominfo");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("kominfo@gmail.com");
  const operatorReports = reports();
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.locator(".dashboard-v2")).toHaveAttribute("data-role", "Operator OPD");
  const own = (await operatorReports).filter((r) => r.opdId === "kominfo");
  expect(own.length, "Perlu laporan Kominfo yang sudah ada di Supabase").toBeGreaterThan(0);

  const leaderReports = reports();
  await page.locator(".sidebar-bottom").getByRole("combobox", { name: "Ganti akun demo" }).selectOption("bupati");
  await expect(page.locator(".dashboard-v2")).toHaveAttribute("data-role", "Pimpinan Daerah");
  const visible = await leaderReports;
  for (const source of own) {
    const target = visible.find((r) => r.id === source.id);
    // Bandingkan tanpa mencetak catatan pada log pengujian.
    expect(target?.version === source.version && target?.note === source.note &&
      target?.status === source.status && target?.period === source.period).toBe(true);
  }

  const latest = own.sort((a, b) => Date.parse(b.updated_at!) - Date.parse(a.updated_at!))[0];
  await expect(page.getByRole("region", { name: "Pengiriman data PD" })).toBeVisible();
  await expect(page.locator(".pd-updates")).toHaveCount(0);
  await page.goto("/evaluasi?" + new URLSearchParams({
    tab: "laporan", period: latest.period, opd: latest.opdId, report: latest.id,
  }));
  const dialog = page.getByRole("dialog", { name: /Laporan KSKK PD · Dinas Kominfo/ });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("Periode", { exact: true })).toHaveValue(latest.period);
  await expect(dialog.locator(".document-status")).toContainText(latest.status);
  if (latest.note) expect((await dialog.textContent())?.includes(latest.note)).toBe(true);
  await page.keyboard.press("Escape");
  await page.locator(".sidebar-bottom .logout").click();
  await page.getByRole("dialog").getByRole("button", { name: "Keluar", exact: true }).click();
  await expect(page).toHaveURL("/login");
});

test("akun SOTK baru hanya memuat perangkat daerah yang ditugaskan", async ({ page }) => {
  const visibleUnits = () => page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/rest/v1/opd" &&
    response.request().method() === "GET" && response.ok(),
  ).then(async (response) => (await response.json() as { id: string }[]).map((o) => o.id));

  await page.goto("/login");
  await page.getByRole("combobox", { name: "Login cepat" }).selectOption("kepala.setwan");
  const kepala = visibleUnits();
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.locator(".dashboard-v2")).toHaveAttribute("data-role", "Kepala OPD");
  expect(await kepala).toEqual(["setwan"]);

  const operator = visibleUnits();
  await page.locator(".sidebar-bottom").getByRole("combobox", { name: "Ganti akun demo" }).selectOption("bpbd");
  await expect(page.locator(".dashboard-v2")).toHaveAttribute("data-role", "Operator OPD");
  expect(await operator).toEqual(["bpbd"]);
});
