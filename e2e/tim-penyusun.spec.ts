import { test, expect, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, renjaStages, signIn, stage, stageDocument, tables } from "./support/supabase-mock";

// Tim Penyusun Renja Dinas PUPR: operator PD-nya, atau akun anggota tim tambahan dengan menu terfokus.
// Mock mengikuti RLS: akun PD hanya membaca PD-nya.
const accounts = [
  {
    title: "the PD operator, as its Tim Penyusun Renja, uploads the Rancangan Awal",
    role: "Operator OPD",
    label: "Operator PD / Tim Penyusun Renja",
    email: "pupr@example.test",
    focused: false,
  },
  {
    title: "an extra Tim Penyusun Renja account sees only the Renja work and uploads the Rancangan Awal",
    role: "Tim Penyusun Renja",
    label: "Tim Penyusun Renja PD",
    email: "renja.pupr@example.test",
    focused: true,
  },
];
for (const account of accounts)
  test(account.title, ({ page }) => signInAndDraft(page, account));

async function signInAndDraft(page: Page, account: (typeof accounts)[number]) {
  const data = tables({
    opd: organizations.filter((o) => o.id === "pupr"),
    stages: [
      ...renjaStages,
      stage("sk-tim-ssh", 120, "SK Tim Penyusun SSH", {
        phase: "penganggaran", scope: "daerah", author: "BPKAD", approver: "BUPATI", dueMonth: 2, dueDay: 1,
      }),
    ],
    stage_documents: [
      stageDocument("se", "se-renja", null),
      stageDocument("sop", "sop-rkpd-renja", null),
      stageDocument("sk-pupr", "sk-tim-renja-pd", "pupr"),
    ],
  });
  const { errors } = await mockSupabase(page, {
    email: account.email,
    profile: { name: account.label, role: account.role, opdId: "pupr" },
    data,
  });

  await signIn(page, account.email);
  await expect(page.locator(".dashboard-v2-hero-role")).toHaveText(
    `Dasbor ${account.label} · Dinas PUPR`,
  );

  // Operator melihat pekerjaan PD-nya; akun anggota tambahan hanya alur Renja. Pengaturan bukan tugas keduanya.
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  for (const label of ["Dasbor", "Kotak Masuk", "Alur Kerja KSKK", "Kalender KSKK", "Perencanaan dan Data"])
    await expect(nav).toContainText(label);
  for (const label of ["Pengadaan Barang dan Jasa", "Peringatan Dini", "Evaluasi & Penghargaan"])
    if (account.focused) await expect(nav).not.toContainText(label);
    else await expect(nav).toContainText(label);
  await expect(nav).not.toContainText("Pengaturan");
  await nav.getByRole("button", { name: "Perencanaan dan Data" }).click();
  await expect(nav.locator(".nav-subitem")).toHaveText(
    account.focused
      ? ["Renja PD & Perubahan", "Dokumen Perencanaan"]
      : ["Renja PD & Perubahan", "Dokumen & Data"],
  );

  // Dokumen Perencanaan: langkah 4 menjadi tugas Tim Penyusun.
  await page.goto("/perencanaan?section=dokumen-perencanaan");
  // Operator membuka ROK dari tab; akun anggota tim hanya punya satu halaman, tanpa tab.
  if (account.focused) await expect(page.locator(".page-tabs")).toHaveCount(0);
  else
    await expect(page.getByRole("navigation", { name: "Halaman Dokumen & Data" }).getByRole("link"))
      .toHaveText(["Dokumen Perencanaan", "ROK & Tonggak Capaian"]);
  // SK Tim (3) dan Rancangan Akhir (5) diunggah Kepala PD; Bappeda mengajukannya, Bupati menetapkan (6).
  await expect(page.locator(".workflow-role")).toContainText(
    "Tanggung jawab Anda: 4. Penyusunan Rancangan Awal Renja PD.",
  );
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toBeDisabled();
  const team = page.getByRole("row", { name: /^3 Pembentukan Tim Penyusun Renja PD/ });
  await expect(team).toContainText("Ditetapkan");
  await expect(team.getByRole("button", { name: "Unggah dokumen" })).toHaveCount(0);
  const awal = page.getByRole("row", { name: /^4 Penyusunan Rancangan Awal Renja PD/ });
  await expect(awal).toContainText("Tugas Anda");
  await expect(awal.getByRole("button", { name: "Unggah dokumen" })).toBeVisible();
  // Akun PD tidak perlu mencari barisnya: tugasnya tampil di atas tabel.
  const task = page.getByRole("region", { name: "Yang perlu Anda kerjakan" });
  await expect(task).toContainText("Siapkan Rancangan Awal Renja PD dalam bentuk PDF");
  await task.getByRole("button", { name: "Unggah dokumen" }).click();
  const dialog = page.getByRole("dialog");
  const step1 = dialog.getByRole("listitem").filter({ hasText: "Unggah berkas" });
  await expect(step1).toHaveAttribute("aria-current", "step");
  await dialog.getByText("Ubah judul atau tambah catatan").click();
  await expect(dialog.getByLabel("Judul dokumen", { exact: true })).toHaveValue(
    "Rancangan Awal Renja PD Dinas PUPR TA 2027",
  );
  await expect(dialog).toContainText("Pilih berkas Rancangan Awal Renja PD");
  await expect(dialog.getByRole("button", { name: "Unggah dokumen" })).toHaveCount(0);
  await dialog.getByLabel("Catatan penyusun", { exact: true }).fill("Rancangan awal dari Renstra PD");
  await dialog.getByLabel("Dokumen PDF", { exact: true }).setInputFiles({
    name: "rancangan-awal.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 rancangan"),
  });
  await expect(dialog).toContainText("siap diunggah");
  await dialog.getByRole("button", { name: "Unggah dokumen", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("rancangan-awal.pdf diunggah");
  // Aksi dokumen dikonfirmasi lewat popup; Escape hanya menutup popup, jendela dokumen tetap terbuka.
  await expect(dialog).toContainText("Berkas sudah tersimpan, tetapi belum diajukan");
  await dialog.getByRole("button", { name: "Ajukan ke Kepala PD", exact: true }).click();
  const submit = page.getByRole("dialog", { name: "Ajukan ke Kepala PD", exact: true });
  await expect(submit).toContainText(
    "Dokumen beserta berkasnya dikirim kepada Kepala PD untuk ditetapkan.",
  );
  await expect(submit).toContainText("1 berkas terlampir");
  await page.keyboard.press("Escape");
  await expect(submit).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText("Rujukan pedoman");
  expect(data.stage_documents.at(-1)).toMatchObject({
    stageId: "rancangan-renja-pd",
    year: "2027",
    opdId: "pupr",
    status: "Draf",
  });

  // Draf yang baru dibuat menunggu diajukan tim di kotak masuk.
  await page.goto("/kotak-masuk");
  await expect(
    page.locator(".inbox-item", { hasText: "Penyusunan Rancangan Awal Renja PD" }),
  ).toContainText("Dinas PUPR · TA 2027 · Draf");

  // Timeline Alur Kerja menandai langkah tim dan membuka dokumen PD-nya; daftar tugasnya cukup ditautkan.
  await page.goto("/alur-kerja");
  await expect(page.locator(".inbox-link")).toHaveAttribute("href", "/kotak-masuk");
  await expect(page.locator(".inbox-item")).toHaveCount(0);
  await expect(page.locator(".work-timeline")).toHaveCount(0);
  await page.getByRole("button", { name: /Timeline Perencanaan/ }).click();
  const step = page
    .locator(".work-timeline")
    .getByRole("link", { name: /Penyusunan Rancangan Awal Renja PD/ });
  await expect(step).toContainText("Tugas Anda");
  await expect(page.getByText(/Timeline Penganggaran/)).toHaveCount(account.focused ? 0 : 1);
  await expect(step).toHaveAttribute(
    "href",
    "/perencanaan?section=dokumen-perencanaan&year=2027&stage=rancangan-renja-pd&opd=pupr",
  );
  // Menghapus berkas dikonfirmasi; setelah diajukan, penyusun tidak dapat mengubah berkasnya.
  await step.click();
  await dialog.getByRole("button", { name: "Hapus", exact: true }).click();
  const remove = page.getByRole("dialog", { name: "Hapus berkas", exact: true });
  await remove.getByRole("button", { name: "Batal" }).click();
  await dialog.getByRole("button", { name: "Ajukan ke Kepala PD", exact: true }).click();
  await submit.getByRole("button", { name: "Ajukan ke Kepala PD", exact: true }).click();
  await expect(submit).toHaveCount(0);
  await expect(dialog).toContainText("Dokumen sudah diajukan, menunggu Kepala PD");
  await expect(dialog).toContainText("rancangan-awal.pdf");
  await expect(dialog.getByRole("button", { name: "Hapus", exact: true })).toHaveCount(0);
  await expect(dialog.locator(".upload-area")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(task).toContainText("Tidak ada yang perlu Anda kerjakan saat ini");
  expect(errors).toEqual([]);
}

