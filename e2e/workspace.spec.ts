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

test("Chatbot KSKK menjawab lokal dan panduan tetap ada saat berpindah halaman", async ({ page }) => {
  const { errors, saved } = await openDashboard(page);
  const launcher = page.getByRole("button", { name: "Chatbot KSKK", exact: true });
  const panel = page.getByRole("dialog", { name: "Chatbot KSKK" });
  await expect(launcher.locator("img")).toHaveAttribute("src", "/sites/kskk/ikon-chatbot.svg");
  await expect(panel).toBeHidden();
  await launcher.click();
  await expect(panel).toBeInViewport({ ratio: 1 });
  const input = panel.getByRole("textbox");
  const send = panel.getByRole("button", { name: "Kirim pesan" });
  const log = panel.getByRole("log");
  await expect(input).toBeEnabled();
  await input.fill("    ");
  await expect(send).toBeDisabled();
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" || /chat|api\/ai/.test(request.url())) requests.push(request.url());
  });
  await page.context().setOffline(true);
  await input.fill("Gimana cara upload dokumen Renja?");
  await input.press("Enter");
  await expect(log).toContainText("Pilih berkas");
  await input.fill("Kalau Word bisa?");
  await send.click();
  await expect(log).toContainText("Simpan Sebagai");
  const original = "bagiaimana car a uplot renstra pd";
  await input.fill(original);
  await input.press("Enter");
  await expect(log.getByText(original, { exact: true })).toBeVisible();
  await expect(log.getByRole("status")).toContainText("memahami tujuan Anda");
  await expect(log).toContainText("Bagaimana cara mengunggah Renstra PD?");
  await expect(log).toContainText("Tujuan Anda: mengunggah Renstra PD");
  await expect(log.getByRole("link", { name: "Dokumen RPJMD & Renstra" })).toHaveAttribute("href", "/perencanaan?section=rpjmd-renstra");
  await input.fill("cara uplot ren pd");
  await input.press("Enter");
  await log.getByRole("button", { name: "Unggah Renstra PD" }).click();
  await expect(log.getByRole("link", { name: "Dokumen RPJMD & Renstra" })).toHaveCount(2);
  expect(requests).toEqual([]);
  await page.context().setOffline(false);
  await log.getByRole("link", { name: "Dokumen Perencanaan" }).click();
  await expect(page).toHaveURL("/perencanaan?section=dokumen-perencanaan");
  await expect(panel).toBeHidden();
  await launcher.click();
  await expect(log).toContainText("Kalau Word bisa?");
  await panel.getByRole("button", { name: "Mulai percakapan baru" }).click();
  await expect(log).not.toContainText("Kalau Word bisa?");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(launcher).toBeFocused();

  await page.setViewportSize({ width: 320, height: 600 });
  const bar = page.getByRole("navigation", { name: "Navigasi cepat" });
  await expect(bar).toBeVisible();
  await bar.getByRole("link", { name: "Dasbor" }).click();
  await expect(page).toHaveURL("/dashboard");
  const bottom = await launcher.evaluate((el) => el.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThan(await bar.evaluate((el) => el.getBoundingClientRect().top));
  await launcher.click();
  await expect(panel).toBeInViewport({ ratio: 1 });
  await panel.getByRole("button", { name: "Menu apa saja?" }).click();
  await expect(log).toContainText("Ruang Kerja");
  await expect(send).toBeInViewport({ ratio: 1 });
  await panel.getByRole("button", { name: "Tutup Chatbot KSKK" }).click();
  await expect(panel).toBeHidden();
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
});

