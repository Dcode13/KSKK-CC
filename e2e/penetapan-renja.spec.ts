import { test, expect, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, renjaStages, signIn, stageDocument, tables } from "./support/supabase-mock";

// Langkah 5–6 Renja PD: Bappeda hanya memverifikasi Rancangan Akhir dari Kepala PD dan mengajukannya;
// Bupati membuka berkasnya dan menetapkan dengan nomor Keputusan Bupati.
const file = {
  id: "file-akhir",
  name: "rancangan-akhir.pdf",
  path: "documents/akhir-pupr/file-akhir",
  size: 100,
  mime: "application/pdf",
  date: "2026-12-10",
  activityId: null,
  lhpId: null,
  documentId: "akhir-pupr",
  reportId: null,
  decisionId: null,
};
const documents = (akhir: Record<string, unknown>, ...more: Record<string, unknown>[]) => [
  stageDocument("se", "se-renja", null),
  stageDocument("sop", "sop-rkpd-renja", null),
  stageDocument("sk-pupr", "sk-tim-renja-pd", "pupr"),
  stageDocument("awal-pupr", "rancangan-renja-pd", "pupr"),
  stageDocument("akhir-pupr", "rancangan-akhir-renja-pd", "pupr", {
    title: "Rancangan Akhir Renja PD Dinas PUPR TA 2027",
    ...akhir,
  }),
  ...more,
];
// Jendela dokumen bernama "<tahapan> · <unit> · TA <tahun>"; popup aksi bernama sesuai tombolnya.
const documentDialog = (page: Page) => page.getByRole("dialog", { name: / · TA \d{4}$/ });
const open = async (page: Page, id: string) => {
  await page.goto(`/alur-kerja?doc=${id}`);
  return documentDialog(page);
};

