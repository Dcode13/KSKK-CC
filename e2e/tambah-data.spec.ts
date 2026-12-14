import { test, expect, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import seed from "../src/components/sites/kskk/seed.json";
import { mockSupabase, signIn, tables, type Row } from "./support/supabase-mock";

// Paket pengadaan, temuan LHP, dan tonggak capaian dapat ditambahkan oleh role yang berwenang.
const opd = organizations.filter((o) => ["pupr", "pendidikan"].includes(o.id));
const strip = (row: object): Row => {
  const copy: Row = { ...row, version: 1 };
  delete copy.evidence;
  return copy;
};
const activity = strip(seed.activities.find((a) => a.opdId === "pupr")!);
const setup = (page: Page, role: string, opdId: string | null = null) =>
  mockSupabase(page, {
    email: "akun@example.test",
    profile: { name: role, role, opdId },
    data: tables({ opd, activities: [activity] }),
  });

test("a PD operator adds a procurement package and corrects it", async ({ page }) => {
  const { saved, errors } = await setup(page, "Operator OPD", "pupr");
  await signIn(page, "akun@example.test");
  await page.goto("/pengadaan");
  await page.getByRole("button", { name: "Tambah paket" }).click();
  const form = page.getByRole("dialog", { name: "Tambah paket pengadaan" });
  // Satu-satunya kegiatan PD langsung terpilih beserta tenggatnya.
  await expect(form.getByLabel("Kegiatan (ROK)")).toHaveValue(String(activity.id));
  await expect(form.getByLabel("Tenggat")).toHaveValue(String(activity.deadline));
  await form.getByLabel("Nama paket").fill("Pengawasan Jalan Utara");
  await form.getByLabel("Metode pemilihan").selectOption("Seleksi");
  await form.getByLabel("Pagu paket (Rp)").fill("250000000");
  await form.getByRole("button", { name: "Simpan paket" }).click();
  await expect(page.locator(".toast")).toContainText("Paket pengadaan disimpan.");
  const row = page.getByRole("row", { name: /Pengawasan Jalan Utara/ });
  await expect(row).toContainText("Seleksi");

  await row.getByRole("button", { name: "Detail" }).click();
  await page.getByRole("button", { name: "Ubah data paket" }).click();
  const edit = page.getByRole("dialog", { name: /^Ubah paket/ });
  await edit.getByLabel("Tahapan saat ini").selectOption("Tender");
  await edit.getByRole("button", { name: "Simpan paket" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByLabel("Tahapan Pengadaan")).toHaveValue("3");
  expect(saved.map((c) => [c.table, c.operation, c.record.activityId, c.record.method, c.record.budget, c.record.stage])).toEqual([
    ["procurement", "insert", activity.id, "Seleksi", 250000000, 0],
    ["procurement", "update", activity.id, "Seleksi", 250000000, 3],
  ]);
  expect(String(saved[0].record.id)).toMatch(/^PBJ-\d{4}-[0-9a-f]{8}$/);
  expect(errors).toEqual([]);
});

test("the inspectorate records a finding with its deadline and the PD cannot", async ({ page }) => {
  const { saved, errors } = await setup(page, "Inspektorat/APIP");
  await signIn(page, "akun@example.test");
  await page.goto("/apip");
  await page.getByRole("button", { name: "Tambah temuan" }).click();
  const form = page.getByRole("dialog", { name: "Tambah temuan LHP" });
  await form.getByLabel("Perangkat Daerah").selectOption("pupr");
  await form.getByLabel("Tanggal LHP diterima").fill("2026-09-01");
  await expect(form.getByLabel("Tenggat tindak lanjut")).toHaveValue("2026-10-01");
  await expect(form.getByLabel("Nilai TGR (Rp)")).toHaveCount(0);
  await form.getByLabel("Jenis temuan").selectOption("TGR");
  await expect(form.getByLabel("Tenggat tindak lanjut")).toHaveValue("2026-10-31");
  await form.getByLabel("Nilai TGR (Rp)").fill("175000000");
  await form.getByLabel("Temuan pemeriksaan").fill("Kelebihan pembayaran.");
  await form.getByLabel("Rekomendasi").fill("Setor ke kas daerah.");
  // Garis bawah ditolak karena folder buktinya dibentuk dari nomor ini.
  await form.getByLabel("Nomor temuan").fill("LHP_2026_09");
  await form.getByRole("button", { name: "Simpan temuan" }).click();
  expect(saved).toEqual([]);
  await form.getByLabel("Nomor temuan").fill("LHP/2026/09-1");
  await form.getByRole("button", { name: "Simpan temuan" }).click();
  await expect(page.getByRole("row", { name: /LHP\/2026\/09-1/ })).toContainText("Terbuka");
  expect(saved.map((c) => [c.table, c.operation, c.id, c.record.opdId, c.record.rule, c.record.deadline, c.record.tgr, c.record.status])).toEqual([
    ["lhp", "insert", "LHP/2026/09-1", "pupr", 60, "2026-10-31", 175000000, "Open"],
  ]);
  // Nomor yang sama tidak menimpa temuan yang ada.
  await page.getByRole("button", { name: "Tambah temuan" }).click();
  await form.getByLabel("Nomor temuan").fill("lhp/2026/09-1");
  await form.getByLabel("Perangkat Daerah").selectOption("pupr");
  await form.getByLabel("Temuan pemeriksaan").fill("Lain");
  await form.getByLabel("Rekomendasi").fill("Lain");
  await form.getByRole("button", { name: "Simpan temuan" }).click();
  await expect(page.locator(".toast")).toContainText("sudah digunakan");
  expect(saved).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("only the inspectorate and the administrator see the finding form", async ({ page }) => {
  await setup(page, "Kepala OPD", "pupr");
  await signIn(page, "akun@example.test");
  await page.goto("/apip");
  await expect(page.getByRole("heading", { name: "APIP & LHP", level: 1 }).or(page.locator("h1"))).toBeVisible();
  await expect(page.getByRole("button", { name: "Tambah temuan" })).toHaveCount(0);
});

test("milestones are added to an activity until their weights reach 100%", async ({ page }) => {
  const { saved, errors } = await setup(page, "Operator OPD", "pupr");
  await signIn(page, "akun@example.test");
  await page.goto("/perencanaan");
  await page.getByRole("row", { name: new RegExp(String(activity.name)) }).getByRole("button").first().click();
  const detail = page.getByRole("dialog", { name: String(activity.name) });
  await detail.getByRole("button", { name: "Tonggak Capaian" }).click();
  await expect(detail).toContainText("Belum ada tonggak capaian");
  const add = async (name: string, weight: string) => {
    await detail.getByRole("button", { name: "Tambah tonggak" }).click();
    const form = page.getByRole("dialog", { name: "Tambah tonggak capaian" });
    await form.getByLabel("Nama tonggak").fill(name);
    await form.getByLabel("Bobot (%)").fill(weight);
    await form.getByRole("button", { name: "Simpan tonggak" }).click();
    return form;
  };
  await add("Persiapan", "40");
  await expect(detail).toContainText("Total bobot 40%");
  const form = await add("Pelaksanaan", "70");
  await expect(page.locator(".toast")).toContainText("Sisa bobot 60%");
  await form.getByLabel("Bobot (%)").fill("60");
  await form.getByRole("button", { name: "Simpan tonggak" }).click();
  await expect(detail).toContainText("Total bobot 100%");
  expect(saved.map((c) => [c.table, c.operation, c.record.activityId, c.record.name, c.record.weight, c.record.actual])).toEqual([
    ["milestones", "insert", activity.id, "Persiapan", 40, 0],
    ["milestones", "insert", activity.id, "Pelaksanaan", 60, 0],
  ]);
  expect(errors).toEqual([]);
});
