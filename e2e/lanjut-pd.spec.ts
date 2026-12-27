import { test, expect, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, renjaStages, signIn, stageDocument, tables } from "./support/supabase-mock";

// Menetapkan dokumen beberapa PD berturut-turut tanpa kembali ke daftar perangkat daerah.
const units = ["bappeda", "bpkad", "inspektorat"].map(
  (id) => organizations.find((o) => o.id === id)!,
);
const evidence = (documentId: string) => ({
  id: `file-${documentId}`,
  name: `${documentId}.pdf`,
  path: `documents/${documentId}/file`,
  size: 100,
  mime: "application/pdf",
  date: "2026-12-10",
  activityId: null,
  lhpId: null,
  documentId,
  reportId: null,
  decisionId: null,
});
const unitDialog = (page: Page, unit: string) =>
  page.getByRole("dialog", { name: new RegExp(` · ${unit} · TA \\d{4}$`) });

test("setting one PD's SK Tim continues to the next PD", async ({ page }) => {
  const data = tables({
    opd: units,
    stages: renjaStages,
    stage_documents: [
      stageDocument("se", "se-renja", null),
      stageDocument("sop", "sop-rkpd-renja", null),
      stageDocument("sk-bappeda", "sk-tim-renja-pd", "bappeda", { status: "Draf" }),
      stageDocument("sk-bpkad", "sk-tim-renja-pd", "bpkad", { status: "Draf" }),
    ],
    evidence: [evidence("sk-bappeda"), evidence("sk-bpkad")],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "admin@example.test",
    profile: { name: "Admin", role: "Admin KSKK", opdId: null },
    data,
  });
  await signIn(page, "admin@example.test");
  await page.goto("/perencanaan?section=dokumen-perencanaan");
  await page
    .getByRole("row", { name: /^3 Pembentukan Tim Penyusun Renja PD/ })
    .getByRole("button", { name: "Per PD" })
    .click();
  await page
    .getByRole("row", { name: /^Bapperida/ })
    .getByRole("button", { name: "Buka" })
    .click();

  // Tetapkan & lanjut: dokumen tersimpan, lalu jendela PD berikutnya langsung terbuka.
  const decree = page.getByRole("dialog", { name: "Tetapkan", exact: true });
  const number = decree.getByLabel("Nomor dokumen penetapan (SK/Perbup/Kepbup)", { exact: true });
  await unitDialog(page, "Bapperida").getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(decree).toContainText("PD berikutnyaBadan Keuangan");
  await number.fill("SK 01");
  await decree.getByRole("button", { name: "Tetapkan & lanjut" }).click();
  await expect(decree).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("Dokumen Bapperida ditetapkan. Lanjut ke Badan Keuangan.");
  const bpkad = unitDialog(page, "Badan Keuangan");
  await expect(bpkad).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(1);

  // Tetapkan saja: tetap di dokumen ini, dengan tombol menuju PD berikutnya.
  await bpkad.getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(decree).toContainText("PD berikutnyaInspektorat");
  await expect(number).toHaveValue("");
  await number.fill("SK 02");
  await decree.getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(bpkad).toContainText("Nomor penetapan: SK 02");
  await bpkad.getByRole("button", { name: "Lanjut ke Inspektorat" }).click();

  // PD terakhir belum memiliki dokumen: diunggah lalu ditetapkan, dan tidak ada PD lanjutan.
  const last = unitDialog(page, "Inspektorat");
  await last.getByLabel("Dokumen PDF", { exact: true }).setInputFiles({
    name: "sk-inspektorat.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 sk"),
  });
  await last.getByRole("button", { name: "Unggah dokumen", exact: true }).click();
  await last.getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(decree).not.toContainText("PD berikutnya");
  await expect(decree.getByRole("button", { name: "Tetapkan & lanjut" })).toHaveCount(0);
  await decree.getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(last).toContainText("Dokumen sudah ditetapkan");
  await expect(last.getByRole("button", { name: /^Lanjut ke/ })).toHaveCount(0);

  expect(
    saved
      .filter((c) => c.operation === "update")
      .map((c) => [c.record.opdId, c.record.status, c.record.decreeNumber]),
  ).toEqual([
    ["bappeda", "Ditetapkan", "SK 01"],
    ["bpkad", "Ditetapkan", "SK 02"],
    ["inspektorat", "Ditetapkan", ""],
  ]);
  // Setelah semua jendela tertutup, halaman dapat digulir lagi.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  expect(errors).toEqual([]);
});