test("Bappeda only verifies the Kepala PD's Rancangan Akhir and submits it to the Bupati", async ({ page }) => {
  const data = tables({
    opd: organizations.filter((o) => o.id === "pupr"),
    stages: renjaStages,
    stage_documents: documents({ status: "Diajukan" }),
    evidence: [file],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "bappeda@example.test",
    profile: { name: "Bappeda", role: "Bappeda", opdId: null },
    data,
  });
  await signIn(page, "bappeda@example.test");

  const dialog = await open(page, "akhir-pupr");
  // Tautan lama dari notifikasi (/alur-kerja?doc=) membuka dokumen di Kotak Masuk.
  await expect(page).toHaveURL(/\/kotak-masuk\?doc=akhir-pupr$/);
  await expect(dialog).toContainText("rancangan-akhir.pdf");
  await expect(dialog.getByRole("button", { name: "Tetapkan" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Verifikasi & ajukan ke Bupati" }).click();
  // Aksi dikonfirmasi lewat popup di atas jendela dokumen.
  const confirm = page.getByRole("dialog", { name: "Verifikasi & ajukan ke Bupati", exact: true });
  await expect(confirm).toContainText(
    "Penetapannya dilakukan Bupati melalui Keputusan Bupati pada langkah Penetapan Renja PD.",
  );
  await expect(confirm).toContainText("Rancangan Akhir Renja PD Dinas PUPR TA 2027");
  await expect(confirm).toContainText("1 berkas terlampir");
  await expect(confirm.getByLabel("Nomor dokumen penetapan (SK/Perbup/Kepbup)")).toHaveCount(0);
  await confirm.getByLabel("Catatan verifikasi (opsional)", { exact: true }).fill("Selaras dengan RKPD.");
  await confirm.getByRole("button", { name: "Verifikasi & ajukan ke Bupati" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText(
    "Rancangan Akhir diverifikasi dan diajukan kepada Bupati.",
  );
  // Basis data membuat Penetapan Renja PD (status Diajukan) lewat private.submit_renja_to_bupati.
  expect(saved).toMatchObject([
    {
      table: "stage_documents",
      id: "akhir-pupr",
      operation: "update",
      record: { status: "Diverifikasi", reviewNote: "Selaras dengan RKPD.", decreeNumber: "" },
    },
  ]);
  await expect(dialog).toContainText("Diajukan kepada Bupati");
  await expect(dialog).toContainText("Menunggu Bupati");
  expect(errors).toEqual([]);
});

test("the Bupati opens the Rancangan Akhir submitted by Bappeda and issues the Keputusan Bupati", async ({ page }) => {
  const data = tables({
    opd: organizations.filter((o) => o.id === "pupr"),
    stages: renjaStages,
    stage_documents: documents(
      { status: "Diverifikasi" },
      stageDocument("renja-pupr", "renja-pd", "pupr", {
        title: "Keputusan Bupati tentang Renja PD PUPR TA 2027",
        note: "Rancangan Akhir yang diverifikasi Bappeda: Rancangan Akhir Renja PD Dinas PUPR TA 2027",
        status: "Diajukan",
        sourceId: "akhir-pupr",
      }),
    ),
    evidence: [file],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "bupati@example.test",
    profile: { name: "Bupati", role: "Pimpinan Daerah", opdId: null },
    data,
  });
  await signIn(page, "bupati@example.test", "Dasbor Bupati");

  const queue = page.getByRole("region", { name: "Persetujuan dokumen" });
  await expect(queue.getByRole("button")).toHaveCount(1);
  await queue.getByRole("button", { name: /Tinjau Keputusan Bupati/ }).click();
  await expect(documentDialog(page)).toContainText("rancangan-akhir.pdf");
  await expect(documentDialog(page).getByRole("button", { name: "Tetapkan" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Kotak masuk Bupati: dokumen yang diajukan Bappeda menunggu penetapan.
  await page.goto("/kotak-masuk");
  await expect(
    page.locator(".inbox-item", { hasText: "Penetapan Renja PD" }),
  ).toContainText("Tetapkan");

  // Rancangan Akhir terverifikasi tidak ditetapkan langsung, tetapi lewat Penetapan Renja PD.
  const akhir = await open(page, "akhir-pupr");
  await expect(akhir).toContainText("Diajukan kepada Bupati");
  await expect(akhir.getByRole("button", { name: "Tetapkan" })).toHaveCount(0);
  await akhir.getByRole("link", { name: "Buka Penetapan Renja PD" }).click();
  await expect(page).toHaveURL(/\/kotak-masuk\?doc=renja-pupr$/);

  const dialog = documentDialog(page);
  await expect(dialog.getByRole("heading", { name: "Berkas Rancangan Akhir Renja PD" })).toBeVisible();
  // Rujukan Bab pedoman tidak ditampilkan pada jendela dokumen.
  await expect(dialog).not.toContainText("Rujukan pedoman");
  await expect(dialog).not.toContainText("Bab II");
  await expect(dialog).toContainText("rancangan-akhir.pdf");
  // Bupati tidak mengunggah: tidak ada area unggah maupun berkas tambahan.
  await expect(dialog.locator(".upload-area")).toHaveCount(0);
  await expect(dialog).not.toContainText("Berkas tambahan");
  await expect(dialog.getByRole("button", { name: "Hapus" })).toHaveCount(0);

  // "Buka" membuka berkas di tab baru melalui tautan bertanda tangan
  // (Chromium headless mengunduh PDF, jadi yang diperiksa permintaan tab tersebut).
  const popup = page.waitForEvent("popup");
  const signed = page.context().waitForEvent("request", (r) => r.url().endsWith("?token=signed"));
  await dialog.getByRole("button", { name: "Buka", exact: true }).click();
  const request = await signed;
  expect(request.frame().page()).toBe(await popup);
  expect(new URL(request.url()).pathname).toBe(
    "/storage/v1/object/sign/kskk-evidence/documents/akhir-pupr/file-akhir",
  );

  await expect(dialog.getByRole("button", { name: "Kembalikan untuk revisi" })).toBeVisible();
  await dialog.getByRole("button", { name: "Tetapkan", exact: true }).click();
  const decree = page.getByRole("dialog", { name: "Tetapkan", exact: true });
  await expect(decree).toContainText("Buka dan periksa berkas dokumen sebelum menetapkan.");
  await expect(decree).toContainText("1 berkas terlampir");
  await decree
    .getByLabel("Nomor dokumen penetapan (SK/Perbup/Kepbup)", { exact: true })
    .fill("Kepbup 050/12/2026");
  await decree.getByRole("button", { name: "Tetapkan", exact: true }).click();
  await expect(decree).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("Dokumen ditetapkan.");
  await expect(dialog).toContainText("Nomor penetapan: Kepbup 050/12/2026");
  expect(saved).toMatchObject([
    {
      table: "stage_documents",
      id: "renja-pupr",
      operation: "update",
      record: { status: "Ditetapkan", decreeNumber: "Kepbup 050/12/2026" },
    },
  ]);
  expect(errors).toEqual([]);
});
