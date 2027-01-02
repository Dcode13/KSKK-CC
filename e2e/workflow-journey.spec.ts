import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { mockSupabase, renjaStages, signIn, stage, stageDocument, tables } from "./support/supabase-mock";

const data = () => tables({
  opd: organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id)),
  stages: [...renjaStages,
    stage("sk-pengelola", 200, "SK pengelola kegiatan & pakta integritas", { phase: "pelaksanaan", dueMonth: 12, dueDay: 25 }),
    stage("lkpd", 370, "Konsolidasi LKPD", { phase: "pelaporan", scope: "daerah", author: "BPKAD", approver: "BUPATI", yearOffset: 1, dueMonth: 3, dueDay: 20 }),
  ],
  stage_documents: [stageDocument("se", "se-renja", null)],
  activities: [
    { ...seed.activities[0], id: "pupr-current", opdId: "pupr", year: "2026", status: "Critical" },
    { ...seed.activities[0], id: "pupr-old", opdId: "pupr", year: "2025" },
    { ...seed.activities[0], id: "pendidikan-current", opdId: "pendidikan", year: "2026" },
  ],
  warnings: ["pupr-current", "pupr-old", "pendidikan-current"].map((id) => ({ ...seed.warnings[0], id, activityId: id })),
});

test("six phases open the existing documents, cite the guide, and keep document years correct", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  const { saved, errors } = await mockSupabase(page, {
    email: "admin@example.test", profile: { name: "Admin", role: "Admin KSKK", opdId: null }, data: data(),
  });
  await signIn(page, "admin@example.test");
  await page.goto("/alur-kerja");
  const map = page.getByRole("group", { name: "Tahap utama KSKK" });
  await expect(map.getByRole("button")).toHaveCount(6);
  await expect(map.getByRole("button", { name: /Perencanaan & Data/ })).toContainText("1 Feb – 30 Jul 2026");
  await expect(map.getByRole("button", { name: /Monev & Early Warning/ })).toContainText("Selama pelaksanaan 2026");
  await expect(page.locator(".workflow-journey")).not.toContainText(/Bab [IVX]+/);
  await expect(page.locator(".splash")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("workflow-overview.png") });
  await map.getByRole("button", { name: /Perencanaan & Data/ }).click();
  let detail = page.getByRole("region", { name: "Rincian Perencanaan & Data" });
  // Tahap membuka alur langkahnya; uraian dan dokumennya baru tampil setelah langkahnya diklik.
  const steps = detail.getByRole("group", { name: "Langkah Perencanaan & Data" });
  await expect(steps.getByRole("button")).toHaveCount(4);
  await expect(steps.getByRole("button", { name: /SE Bupati dan SOP penyusunan/ })).toContainText("1 – 10 Feb 2026");
  await expect(detail.getByRole("button", { name: /^Buka / })).toHaveCount(0);
  await steps.getByRole("button", { name: /Penetapan Renja PD/ }).click();
  await expect(detail.getByRole("region", { name: "Langkah Penetapan Renja PD" })).toContainText("30 Juli N-1");
  await steps.getByRole("button", { name: /SE Bupati dan SOP penyusunan/ }).click();
  await expect(detail.getByRole("region", { name: "Langkah Penetapan Renja PD" })).toHaveCount(0);
  await expect(page).toHaveURL(/\?phase=perencanaan&step=1$/);
  await page.screenshot({ path: testInfo.outputPath("workflow-steps.png") });
  await expect(page.locator(".workflow-journey")).not.toContainText(/Bab [IVX]+/);
  await expect(detail.getByRole("link", { name: "PDF hlm. 23" }).first()).toHaveAttribute("href", /#page=23$/);
  await detail.getByRole("button", { name: "Buka SE Bupati Penyusunan Renja PD", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "SE Bupati Penyusunan Renja PD · Kabupaten · TA 2027" })).toBeVisible();
  await page.keyboard.press("Escape");
  await map.getByRole("button", { name: /Pelaksanaan & PBJ/ }).click();
  await expect(page).toHaveURL(/\?phase=pelaksanaan$/); // Langkah tahap sebelumnya tidak terbawa.
  detail = page.getByRole("region", { name: "Rincian Pelaksanaan & PBJ" });
  await detail.getByRole("button", { name: /SK pelaksana, pengelola keuangan/ }).click();
  await expect(detail).toContainText("25 Desember N-1");
  await detail.getByRole("button", { name: "Buka SK pengelola kegiatan & pakta integritas", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "SK pengelola kegiatan & pakta integritas · TA 2027", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await map.getByRole("button", { name: /Pelaporan & Pertanggungjawaban/ }).click();
  detail = page.getByRole("region", { name: "Rincian Pelaporan & Pertanggungjawaban" });
  await detail.getByRole("button", { name: /LAKIP/ }).click();
  await page.reload();
  await expect(detail).toContainText("fungsi Organisasi & RB");
  await detail.getByRole("button", { name: /LPPD/ }).click();
  await expect(detail).toContainText("fungsi Tata Pemerintahan");
  await detail.getByRole("button", { name: /LKPD dan pertanggungjawaban APBD/ }).click();
  await detail.getByRole("button", { name: "Buka Konsolidasi LKPD", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Konsolidasi LKPD · Kabupaten · TA 2025" })).toBeVisible();
  await page.keyboard.press("Escape");
  await detail.getByRole("button", { name: "Lihat alur Perencanaan & Data", exact: true }).click();
  await expect(page.getByRole("region", { name: "Rincian Perencanaan & Data" })).toBeVisible();
  const pdf = await page.request.get("/sites/kskk/pedoman-teknis-kskk.pdf");
  expect(pdf.ok()).toBe(true);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("PD monitoring is scoped by year and organization and the correction branch returns to execution on mobile", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { saved, errors } = await mockSupabase(page, {
    email: "pupr@example.test", profile: { name: "Operator PUPR", role: "Operator OPD", opdId: "pupr" }, data: data(),
  });
  await signIn(page, "pupr@example.test");
  await page.goto("/alur-kerja?phase=monev");
  const detail = page.getByRole("region", { name: "Rincian Monev & Early Warning" });
  await expect(detail.getByRole("status")).toContainText("1 peringatan aktif pada 1 kegiatan");
  await expect(page.getByLabel("Perangkat Daerah alur kerja")).toBeDisabled();
  await expect(page.getByLabel("Perangkat Daerah alur kerja")).toHaveValue("pupr");
  await detail.scrollIntoViewIfNeeded();
  await expect(page.locator(".splash")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("workflow-mobile.png") });
  expect(await detail.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await detail.getByRole("button", { name: "Lihat alur Pelaksanaan & PBJ", exact: true }).click();
  await expect(page.getByRole("region", { name: "Rincian Pelaksanaan & PBJ" })).toBeVisible();
  await page.getByRole("button", { name: /SK pelaksana, pengelola keuangan/ }).click();
  await expect(page.getByRole("region", { name: /^Langkah SK pelaksana/ })).toBeInViewport();
  await page.getByRole("region", { name: "Rincian Pelaksanaan & PBJ" }).getByRole("button", { name: "Buka SK pengelola kegiatan & pakta integritas", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /Dinas PUPR · TA 2027/ })).toBeVisible();
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("the Renja drafting team retains only its own workflow and document actions", async ({ page }) => {
  const { errors } = await mockSupabase(page, {
    email: "tim@example.test", profile: { name: "Tim Renja PUPR", role: "Tim Penyusun Renja", opdId: "pupr" }, data: data(),
  });
  await signIn(page, "tim@example.test");
  await page.goto("/alur-kerja?phase=pelaksanaan");
  const map = page.getByRole("group", { name: "Tahap utama KSKK" });
  await expect(map.getByRole("button")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Timeline Pelaksanaan/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Rincian Pelaksanaan & PBJ" })).toHaveCount(0);
  await map.getByRole("button", { name: /Perencanaan & Data/ }).click();
  await expect(page.getByRole("region", { name: "Rincian Perencanaan & Data" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pekerjaan terkait" })).toHaveCount(0);
  await page.getByRole("button", { name: /Timeline Perencanaan/ }).click();
  await expect(page.locator(".work-timeline")).toBeVisible();
  expect(errors).toEqual([]);
});
