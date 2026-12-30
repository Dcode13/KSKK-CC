import { test, expect } from "@playwright/test";
import seed from "../src/components/sites/kskk/seed.json";
import organizations from "../src/components/sites/kskk/opd.json";

test("login, persisted forms, denied writes, submenu records, and file uploads", async ({
  page,
}) => {
  const actor = "00000000-0000-4000-8000-000000000001";
  const user = {
    id: actor,
    email: "admin@example.test",
    role: "authenticated",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const tables: Record<string, Record<string, unknown>[]> = {
    activities: structuredClone(seed.activities).map((a) => ({
      ...a,
      version: 1,
    })),
    milestones: structuredClone(seed.milestones).map((a) => ({
      ...a,
      version: 1,
    })),
    warnings: structuredClone(seed.warnings).map((a) => ({ ...a, version: 1 })),
    procurement: structuredClone(seed.procurement).map((a) => ({
      ...a,
      version: 1,
    })),
    lhp: structuredClone(seed.lhp).map((a) => ({ ...a, version: 1 })),
    notifications: [],
    notification_reads: [],
    evidence: [],
    section_rows: [],
    settings: [{ ...seed.settings, id: "global", version: 1 }],
    opd: structuredClone(organizations),
    stages: [
      stage("se-renja", 20, "SE Bupati penyusunan Renja PD", {
        scope: "daerah",
        author: "BUPATI",
        dueMonth: 2,
        dueDay: 1,
      }),
      stage("renja-pd", 100, "Penetapan Renja PD", {
        verifier: "BAPPEDA",
        dueMonth: 7,
        dueDay: 30,
        prerequisites: ["se-renja"],
      }),
      stage("rok", 110, "ROK & Tonggak Capaian", {
        approver: "KEPALA_OPD",
        yearOffset: 0,
        prerequisites: ["renja-pd"],
        workspace: "/perencanaan",
      }),
    ],
    stage_documents: [],
    stage_unlocks: [
      {
        id: "rok-2026",
        stageId: "rok",
        year: "2026",
        opdId: null,
        reason: "Renja PD tahun berjalan ditetapkan sebelum sistem",
      },
    ],
    kskk_reports: [],
    kskk_decisions: [],
    villages: [],
    village_progress: [],
    instrument_steps: [],
    instrument_stages: [],
    instrument_stage_entries: [],
    instrument_records: [],
    instrument_scores: [],
    apbd_entries: [],
    approval_drafts: [],
  };
  let ewsRuns = 0;
  let denyWrite = false;
  let uploaded = false;
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const reply = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (url.pathname === "/auth/v1/token") {
      const credentials = request.postDataJSON();
      if (credentials.password !== "correct-password")
        return reply(
          {
            error: "invalid_grant",
            error_description: "Invalid login credentials",
          },
          400,
        );
      const base64 = (data: unknown) =>
        Buffer.from(JSON.stringify(data)).toString("base64url");
      return reply({
        access_token: `${base64({ alg: "HS256", typ: "JWT" })}.${base64({ sub: actor, exp: Math.floor(Date.now() / 1000) + 3600, aud: "authenticated", role: "authenticated" })}.signature`,
        refresh_token: "test-refresh-token",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    }
    if (url.pathname === "/auth/v1/user") return reply(user);
    if (url.pathname === "/auth/v1/logout") return reply({});
    if (url.pathname === "/rest/v1/profiles")
      return reply({
        id: actor,
        name: "Administrator",
        role: "Admin KSKK",
        opdId: null,
        active: true,
      });
    if (url.pathname === "/rest/v1/rpc/kskk_run_ews") {
      ewsRuns++;
      return reply(0);
    }
    if (url.pathname === "/rest/v1/rpc/kskk_apply_changes") {
      if (denyWrite)
        return reply(
          { code: "42501", message: "row-level security denied" },
          403,
        );
      const { changes } = request.postDataJSON() as {
        changes: {
          table: string;
          id: string;
          operation: string;
          version: number;
          record: Record<string, unknown>;
        }[];
      };
      for (const change of changes) {
        if (change.operation === "insert")
          tables[change.table].push({ ...change.record, version: 1 });
        else {
          const row = tables[change.table].find((row) => row.id === change.id);
          if (row)
            Object.assign(row, change.record, {
              version: Number(row.version) + 1,
            });
        }
      }
      return reply(null);
    }
    if (url.pathname.startsWith("/storage/v1/object/kskk-evidence/")) {
      uploaded = true;
      return reply({ Key: "kskk-evidence/test", Id: "object-id" });
    }
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "evidence" && request.method() === "POST") {
      tables.evidence.push({
        ...request.postDataJSON(),
        date: "2026-12-10",
        activityId: null,
        lhpId: null,
        documentId: null,
        reportId: null,
        decisionId: null,
        ...request.postDataJSON(),
      });
      return reply(null, 201);
    }
    if (table in tables && request.method() === "GET") {
      const offset = Number(url.searchParams.get("offset") || 0);
      return reply(
        tables[table].slice(
          offset,
          offset + Number(url.searchParams.get("limit") || 500),
        ),
      );
    }
    throw new Error(
      `Unexpected Supabase request: ${request.method()} ${url.pathname}`,
    );
  });

  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.test");
  await page.getByLabel("Kata Sandi", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("Gagal masuk. Periksa email dan kata sandi Anda.");
  await page.getByLabel("Kata Sandi", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  // Pengumum rute Next.js dapat menyalin teks <h1>; cari judulnya, bukan teks bebas.
  await expect(
    page.getByRole("heading", { name: "Selamat Datang di SI-KSKK" }),
  ).toBeVisible();
  expect(ewsRuns).toBeGreaterThan(0);
  await page.goto("/perencanaan");
  await page.getByRole("button", { name: "Tambah ROK", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Nama Kegiatan", { exact: true })
    .fill("Kegiatan integrasi Supabase");
  await dialog.getByLabel("Program", { exact: true }).fill("Program pengujian");
  await dialog
    .getByLabel("Pagu Anggaran (Rp)", { exact: true })
    .fill("100000000");
  await dialog.getByLabel("Target Keluaran", { exact: true }).fill("1 layanan");
  await dialog.getByRole("button", { name: "Simpan ROK" }).click();
  await expect(dialog).not.toBeVisible();
  expect(
    tables.activities.some((a) => a.name === "Kegiatan integrasi Supabase"),
  ).toBe(true);
  await page.reload();
  await page
    .getByRole("textbox", { name: "Cari kegiatan" })
    .fill("Kegiatan integrasi Supabase");
  await expect(
    page.getByRole("cell", {
      name: "Kegiatan integrasi Supabase",
      exact: false,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Detail", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Perbarui Progres", exact: true })
    .click();
  await dialog.getByLabel("Realisasi Fisik (%)", { exact: true }).fill("80");
  await dialog.getByLabel("Realisasi Keuangan (%)", { exact: true }).fill("70");
  denyWrite = true;
  await dialog
    .getByRole("button", { name: "Simpan Progres", exact: true })
    .click();
  await expect(page.locator(".toast")).toContainText("Akses ditolak");
  expect(
    tables.activities.find((a) => a.name === "Kegiatan integrasi Supabase")
      ?.physical,
  ).toBe(0);
  denyWrite = false;
  await dialog
    .getByRole("button", { name: "Simpan Progres", exact: true })
    .click();
  await expect(page.locator(".toast")).toContainText(
    "Progres kegiatan berhasil",
  );
  expect(
    tables.activities.find((a) => a.name === "Kegiatan integrasi Supabase")
      ?.physical,
  ).toBe(80);
  await dialog.getByRole("button", { name: "Bukti Dukung", exact: true }).click();
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "laporan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test"),
  });
  await expect(dialog.locator(".file-row", { hasText: "laporan.pdf" })).toBeVisible();
  expect(uploaded).toBe(true);
  expect(tables.evidence).toHaveLength(1);

  await page.goto("/perencanaan?section=rpjmd-rkpd");
  await page
    .getByRole("button", { name: "Tambah / Perbarui", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Uraian", { exact: true })
    .fill("Dokumen dari database");
  await dialog
    .getByRole("button", { name: "Simpan Data", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("cell", { name: "Dokumen dari database", exact: true }),
  ).toBeVisible();

  // Tahun kerja 2026 (TA aktif contoh): Renja disusun untuk TA 2027.
  await page.goto("/kalender");
  await expect(page.getByLabel("Tahun Kerja", { exact: true })).toHaveValue("2026");
  const renja = page.getByRole("row", { name: /^2\.5 Bab II Penetapan Renja PD/ });
  await expect(renja).toContainText(/terkunci/i);
  await expect(renja).toContainText("Siklus TA 2027");
  await expect(renja).toContainText("30 Jul 2026");
  // Tautan lama ke tab kalender diteruskan ke menu Kalender KSKK.
  await page.goto("/alur-kerja?tab=kalender");
  await expect(page).toHaveURL(/\/kalender$/);
  await expect(page.getByLabel("Tahun Kerja", { exact: true })).toHaveValue("2026");

  // SE Bupati diunggah dari Dokumen Perencanaan (menu Perencanaan dan Data).
  await page.goto("/perencanaan?section=dokumen-perencanaan");
  const se = page.getByRole("row", { name: /^1 SE Bupati Penyusunan Renja/ });
  await expect(se).toContainText("Paling lambat 1 Februari N-1");
  await expect(se).toContainText("1 Feb 2026");
  await expect(se).toContainText("SE Bupati Penyusunan Renja");
  await expect(
    page.getByRole("row", { name: /^6 Penetapan Renja PD/ }),
  ).toContainText(/terkunci/i);
  await se.getByRole("button", { name: "Unggah dokumen" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByText("Ubah judul atau tambah catatan").click();
  await dialog.getByLabel("Catatan penyusun", { exact: true }).fill("Draf SE");
  const pdfInput = dialog.getByLabel("Dokumen PDF", { exact: true });
  await pdfInput.setInputFiles({
    name: "se.png",
    mimeType: "image/png",
    buffer: Buffer.from("png"),
  });
  await expect(dialog.getByRole("alert")).toContainText("Berkas harus berupa PDF");
  await pdfInput.setInputFiles({
    name: "se-bupati.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 se"),
  });
  await dialog
    .getByRole("button", { name: "Unggah dokumen", exact: true })
    .click();
  await expect(page.locator(".toast")).toContainText("se-bupati.pdf diunggah");
  expect(tables.stage_documents).toMatchObject([
    { stageId: "se-renja", year: "2027", opdId: null, status: "Draf" },
  ]);
  const documentId = tables.stage_documents[0].id;
  expect(tables.evidence).toContainEqual(
    expect.objectContaining({ documentId, name: "se-bupati.pdf" }),
  );
  await expect(dialog.locator(".file-row", { hasText: "se-bupati.pdf" })).toBeVisible();

  // Timeline Alur Kerja: draf SE melewati tenggat 1 Feb 2026 dan mengarah ke Dokumen Perencanaan.
  await page.goto("/alur-kerja");
  const card = page.getByRole("button", { name: /Timeline Perencanaan/ });
  const seStep = page.getByRole("link", { name: /SE Bupati Penyusunan Renja/ });
  await expect(card).toHaveAttribute("aria-expanded", "false");
  await expect(seStep).toHaveCount(0);
  await card.click();
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await expect(seStep).toContainText("Draf");
  await expect(seStep).toContainText("Paling lambat 1 Feb 2026");
  await expect(seStep.getByRole("img", { name: "Terlambat" })).toBeVisible();
  await expect(seStep).toHaveAttribute(
    "href",
    "/perencanaan?section=dokumen-perencanaan&year=2027&stage=se-renja",
  );

  // Mode informasi: langkah menjelaskan isinya tanpa berpindah ke halaman unggah.
  const info = page.getByRole("switch", { name: "Informasi" });
  await expect(info).toHaveAttribute("aria-checked", "false");
  await info.click();
  await expect(info).toHaveAttribute("aria-checked", "true");
  await expect(seStep).toHaveCount(0);
  await page
    .locator(".work-timeline")
    .getByRole("button", { name: /SE Bupati Penyusunan Renja/ })
    .click();
  const about = page.getByRole("dialog", { name: "SE Bupati Penyusunan Renja · TA 2027" });
  await expect(about).toContainText("Bupati menerbitkan SE kepada seluruh PD");
  await expect(about).toContainText("Paling lambat 1 Feb 2026");
  await expect(about.locator("input, a")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/alur-kerja\?timeline=perencanaan&info=1$/);

  // Dimatikan: langkah kembali membuka tempat unggahnya, dan Kembali memulihkan kartu yang terbuka.
  await info.click();
  await seStep.click();
  await expect(page).toHaveURL(/stage=se-renja/);
  await expect(page.getByRole("dialog")).toContainText("se-bupati.pdf");
  await page.goBack();
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await card.click();
  await expect(seStep).toHaveCount(0);
  expect(browserErrors).toEqual([]);
});

function stage(
  id: string,
  sort: number,
  name: string,
  patch: Record<string, unknown>,
) {
  return {
    id,
    phase: "perencanaan",
    dimension: "II",
    reference: "2.5",
    sort,
    name,
    output: name,
    scope: "opd",
    author: "OPD",
    verifier: null,
    approver: "BUPATI",
    yearOffset: -1,
    dueMonth: null,
    dueDay: null,
    dueNote: "",
    prerequisites: [],
    workspace: null,
    version: 1,
    ...patch,
  };
}
