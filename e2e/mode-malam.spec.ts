import { expect, test } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { mockSupabase, signIn, tables } from "./support/supabase-mock";

test("mode malam diganti dari ikon di samping notifikasi dan tetap tersimpan", async ({ page }) => {
  const email = "admin@example.test";
  const { errors, saved } = await mockSupabase(page, {
    email,
    profile: { name: "Administrator Sistem", role: "Admin KSKK", opdId: null },
    data: tables({ opd: organizations, activities: [seed.activities[0]] }),
  });
  await signIn(page, email);
  const html = page.locator("html");
  const topbar = page.locator(".topbar");
  const toDark = page.getByRole("button", { name: "Aktifkan mode malam" });
  const toLight = page.getByRole("button", { name: "Aktifkan mode terang" });
  await expect(topbar).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator('[aria-label="Pusat Notifikasi"] + button')).toHaveAccessibleName("Aktifkan mode malam");

  await toDark.click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(topbar).not.toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.reload();
  await expect(toLight).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "dark");

  // Cetakan tetap terang.
  await page.emulateMedia({ media: "print" });
  await expect(html).toHaveCSS("color-scheme", "light");
  await page.emulateMedia({ media: "screen" });

  // Semua ikon tetap muat di ponsel terkecil.
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole("button", { name: "Menu profil" })).toBeInViewport({ ratio: 1 });
  await expect(toLight).toBeInViewport({ ratio: 1 });

  await toLight.click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(topbar).toHaveCSS("background-color", "rgb(255, 255, 255)");
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
});
