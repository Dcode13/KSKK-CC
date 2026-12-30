import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { instrumentStep, mockSupabase, openStep, renjaStages, signIn, stepRow, stage, stageDocument, tables } from "./support/supabase-mock";

const opd = organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id));
const admin = {
  email: "admin@example.test",
  profile: { name: "Admin", role: "Admin KSKK", opdId: null },
};
const budgetStages = [
  stage("kua-ppas", 170, "KUA-PPAS", {
    phase: "penganggaran", scope: "daerah", author: "BPKAD", approver: "BUPATI", dueMonth: 7, dueDay: 1,
  }),
  stage("apbdp-rka", 560, "RKA Perubahan Perangkat Daerah", {
    phase: "penganggaran", yearOffset: 0, dueMonth: 9, dueDay: 1,
  }),
];

test("the sidebar opens every dimension with its submenus next to the pages that existed before", async ({ page }) => {
  const data = tables({
    opd,
    stages: [...renjaStages, ...budgetStages],
    stage_documents: [stageDocument("se", "se-renja", null, { approvedAt: "2026-01-28T00:00:00Z" })],
    instrument_steps: [
      instrumentStep("D01.04.05", "Penyusunan Rancangan Renja PD Perubahan", { dueMonth: 5, dueDay: 15 }),
      instrumentStep("D01.04.06", "Penetapan Renja PD Perubahan"),
    ],
  });
  const { errors } = await mockSupabase(page, { ...admin, data });
  await signIn(page, admin.email);
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  for (const [label, items] of [
    ["Ruang Kerja", ["Dasbor", "Kotak Masuk", "Draf Persetujuan Dokumen", "Alur Kerja KSKK", "Kalender KSKK"]],
    ["Instrumen Monev", ["Perencanaan dan Data", "Penganggaran", "Pengadaan Barang dan Jasa", "Pelayanan Publik", "Manajemen ASN", "Pengelolaan BMD", "Optimalisasi PAD", "APIP & Pencegahan", "Pelaporan"]],
    ["Monitoring & Evaluasi", [
      "Pelaksanaan & Pemantauan", "Pengelolaan Keuangan", "Pemantauan & Evaluasi", "Peringatan Dini",
      "Evaluasi & Penghargaan", "Kartu Skor KSKK", "Pelaporan & Analitik",
    ]],
    ["Sistem", ["Data Induk", "Administrasi Sistem", "Pengaturan"]],
  ] as const) {
    const section = nav.getByRole("group", { name: label, exact: true });
    await expect(section.locator(".nav-item > span:not(.nav-no):not(.nav-chevron)")).toHaveText(items);
  }

  // Submenu dimensi: kelompok instrumen, lalu satu tautan untuk halaman data yang sudah ada.
  await nav.getByRole("button", { name: "Perencanaan dan Data" }).click();
  await expect(nav.locator(".nav-subitem")).toHaveText([
    "RPJMD", "Renstra PD", "RKPD & RKPD Perubahan", "Renja PD & Perubahan", "Pokir DPRD & Dana Desa",
    "Data Sektoral", "Dokumen & Data",
  ]);
  await expect(nav.locator(".nav-subcaption")).toHaveText(["Data pendukung"]);
  await nav.getByRole("link", { name: "Renja PD & Perubahan" }).click();
  await expect(page).toHaveURL("/monev/perencanaan-data/renja-pd");
  await expect(page.getByRole("heading", { name: "Renja PD & Perubahan", level: 1 })).toBeVisible();
  await expect(page.locator(".breadcrumb")).toContainText("Perencanaan dan Data");
  await expect(nav.getByRole("link", { name: "Renja PD & Perubahan" })).toHaveAttribute("aria-current", "page");

  // Empat langkah reguler dan dua perubahan; SOP dan forum tetap terlihat sebagai tahapan pendukung.
  const steps = page.getByRole("table").first();
  const names = [
    "SE Bupati Penyusunan Renja PD", "Pembentukan Tim Penyusun Renja PD", "Penyusunan Rancangan Awal Renja PD",
    "Penetapan Renja PD (Keputusan Bupati)", "Penyusunan Rancangan Renja PD Perubahan", "Penetapan Renja PD Perubahan",
  ];
  await expect(steps.locator(".step-name")).toHaveText(names);
  await expect(steps.locator(".apbd-label")).toHaveCount(0);
  // Sebelum diklik hanya tiga kolom, dengan tanggal batasnya saja.
  await expect(steps.locator("thead th")).toHaveText(["Langkah KSKK", "Batas waktu", "Unggah dokumen"]);
  await expect(steps.locator("tr.step-detail")).toHaveCount(0);
  await expect(steps.locator(".monev-part")).toHaveText(["Renja PD", "Renja PD Perubahan"]);
  await expect(page.getByRole("table").last()).toContainText("Penetapan SOP Penyusunan Renja PD");
  // Langkah tanpa tahapan dicatat pada tabel instrumen; tenggatnya dari master.
  await expect(stepRow(page, names[4]).locator("td").nth(1)).toHaveText("15 Mei 2026");
  const revision = await openStep(page, names[4]);
  await expect(revision).toContainText("0/2 PD dilaporkan");
  await expect(revision).toContainText("15 Mei 2026 · TA 2026");
  // Dokumen yang sama dengan halaman Dokumen Perencanaan, termasuk riwayatnya.
  const letter = stepRow(page, names[0]);
  const closed = await letter.locator("td").first().evaluate((td) => getComputedStyle(td).backgroundColor);
  // Klik di mana saja pada baris membuka ketujuh kolomnya dan mewarnai barisnya.
  await letter.locator("td").nth(1).click();
  await expect(letter).toHaveClass(/open/);
  await expect(letter.locator("td").first()).not.toHaveCSS("background-color", closed);
  const letterDetail = letter.locator("+ tr.step-detail");
  await expect(letterDetail.locator("th")).toHaveText([
    "No.", "Langkah KSKK", "Variabel / sub-indikator", "Bukti", "Batas waktu", "Target ketepatan", "Status",
  ]);
  await expect(letterDetail).toContainText("Ditetapkan");
  await expect(letterDetail).toContainText("Tepat waktu");
  // Tombol dokumen pada baris tidak ikut menutup rinciannya.
  await letter.getByRole("button", { name: "Buka" }).click();
  await expect(
    page.getByRole("dialog", { name: "SE Bupati Penyusunan Renja PD · Kabupaten · TA 2027" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(letterDetail).toBeVisible();
  await letter.locator("td").nth(1).click();
  await expect(letterDetail).toHaveCount(0);

  // Saringan status menyisakan langkah yang cocok.
  await page.getByLabel("Status", { exact: true }).selectOption({ label: "Selesai" });
  await expect(steps.locator(".step-name")).toHaveText(names.slice(0, 1));
  await page.getByLabel("Status", { exact: true }).selectOption({ label: "Belum selesai" });
  await expect(steps.locator(".step-name")).toHaveText(names.slice(1));

  // Halaman lama tetap terbuka dan menandai dimensi barunya; halaman sejenis menjadi tab di atas halaman.
  await nav.getByRole("link", { name: "Dokumen & Data" }).click();
  await expect(page).toHaveURL("/perencanaan?section=dokumen-perencanaan");
  await expect(page.getByRole("heading", { name: "Dokumen Perencanaan", level: 1 })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Perencanaan dan Data" })).toHaveAttribute("aria-expanded", "true");
  const tabs = page.getByRole("navigation", { name: "Halaman Dokumen & Data" });
  await expect(tabs.getByRole("link")).toHaveText([
    "Dokumen Perencanaan", "Dokumen RPJMD & Renstra", "Dokumen Data Sektoral",
    "Musdes & APBDes", "RPJMD & RKPD", "Renstra & Renja OPD", "ROK & Tonggak Capaian",
  ]);
  await expect(tabs.getByRole("link", { name: "Dokumen Perencanaan" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Musdes & APBDes" }).click();
  await expect(page).toHaveURL("/perencanaan?section=desa");
  await expect(tabs.getByRole("link", { name: "Musdes & APBDes" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Dokumen & Data" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".breadcrumb")).toContainText("Perencanaan dan Data");

  // Butir Monitoring & Evaluasi langsung membuka halaman pertamanya; halaman lainnya di tab.
  await nav.getByRole("link", { name: "Peringatan Dini" }).click();
  await expect(page).toHaveURL("/early-warning?section=semua-warning");
  const warnings = page.getByRole("navigation", { name: "Halaman Peringatan Dini" });
  await warnings.getByRole("link", { name: "Deviasi Fisik" }).click();
  await expect(page).toHaveURL("/early-warning?section=deviasi-fisik");
  await expect(nav.getByRole("link", { name: "Peringatan Dini" })).toHaveAttribute("aria-current", "page");
  expect(errors).toEqual([]);
});

test("KUA-PPAS keeps two deadlines and the incomplete APBD Perubahan row asks for confirmation", async ({ page }) => {
  const data = tables({ opd, stages: budgetStages });
  const { errors } = await mockSupabase(page, { ...admin, data });
  await signIn(page, admin.email);

  await page.goto("/monev/penganggaran/kua-ppas-apbd");
  const drafting = stepRow(page, "Penyusunan KUA dan PPAS");
  await expect(drafting).toContainText("25 Jun 2026");
  const draftingDetail = await openStep(page, "Penyusunan KUA dan PPAS");
  await expect(draftingDetail).toContainText("25 Jun 2026 · TA 2027");
  await expect(draftingDetail).toContainText("Dicatat bersama tahapan KUA-PPAS");
  const submission = stepRow(page, "Penyerahan KUA-PPAS ke DPRD");
  await expect(submission).toContainText("1 Jul 2026");
  await expect(submission.getByRole("button", { name: "Unggah dokumen" })).toBeVisible();
  // Langkah penyusunan membuka dokumen tahapan yang mencatatnya.
  await drafting.getByRole("button", { name: "Buka tahapan" }).click();
  await expect(page.getByRole("dialog", { name: "KUA-PPAS · Kabupaten · TA 2027" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/monev/penganggaran/apbd-perubahan");
  const rows = page.locator("tr.step-row");
  const details = page.locator("tr.step-detail");
  for (const code of ["D02.04.04", "D02.04.05"]) {
    // Langkah bernomor 19 ada dua; kodenya terbaca di rincian.
    const at = code === "D02.04.04" ? 3 : 4;
    await rows.nth(at).locator(".step-name").click();
    const detail = details.filter({ hasText: code });
    await expect(detail.locator("td").nth(1)).toHaveText("19");
    if (at === 3) {
      await expect(detail.getByText("Perlu konfirmasi", { exact: true })).toHaveCount(2);
      await expect(detail).toContainText("Kalender KSKK: 1 Sep 2026 · TA 2026");
    }
  }

  const missing = await page.goto("/monev/penganggaran/tidak-ada");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a PD operator works from the submenu on its own documents only", async ({ page }) => {
  const data = tables({
    opd: opd.filter((o) => o.id === "pupr"),
    stages: renjaStages,
    stage_documents: [
      stageDocument("se", "se-renja", null),
      stageDocument("sop", "sop-rkpd-renja", null),
      stageDocument("sk", "sk-tim-renja-pd", "pupr"),
    ],
    instrument_steps: [
      instrumentStep("D06.01.01", "Perencanaan Pengadaan BMD"),
      instrumentStep("D07.03.01", "Identifikasi & Pemetaan Potensi PAD Baru"),
    ],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "pupr@example.test",
    profile: { name: "Operator PUPR", role: "Operator OPD", opdId: "pupr" },
    data,
  });
  await signIn(page, "pupr@example.test");

  // Langkah yang dapat dicatat: dokumen PD sendiri, dengan jendela unggah yang sama.
  await page.goto("/monev/perencanaan-data/renja-pd");
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toBeDisabled();
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toHaveValue("pupr");
  await page.getByLabel("Status", { exact: true }).selectOption({ label: "Menunggu Anda" });
  const draft = stepRow(page, "Penyusunan Rancangan Awal Renja PD");
  await expect(await openStep(page, "Penyusunan Rancangan Awal Renja PD")).toContainText("Menunggu Tim Penyusun Renja");
  await draft.getByRole("button", { name: "Unggah dokumen" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Penyusunan Rancangan Awal Renja PD · Dinas PUPR · TA 2027",
  });
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "rancangan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 rancangan"),
  });
  await dialog.getByRole("button", { name: "Unggah dokumen", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("rancangan.pdf diunggah");
  expect(saved).toMatchObject([
    { table: "stage_documents", operation: "insert", record: { stageId: "rancangan-renja-pd", year: "2027", opdId: "pupr" } },
  ]);
  await page.keyboard.press("Escape");

  // Draf yang baru diunggah muncul di Kotak Masuk dan dibuka di sana.
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await nav.getByRole("link", { name: /^Kotak Masuk/ }).click();
  await expect(page).toHaveURL("/kotak-masuk");
  await page.getByRole("link", { name: /Penyusunan Rancangan Awal Renja PD/ }).click();
  await expect(page).toHaveURL(/\/kotak-masuk\?doc=/);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/kotak-masuk");

  // Halaman data terkait tetap terjangkau dari kelompoknya dan menandai dimensinya.
  await page.goto("/monev/pad/ekstensifikasi");
  await expect(stepRow(page, "Identifikasi & Pemetaan Potensi PAD Baru")).toBeVisible();
  await page.getByRole("navigation", { name: "Akses terkait" }).getByRole("link", { name: "Pemanfaatan Aset" }).click();
  await expect(page).toHaveURL("/opd?section=pemanfaatan-aset");
  await expect(nav.getByRole("button", { name: "Pengelolaan BMD" })).toHaveAttribute("aria-expanded", "true");
  expect(errors).toEqual([]);
});

test("titik pantau membedakan TA dan tidak mengganti batas waktu instrumen", async ({ page }) => {
  const data = tables({ opd });
  data.settings[0].year = "2027";
  const { errors } = await mockSupabase(page, { ...admin, data });
  await signIn(page, admin.email);
  await page.goto("/monev/perencanaan-data/rkpd");
  const musrenbang = await openStep(page, "Musrenbang RKPD & Forum Konsultasi Publik");
  await expect(musrenbang.locator("table")).toContainText("15 Mei N-1");
  await expect(musrenbang.locator(".apbd-checks")).toContainText("31 Mar 2027 · Perencanaan TA 2028");
  await expect(musrenbang.locator(".apbd-checks")).toContainText("BA Musrenbang RKPD");
  const perubahan = await openStep(page, "Penetapan Perbup RKPD Perubahan");
  await expect(perubahan.locator(".apbd-checks")).toContainText("15 Agu 2027 · Pelaksanaan TA 2027");
  await page.goto("/monev/penganggaran/kua-ppas-apbd");
  const rapbd = await openStep(page, "Persetujuan & Evaluasi Rancangan APBD");
  await expect(rapbd.locator(".apbd-checks article")).toHaveCount(3);
  await page.goto("/monev/pelaporan/lkpj");
  const lkpj = await openStep(page, "Penetapan LKPJ & Penyampaian ke DPRD");
  await expect(lkpj.locator(".apbd-checks")).toContainText("L2.4 · 31 Mar 2027 · Pelaporan TA 2026");
  await expect(lkpj.locator(".apbd-checks")).not.toContainText("Pokja UKPBJ");
  expect(errors).toEqual([]);
});
