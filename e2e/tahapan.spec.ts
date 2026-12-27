import { test, expect, type Page } from "@playwright/test";
import seed from "../src/components/sites/kskk/seed.json";
import { instrumentStages, mockSupabase, openStep, signIn, tables } from "./support/supabase-mock";

const operator = {
  email: "pupr@example.test",
  profile: { name: "Operator PUPR", role: "Operator OPD", opdId: "pupr" },
};
const data = (settings: Record<string, unknown> = {}) =>
  tables({
    settings: [{ ...seed.settings, id: "global", version: 1, inaugurationDate: null, ...settings }],
    instrument_stages: ["D01", "D03", "D04"].flatMap(instrumentStages),
  });
const stagesOf = (page: Page, stepId: string) =>
  page.getByRole("list", { name: `Tahapan langkah ${stepId}` }).getByRole("listitem");

test("each step opens its work stages below the row, with the final result marked", async ({ page }) => {
  const { errors } = await mockSupabase(page, { ...operator, data: data() });
  await signIn(page, operator.email);
  await page.goto("/monev/perencanaan-data/rpjmd");
  const row = await openStep(page, "Pembentukan Tim Penyusun RPJMD");
  const toggle = row.getByRole("button", { name: "Lihat 4 tahapan" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("list", { name: "Tahapan langkah D01.01.01" })).toHaveCount(0);

  await toggle.click();
  await expect(row.getByRole("button", { name: "Tutup tahapan" })).toHaveAttribute("aria-expanded", "true");
  const stages = stagesOf(page, "D01.01.01");
  await expect(stages.locator(".stage-no")).toHaveText(["1.1", "1.2", "1.3", "1.4"]);
  // Tanggal pelantikan belum diisi di Pengaturan: aturannya ditampilkan dalam kalimat.
  await expect(stages.first()).toContainText("Meminta nama wakil dari setiap OPD dan Tim Visi Misi");
  await expect(stages.first()).toContainText("Hasil: Surat permintaan dan daftar nama");
  await expect(stages.first()).toContainText("Bapperida · Dasar: Usulan");
  await expect(stages.first().locator(".stage-due b")).toHaveText("2 hari setelah pelantikan Kepala Daerah");
  await expect(page.locator(".stage-tag")).toHaveText(["Hasil akhir · dinilai"]);
  await expect(stages.last()).toContainText("Dasar: Instrumen");
  await expect(stages.last()).toHaveClass("final");

  // Langkah lain tetap tertutup; tombol yang sama menutup daftarnya.
  await expect(page.locator(".stage-list")).toHaveCount(1);
  await row.getByRole("button", { name: "Tutup tahapan" }).click();
  await expect(page.locator(".stage-list")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("stage due dates follow the work year and inauguration date, or the rule when a package date is needed", async ({ page }) => {
  const { errors } = await mockSupabase(page, {
    ...operator,
    data: data({ year: "2027", inaugurationDate: "2025-06-20" }),
  });
  await signIn(page, operator.email);

  // Dihitung dari tanggal pelantikan: 20 Jun 2025 + 2 hari.
  await page.goto("/monev/perencanaan-data/rpjmd");
  await (await openStep(page, "Pembentukan Tim Penyusun RPJMD")).getByRole("button", { name: "Lihat 4 tahapan" }).click();
  const first = stagesOf(page, "D01.01.01").first();
  await expect(first.locator(".stage-due b")).toHaveText("22 Jun 2025");
  await expect(first.locator(".stage-due small")).toHaveText("2 hari setelah pelantikan Kepala Daerah");

  // Tahap sesudah hasil akhir dipantau saja; tanggal tetapnya di tahun kerja.
  await page.goto("/monev/perencanaan-data/rkpd");
  await (await openStep(page, "Penetapan Perbup RKPD Perubahan")).getByRole("button", { name: "Lihat 5 tahapan" }).click();
  const rkpd = stagesOf(page, "D01.03.10");
  await expect(rkpd.nth(3)).toContainText("Hasil akhir · dinilai");
  await expect(rkpd.nth(3).locator(".stage-due b")).toHaveText("20 Jun 2027");
  await expect(rkpd.nth(4)).toContainText("Sesudah hasil akhir · tidak dinilai");
  await expect(rkpd.nth(4)).toHaveClass("after");
  await expect(rkpd.nth(4).locator(".stage-due b")).toHaveText("30 Jun 2027");

  // Tanggal usulan diberi tanda dan penjelasannya.
  await page.goto("/monev/pelayanan-publik/transparansi");
  await (await openStep(page, "Penyusunan & Publikasi Standar Pelayanan Publik (SPP)")).getByRole("button", { name: /^Lihat \d tahapan$/ }).click();
  const proposed = stagesOf(page, "D04.01.01");
  await expect(proposed.first().locator(".stage-due b")).toHaveText("31 Jan 2027");
  await expect(proposed.first().locator(".stage-due em")).toHaveText("usulan");
  await expect(page.locator(".stage-list > p")).toContainText("Tanggal bertanda usulan belum ada di dokumen resmi KSKK.");

  // Tanggal kontrak per paket belum dicatat di aplikasi: teks batas waktunya tampil apa adanya.
  await page.goto("/monev/pbj/kontrak");
  await (await openStep(page, "Penerbitan & Penandatanganan Kontrak PBJ")).getByRole("button", { name: /^Lihat \d tahapan$/ }).click();
  await expect(stagesOf(page, "D03.04.01").first().locator(".stage-due b")).toHaveText("7 hari sebelum tanda tangan kontrak");
  expect(errors).toEqual([]);
});
