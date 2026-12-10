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
  };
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
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("Login gagal");
  await page.getByLabel("Password", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.getByText("Selamat Datang di SI-KSKK")).toBeVisible();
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
  await dialog.getByLabel("Target Output", { exact: true }).fill("1 layanan");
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
    .getByRole("button", { name: "Update Progres", exact: true })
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
  await dialog.getByRole("button", { name: "Evidence", exact: true }).click();
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "laporan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test"),
  });
  await expect(dialog.getByText("laporan.pdf", { exact: false })).toBeVisible();
  expect(uploaded).toBe(true);
  expect(tables.evidence).toHaveLength(1);

  await page.goto("/perencanaan?section=dokumen-perencanaan");
  await page
    .getByRole("button", { name: "Tambah / Update", exact: true })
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
  expect(browserErrors).toEqual([]);
});