test("Perencanaan dan Data membuka prompt khusus tanpa menghalangi pilihan submenu", async ({ page }) => {
  const { errors, saved } = await openDashboard(page);
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  const planning = nav.getByRole("button", { name: /Perencanaan dan Data/ });
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  const log = chat.getByRole("log");
  await planning.click();
  await expect(chat).toBeVisible();
  await expect(chat.getByRole("textbox")).toBeFocused();
  await expect(log).toContainText("Ada pertanyaan tentang Perencanaan dan Data?");
  await expect(nav.getByRole("link", { name: "Renstra PD" })).toBeVisible();
  await log.getByRole("button", { name: "Cara mengisi Data Sektoral" }).click();
  await expect(log).toContainText("indikator, variabel");
  await chat.getByRole("textbox").fill("Kapan tenggatnya?");
  await chat.getByRole("textbox").press("Enter");
  await expect(log).toContainText("Tenggat Data Sektoral");
  await chat.getByRole("textbox").fill("siapa yng tanda tangan sk tim renja");
  await chat.getByRole("textbox").press("Enter");
  await expect(log).toContainText("Penanggung jawab · Kepala PD");
  await log.getByRole("button", { name: "Apa buktinya?" }).click();
  await expect(log).toContainText("Bukti · SK Tim Penyusun Renja");
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
  await expect(planning).toHaveAttribute("aria-expanded", "true");
  await planning.click();
  await expect(chat).toBeHidden();
  await nav.getByRole("button", { name: /Penganggaran/ }).click();
  await expect(chat).toBeHidden();
  // Menu lain tidak membuka chat sendiri, tetapi rekomendasinya siap saat chat dibuka.
  await page.getByRole("button", { name: "Chatbot KSKK", exact: true }).click();
  await expect(log).toContainText("Ada pertanyaan tentang Penganggaran?");
  await log.getByRole("button", { name: "Apa saja submenu di sini?" }).click();
  await log.getByRole("button", { name: "Submenu RKA / DPA" }).click();
  await log.getByRole("button", { name: "Data apa saja di RKA / DPA?" }).click();
  await expect(log).toContainText("Kolom di RKA / DPA: Kode, Uraian, OPD / Unit, Pagu");
  await page.keyboard.press("Escape");
  await planning.click();
  await log.getByRole("button", { name: "Cara unggah Renstra PD" }).click();
  await expect(log).toContainText("Dokumen RPJMD & Renstra");
  await nav.getByRole("link", { name: "Renstra PD" }).click();
  await expect(page).toHaveURL("/monev/perencanaan-data/renstra-pd");
  await expect(chat).toBeHidden();
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
});

test("pertanyaan di submenu ponsel membuka jawaban Perencanaan dan Data", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { errors, saved } = await openDashboard(page);
  await page.getByRole("navigation", { name: "Navigasi cepat" }).getByRole("button", { name: "Menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Menu utama" });
  await drawer.getByRole("button", { name: /Perencanaan dan Data/ }).click();
  const prompt = drawer.getByRole("textbox", { name: "Tanya tentang Perencanaan dan Data" });
  await expect(prompt).toBeInViewport({ ratio: 1 });
  await prompt.fill("Apa fungsi menu ini?");
  await prompt.press("Enter");
  await expect(drawer).toBeHidden();
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  await expect(chat).toBeInViewport({ ratio: 1 });
  await expect(chat.getByRole("log")).toContainText("Perencanaan dan Data memuat tahapan");
  await expect(chat.getByRole("link", { name: "RPJMD", exact: true })).toBeVisible();
  await expect(chat.getByRole("log")).not.toContainText("Ruang Kerja");
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
});

test("rekomendasi chatbot mengikuti halaman yang dibuka dan dapat ditelusuri dari daftar menu", async ({ page }) => {
  const { errors, saved } = await openDashboard(page);
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  const log = chat.getByRole("log");
  const launcher = page.getByRole("button", { name: "Chatbot KSKK", exact: true });
  await launcher.click();
  await log.getByRole("button", { name: "Menu apa saja?" }).click();
  await log.getByRole("button", { name: "Menu APIP & Pencegahan" }).click();
  await log.getByRole("button", { name: "Submenu TGR" }).click();
  await expect(log).toContainText("pengembalian kerugian daerah");
  await log.getByRole("link", { name: "TGR", exact: true }).last().click();
  await expect(page).toHaveURL("/apip?section=tgr");
  await launcher.click();
  await expect(log).toContainText("Ada pertanyaan tentang TGR?");
  await log.getByRole("button", { name: "Cara ekspor data TGR" }).click();
  await expect(log).toContainText("tekan Ekspor CSV");
  expect(errors).toEqual([]);
  expect(saved).toEqual([]);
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
  await page.getByRole("button", { name: "Chatbot KSKK" }).click();
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  await chat.getByRole("button", { name: "Cara memeriksa unggahan PD" }).click();
  await expect(chat.getByRole("link", { name: "Unggahan PD" })).toHaveAttribute("href", "/kotak-masuk?tab=unggahan");
  await chat.getByRole("textbox").fill("Dimana menu pengaturan?");
  await chat.getByRole("textbox").press("Enter");
  await expect(chat).toContainText("tidak menemukan halaman");
  await expect(chat.locator('a[href^="/pengaturan"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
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
