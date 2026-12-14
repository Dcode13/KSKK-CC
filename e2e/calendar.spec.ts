import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, renjaStages, signIn, stageDocument, tables } from "./support/supabase-mock";

const account = {
  email: "pupr@example.test",
  profile: { name: "Operator PUPR", role: "Operator OPD", opdId: "pupr" },
};
const calendarData = () => tables({
  opd: organizations.filter((o) => o.id === "pupr"),
  stages: renjaStages,
  stage_documents: [stageDocument("se-2027", "se-renja", null)],
});

test("the header calendar handles leap years, year boundaries, and today in WITA", async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date("2026-12-31T16:30:00Z"));
  const { saved, errors } = await mockSupabase(page, { ...account, data: calendarData() });
  await signIn(page, account.email);
  const trigger = page.getByRole("button", { name: "Buka kalender, tahun anggaran 2026" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Kalender", exact: true });
  await expect(dialog).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await dialog.getByLabel("Tahun kalender").selectOption("2028");
  await dialog.getByLabel("Bulan kalender").selectOption({ label: "Februari" });
  await expect(dialog.getByRole("table", { name: "Februari 2028" }).locator("time")).toHaveCount(29);
  await expect(dialog.locator("tbody tr").first().locator("td").nth(1)).toHaveText("1");
  await dialog.getByLabel("Tahun kalender").selectOption("2027");
  await expect(dialog.locator("time")).toHaveCount(28);
  await dialog.getByLabel("Bulan kalender").selectOption({ label: "Desember" });
  await dialog.getByRole("button", { name: "Bulan berikutnya" }).click();
  await expect(dialog.getByRole("table", { name: "Januari 2028" })).toBeVisible();
  await dialog.getByRole("button", { name: "Bulan sebelumnya" }).click();
  await expect(dialog.getByRole("table", { name: "Desember 2027" })).toBeVisible();
  await dialog.getByRole("button", { name: "Hari ini" }).click();
  await expect(dialog.getByRole("table", { name: "Januari 2027" })).toBeVisible();
  await expect(dialog.locator('[aria-current="date"]')).toHaveAttribute("datetime", "2027-01-01");
  await page.screenshot({ path: testInfo.outputPath("calendar-desktop.png") });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole("link", { name: "Lihat tahapan 2027" }).click();
  await expect(page).toHaveURL(/\/kalender\?workYear=2027$/);
  await expect(page.getByLabel("Tahun Kerja", { exact: true })).toHaveValue("2027");
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("calendar years update deadlines and document cycles without changing the active year or OPD scope", async ({ page }) => {
  const data = calendarData();
  const { saved, errors } = await mockSupabase(page, { ...account, data });
  await signIn(page, account.email);
  await page.goto("/kalender");
  const year = page.getByLabel("Tahun Kerja", { exact: true });
  const letter = page.getByRole("row", { name: /^2\.5 Bab II SE Bupati Penyusunan Renja PD/ });
  await expect(year).toBeEnabled();
  await expect(year).toHaveValue("2026");
  await expect(letter).toContainText("1 Feb 2026");
  await expect(letter).toContainText("Siklus TA 2027");
  await expect(letter).toContainText("Ditetapkan");
  await year.selectOption("2027");
  await expect(page).toHaveURL(/workYear=2027/);
  await expect(letter).toContainText("1 Feb 2027");
  await expect(letter).toContainText("Siklus TA 2028");
  await expect(letter).not.toContainText("Ditetapkan");
  await page.reload();
  await expect(year).toHaveValue("2027");
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toHaveValue("pupr");
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toBeDisabled();
  await letter.getByRole("button", { name: "Detail", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "SE Bupati Penyusunan Renja PD · Kabupaten · TA 2028" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Parameter year lama tetap menunjuk siklus dokumen, terpisah dari tahun kalender.
  await page.goto("/kalender?stage=se-renja&year=2027");
  await expect(year).toHaveValue("2026");
  await expect(page.getByRole("dialog", { name: "SE Bupati Penyusunan Renja PD · Kabupaten · TA 2027" })).toBeVisible();
  await page.goto("/kalender?workYear=tidak-valid");
  await expect(year).toHaveValue("2026");
  expect(data.settings[0].year).toBe("2026");
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("the calendar opens and closes on a narrow phone screen", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { errors } = await mockSupabase(page, { ...account, data: calendarData() });
  await signIn(page, account.email);
  const trigger = page.getByRole("button", { name: /Buka kalender/ });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Kalender", exact: true });
  await dialog.getByLabel("Tahun kalender").selectOption("2029");
  await expect(dialog.getByRole("link", { name: "Lihat tahapan 2029" })).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(page.locator(".splash")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("calendar-mobile.png") });
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  expect(errors).toEqual([]);
});
