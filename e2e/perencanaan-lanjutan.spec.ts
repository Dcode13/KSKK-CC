import { test, expect } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { mockSupabase, signIn, stage, stageDocument, tables } from "./support/supabase-mock";

const opd = organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id));
const pdf = {
  name: "dokumen.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4 dokumen"),
};

const rpjmdStages = [
  stage("rpjmd-tim", 500, "Pembentukan Tim Penyusun RPJMD", {
    reference: "2.1", scope: "daerah", author: "BAPPEDA", approver: "BUPATI", yearOffset: 0,
    cycle: "periode", dueAnchor: "pelantikan", dueOffset: 7, dueUnit: "hari",
  }),
  stage("rpjmd-rancangan-awal", 501, "Penyusunan Rancangan Awal RPJMD", {
    reference: "2.1", scope: "daerah", author: "BAPPEDA", approver: "BAPPEDA", yearOffset: 0,
    cycle: "periode", dueAnchor: "pelantikan", dueOffset: 45, dueUnit: "hari", prerequisites: ["rpjmd-tim"],
  }),
];

test("RPJMD waits for the inauguration date, then opens on the KDH term", async ({ page }) => {
  const data = tables({
    opd,
    stages: rpjmdStages,
    settings: [{ ...seed.settings, id: "global", version: 1, inaugurationDate: null }],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "admin@example.test",
    profile: { name: "Admin", role: "Admin KSKK", opdId: null },
    data,
  });
  await signIn(page, "admin@example.test");
  await page.goto("/perencanaan?section=rpjmd-renstra");
  await expect(page.getByText("Tanggal pelantikan KDH belum diisi")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unggah dokumen" })).toHaveCount(0);

  await page.getByRole("link", { name: "Isi di Pengaturan" }).click();
  await page.getByLabel("Tanggal Pelantikan Kepala Daerah", { exact: true }).fill("2025-02-20");
  await page.getByRole("button", { name: "Simpan Pengaturan" }).click();
  await expect(page.locator(".toast")).toContainText("Pengaturan berhasil disimpan.");
  expect(saved).toMatchObject([{ table: "settings", record: { inaugurationDate: "2025-02-20" } }]);

  await page.goto("/perencanaan?section=rpjmd-renstra");
  await expect(page.getByText("Tanggal pelantikan KDH belum diisi")).toHaveCount(0);
  const first = page.getByRole("row", { name: /^1 Pembentukan Tim Penyusun RPJMD/ });
  await expect(first).toContainText("Paling lambat 7 hari setelah KDH dilantik");
  await expect(first).toContainText("27 Feb 2025");
  await expect(page.getByRole("row", { name: /Penyusunan Rancangan Awal RPJMD/ })).toContainText(
    "Terbuka setelah Pembentukan Tim Penyusun RPJMD ditetapkan",
  );
  await first.getByRole("button", { name: "Unggah dokumen" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Pembentukan Tim Penyusun RPJMD · Kabupaten · Periode KDH 2025",
  });
  await dialog.locator('input[type="file"]').setInputFiles(pdf);
  await dialog.getByRole("button", { name: "Unggah dokumen" }).click();
  await expect(page.locator(".toast")).toContainText("dokumen.pdf diunggah.");
  expect(saved.at(-1)).toMatchObject({
    table: "stage_documents",
    operation: "insert",
    record: {
      stageId: "rpjmd-tim",
      year: "2025",
      opdId: null,
      title: "SK Tim Penyusun RPJMD Periode KDH 2025",
    },
  });
  expect(errors).toEqual([]);
});

test("Data Sektoral: the PD sees its current step and can open last year's cycle", async ({ page }) => {
  const chain = [
    stage("data-sektoral-rencana", 520, "Perencanaan Pengumpulan Data Sektoral", {
      reference: "2.9", yearOffset: 0, dueMonth: 1, dueDay: 31,
    }),
    stage("data-sektoral-koordinasi", 521, "Koordinasi Internal Data Sektoral", {
      reference: "2.9", yearOffset: 0, prerequisites: ["data-sektoral-rencana"],
    }),
  ];
  const data = tables({
    opd,
    stages: chain,
    stage_documents: [
      stageDocument("lama", "data-sektoral-rencana", "pupr", { year: "2025" }),
      stageDocument("rencana", "data-sektoral-rencana", "pupr", { year: "2026" }),
    ],
  });
  const { errors } = await mockSupabase(page, {
    email: "operator@example.test",
    profile: { name: "Operator PUPR", role: "Operator OPD", opdId: "pupr" },
    data,
  });
  await signIn(page, "operator@example.test");
  await page.goto("/perencanaan?section=data-sektoral");
  const tasks = page.getByRole("region", { name: "Yang perlu Anda kerjakan" });
  await expect(tasks).toContainText("Koordinasi Internal Data Sektoral");
  await expect(tasks).toContainText("Siapkan Instrumen Pengumpulan Data Sektoral, lalu unggah di sini.");
  await page.getByLabel("Tahun Anggaran", { exact: true }).selectOption("2025");
  await expect(page.locator(".planning-table")).toContainText("TA 2025");
  expect(errors).toEqual([]);
});

const villageStages = [
  stage("musdes", 530, "Musyawarah Desa (Musdes) Perencanaan", {
    reference: "2.8", scope: "desa", output: "Berita Acara Musdes", dueMonth: 10, dueDay: 15,
  }),
  stage("rkpdes", 531, "Penetapan RKPDes", {
    reference: "2.8", scope: "desa", output: "Dokumen RKPDes", dueMonth: 10, dueDay: 30, prerequisites: ["musdes"],
  }),
];

test("Tim Pengendali pastes the village list and assigns the PD", async ({ page }) => {
  const data = tables({ opd, stages: villageStages });
  const { saved, errors } = await mockSupabase(page, {
    email: "tim@example.test",
    profile: { name: "Tim Pengendali", role: "Tim Pengendali KSKK", opdId: null },
    data,
  });
  await signIn(page, "tim@example.test");
  await page.goto("/perencanaan?section=desa");
  await page.getByRole("button", { name: "Isi daftar desa" }).click();
  const dialog = page.getByRole("dialog", { name: "Daftar desa" });
  await dialog
    .getByLabel("Daftar desa yang ditambahkan")
    .fill("Desa Contoh Satu, Uji\nContoh Dua\tKecamatan Uji\ncontoh satu, uji\nTanpa kecamatan");
  await expect(dialog.getByRole("status")).toContainText("2 desa siap ditambahkan");
  await expect(dialog.getByRole("status")).toContainText("1 sudah ada dan dilewati");
  await expect(dialog.getByRole("status")).toContainText("Tanpa kecamatan");
  await dialog.getByLabel("PD pembina", { exact: true }).selectOption("pupr");
  await dialog.getByRole("button", { name: "Tambahkan 2 desa" }).click();
  await expect(page.locator(".toast")).toContainText("2 desa ditambahkan.");
  expect(saved).toMatchObject([
    { table: "villages", operation: "insert", record: { name: "Contoh Satu", district: "Uji", opdId: "pupr" } },
    { table: "villages", operation: "insert", record: { name: "Contoh Dua", district: "Uji", opdId: "pupr" } },
  ]);
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await expect(page.getByRole("button", { name: /^Desa Contoh Satu, Musyawarah Desa/ })).toBeVisible();
  // Kalender merangkum progres desa dan menautkannya ke halaman desa.
  await page.goto("/kalender");
  const row = page.getByRole("row", { name: /^2\.8 Bab II Musyawarah Desa/ });
  await expect(row).toContainText("0/2 desa dilaporkan");
  await expect(row.getByRole("link", { name: "Per desa" })).toHaveAttribute(
    "href",
    "/perencanaan?section=desa&year=2027",
  );
  expect(errors).toEqual([]);
});

const village = { id: "desa-1", name: "Contoh Satu", district: "Uji", opdId: "pupr", version: 1 };

test("the PD operator reports a village step with its evidence", async ({ page }) => {
  const data = tables({ opd, stages: villageStages, villages: [village] });
  const { saved, errors } = await mockSupabase(page, {
    email: "operator@example.test",
    profile: { name: "Operator PUPR", role: "Operator OPD", opdId: "pupr" },
    data,
  });
  await signIn(page, "operator@example.test");
  await page.goto("/perencanaan?section=desa&year=2027");
  // Langkah kedua terkunci sampai Musdes dicatat.
  await page.getByRole("button", { name: /^Desa Contoh Satu, Penetapan RKPDes/ }).click();
  const locked = page.getByRole("dialog", { name: /Penetapan RKPDes · Desa Contoh Satu/ });
  await expect(locked).toContainText("Langkah ini belum bisa dicatat");
  await locked.getByRole("button", { name: "Tutup dialog" }).click();

  await page.getByRole("button", { name: /^Desa Contoh Satu, Musyawarah Desa/ }).click();
  const dialog = page.getByRole("dialog", { name: /Musyawarah Desa .* · Desa Contoh Satu · TA 2027/ });
  await dialog.getByLabel("Tanggal pelaksanaan / penetapan").fill("2026-10-12");
  await dialog.getByLabel("Nomor dokumen (bila ada)").fill("BA 01/2026");
  await dialog.locator('input[type="file"]').setInputFiles(pdf);
  await dialog.getByRole("button", { name: "Simpan laporan" }).click();
  await expect(page.locator(".toast")).toContainText("Laporan desa tersimpan.");
  expect(saved).toMatchObject([
    {
      table: "village_progress",
      operation: "insert",
      record: {
        villageId: "desa-1", stageId: "musdes", year: "2027",
        completedOn: "2026-10-12", documentNumber: "BA 01/2026", status: "Dilaporkan",
      },
    },
  ]);
  expect(data.evidence).toMatchObject([
    { villageProgressId: saved[0].id, path: expect.stringContaining(`villages/${saved[0].id}/`) },
  ]);
  await expect(dialog).toContainText("Menunggu verifikasi Kepala PD");
  await expect(dialog).toContainText("dokumen.pdf");
  await expect(dialog.getByRole("button", { name: "Verifikasi" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the Kepala PD returns or verifies a village report", async ({ page }) => {
  const report = {
    id: "lapor-1", villageId: "desa-1", stageId: "musdes", year: "2027", completedOn: "2026-10-12",
    documentNumber: "", note: "", status: "Dilaporkan", reviewNote: "", history: [], version: 1,
  };
  const data = tables({
    opd,
    stages: villageStages,
    villages: [village],
    village_progress: [report],
    evidence: [
      { id: "bukti", name: "ba-musdes.pdf", path: "villages/lapor-1/bukti", size: 10, mime: "application/pdf", date: "2026-10-12", villageProgressId: "lapor-1" },
    ],
  });
  const { saved, errors } = await mockSupabase(page, {
    email: "kepala@example.test",
    profile: { name: "Kepala PUPR", role: "Kepala OPD", opdId: "pupr" },
    data,
  });
  await signIn(page, "kepala@example.test");
  await page.goto("/alur-kerja");
  await page.locator(".inbox-item", { hasText: "1 laporan desa menunggu verifikasi" }).click();
  await expect(page).toHaveURL(/section=desa&year=2027$/);
  await page.getByRole("button", { name: /^Desa Contoh Satu, Musyawarah Desa/ }).click();
  const dialog = page.getByRole("dialog", { name: /Musyawarah Desa .* · Desa Contoh Satu/ });
  await dialog.getByRole("button", { name: "Kembalikan", exact: true }).click();
  const back = page.getByRole("dialog", { name: "Kembalikan laporan", exact: true });
  await back.getByLabel("Catatan perbaikan (wajib)").fill("Tanda tangan BPD belum ada.");
  await back.getByRole("button", { name: "Kembalikan" }).click();
  await expect(dialog).toContainText("Laporan perlu diperbaiki");
  await dialog.getByRole("button", { name: "Laporkan kembali" }).click();
  await dialog.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await expect(dialog).toContainText("Laporan sudah diverifikasi");
  expect(saved.map((c) => c.record.status)).toEqual(["Dikembalikan", "Dilaporkan", "Terverifikasi"]);
  expect(saved[0].record.reviewNote).toBe("Tanda tangan BPD belum ada.");
  expect(errors).toEqual([]);
});
