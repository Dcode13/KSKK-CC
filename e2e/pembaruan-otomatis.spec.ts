import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, renjaStages, signIn, stageDocument, tables } from "./support/supabase-mock";

// Perubahan dari akun lain tampil tanpa memuat ulang halaman. Realtime tidak tersedia pada mock,
// sehingga yang diuji adalah cadangannya: pemuatan berkala dan pemuatan saat tab kembali aktif.
test("pages refresh on their own: the Bupati sees Bappeda's submission without reloading", async ({ page }) => {
  await page.clock.install();
  const data = tables({
    opd: organizations.filter((o) => o.id === "pupr"),
    stages: renjaStages,
    stage_documents: [
      stageDocument("se", "se-renja", null),
      stageDocument("sop", "sop-rkpd-renja", null),
      stageDocument("sk-pupr", "sk-tim-renja-pd", "pupr"),
      stageDocument("awal-pupr", "rancangan-renja-pd", "pupr"),
      stageDocument("akhir-pupr", "rancangan-akhir-renja-pd", "pupr", { status: "Diajukan" }),
    ],
  });
  const { errors } = await mockSupabase(page, {
    email: "bupati@example.test",
    profile: { name: "Bupati", role: "Pimpinan Daerah", opdId: null },
    data,
  });
  await signIn(page, "bupati@example.test", "Dasbor Bupati");
  await page.goto("/kotak-masuk");
  const item = page.locator(".inbox-item", { hasText: "Penetapan Renja PD" });
  await expect(page.getByRole("heading", { name: "Kotak Masuk" })).toBeVisible();
  await expect(item).toHaveCount(0);
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));

  // Bappeda memverifikasi di perangkat lain; basis data mengajukan Penetapan Renja PD.
  const akhir = data.stage_documents.find((d) => d.id === "akhir-pupr")!;
  akhir.status = "Diverifikasi";
  data.stage_documents.push(
    stageDocument("renja-pupr", "renja-pd", "pupr", { status: "Diajukan", sourceId: "akhir-pupr" }),
  );
  await page.clock.fastForward("00:40");
  await expect(item).toContainText("Tetapkan");

  // Ditetapkan dari perangkat lain: hilang dari kotak masuk saat tab kembali aktif.
  data.stage_documents.find((d) => d.id === "renja-pupr")!.status = "Ditetapkan";
  akhir.status = "Ditetapkan";
  await page.clock.fastForward("00:06");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(item).toHaveCount(0);

  expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);
  expect(errors).toEqual([]);
});
