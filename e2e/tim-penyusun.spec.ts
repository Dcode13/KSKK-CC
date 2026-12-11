import { test, expect, type Page } from "@playwright/test";
import seed from "../src/components/sites/kskk/seed.json";
import organizations from "../src/components/sites/kskk/opd.json";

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
  const actor = "00000000-0000-4000-8000-000000000501";
  const user = {
    id: actor,
    email: account.email,
    role: "authenticated",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const decided = (id: string, stageId: string, opdId: string | null) => ({
    id,
    stageId,
    year: "2027",
    opdId,
    title: id,
    note: "",
    reviewNote: "",
    decreeNumber: "",
    status: "Ditetapkan",
    history: [],
    version: 1,
  });
  const tables: Record<string, Record<string, unknown>[]> = {
    activities: [],
    milestones: [],
    warnings: [],
    procurement: [],
    lhp: [],
    notifications: [],
    notification_reads: [],
    evidence: [],
    section_rows: [],
    settings: [{ ...seed.settings, id: "global", version: 1 }],
    opd: organizations.filter((o) => o.id === "pupr"),
    stages: [
      stage("se-renja", 20, "SE Bupati Penyusunan Renja PD", {
        scope: "daerah", author: "BUPATI", dueMonth: 2, dueDay: 1,
      }),
      stage("sop-rkpd-renja", 30, "Penetapan SOP Penyusunan Renja PD", {
        scope: "daerah", author: "SEKDA", approver: "SEKDA", dueMonth: 2, dueDay: 10, prerequisites: ["se-renja"],
      }),
      stage("sk-tim-renja-pd", 40, "Pembentukan Tim Penyusun Renja PD", {
        author: "KEPALA_OPD", dueMonth: 2, dueDay: 15, prerequisites: ["sop-rkpd-renja"],
      }),
      stage("rancangan-renja-pd", 50, "Penyusunan Rancangan Awal Renja PD", {
        author: "TIM_RENJA", dueMonth: 3, dueDay: 1, prerequisites: ["sk-tim-renja-pd"],
      }),
      stage("rancangan-akhir-renja-pd", 85, "Forum Konsultasi Publik & Musrenbang", {
        author: "KEPALA_OPD", verifier: "BAPPEDA", dueMonth: 5, dueDay: 15, prerequisites: ["rancangan-renja-pd"],
      }),
      stage("sk-tim-ssh", 120, "SK Tim Penyusun SSH", {
        phase: "penganggaran", scope: "daerah", author: "BPKAD", approver: "BUPATI", dueMonth: 2, dueDay: 1,
      }),
      stage("renja-pd", 100, "Penetapan Renja PD", {
        author: "BUPATI", approver: "BUPATI", dueMonth: 7, dueDay: 30, prerequisites: ["rancangan-akhir-renja-pd"],
      }),
    ],
    stage_documents: [
      decided("se", "se-renja", null),
      decided("sop", "sop-rkpd-renja", null),
      decided("sk-pupr", "sk-tim-renja-pd", "pupr"),
    ],
    stage_unlocks: [],
    kskk_reports: [],
    kskk_decisions: [],
  };
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/auth/v1/token") {
      const base64 = (data: unknown) => Buffer.from(JSON.stringify(data)).toString("base64url");
      return reply({
        access_token: `${base64({ alg: "HS256", typ: "JWT" })}.${base64({ sub: actor, exp: Math.floor(Date.now() / 1000) + 3600, aud: "authenticated", role: "authenticated" })}.signature`,
        refresh_token: "test-refresh-token",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    }
    if (url.pathname === "/auth/v1/user") return reply(user);
    if (url.pathname === "/rest/v1/profiles")
      return reply({ id: actor, name: account.label, role: account.role, opdId: "pupr", active: true });
    if (url.pathname === "/rest/v1/rpc/kskk_run_ews") return reply(0);
    if (url.pathname === "/rest/v1/rpc/kskk_apply_changes") {
      const { changes } = request.postDataJSON() as {
        changes: { table: string; id: string; operation: string; record: Record<string, unknown> }[];
      };
      for (const change of changes)
        if (change.operation === "insert") tables[change.table].push({ ...change.record, version: 1 });
      return reply(null);
    }
    if (url.pathname.startsWith("/storage/v1/object/kskk-evidence/"))
      return reply({ Key: "kskk-evidence/test", Id: "object-id" });
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "evidence" && request.method() === "POST") {
      tables.evidence.push({
        date: "2026-12-11",
        activityId: null,
        lhpId: null,
        documentId: null,
        reportId: null,
        decisionId: null,
        ...request.postDataJSON(),
      });
      return reply(null, 201);
    }
    if (table in tables && request.method() === "GET") return reply(tables[table]);
    throw new Error(`Unexpected Supabase request: ${request.method()} ${url.pathname}`);
  });

  await page.goto("/login");
  await page.getByLabel("Surel", { exact: true }).fill(account.email);
  await page.getByLabel("Kata Sandi", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Selamat Datang di SI-KSKK" })).toBeVisible();
  await expect(page.locator(".dashboard-v2-hero-role")).toHaveText(
    `Dasbor ${account.label} · Dinas PUPR`,
  );

  // Operator memakai menu lengkap; akun anggota tambahan hanya alur Renja.
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  for (const label of ["Dasbor", "Alur Kerja KSKK", "Kalender KSKK", "Perencanaan & Penganggaran"])
    await expect(nav).toContainText(label);
  for (const label of ["Peringatan Dini", "Pengadaan / PBJ", "Evaluasi & Penghargaan", "Pengaturan"])
    if (account.focused) await expect(nav).not.toContainText(label);
    else await expect(nav).toContainText(label);

  // Dokumen Perencanaan: langkah 4 menjadi tugas Tim Penyusun.
  await page.goto("/perencanaan?section=dokumen-perencanaan");
  // SK Tim (3) dan Rancangan Akhir (5) diunggah Kepala PD, Keputusan Bupati (6) oleh Bupati.
  await expect(page.locator(".workflow-role")).toContainText(
    "Tanggung jawab Anda: 4. Penyusunan Rancangan Awal Renja PD.",
  );
  await expect(page.getByLabel("Perangkat Daerah", { exact: true })).toBeDisabled();
  const team = page.getByRole("row", { name: /^3 Pembentukan Tim Penyusun Renja PD/ });
  await expect(team).toContainText("Ditetapkan");
  await expect(team.getByRole("button", { name: "Unggah dokumen" })).toHaveCount(0);
  const awal = page.getByRole("row", { name: /^4 Penyusunan Rancangan Awal Renja PD/ });
  await expect(awal).toContainText("Tugas Anda");
  await awal.getByRole("button", { name: "Unggah dokumen" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Judul dokumen", { exact: true })).toHaveValue(
    "Rancangan Awal Renja PD Dinas PUPR TA 2027",
  );
  await expect(dialog).toContainText("Unggah Rancangan Awal Renja PD (PDF)");
  await dialog.getByLabel("Catatan penyusun", { exact: true }).fill("Rancangan awal dari Renstra PD");
  await dialog.getByLabel("Dokumen PDF", { exact: true }).setInputFiles({
    name: "rancangan-awal.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 rancangan"),
  });
  await dialog.getByRole("button", { name: "Buat draf & unggah", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("rancangan-awal.pdf diunggah");
  expect(tables.stage_documents.at(-1)).toMatchObject({
    stageId: "rancangan-renja-pd",
    year: "2027",
    opdId: "pupr",
    status: "Draf",
  });

  // Timeline Alur Kerja menandai langkah tim dan membuka dokumen PD-nya.
  await page.goto("/alur-kerja");
  const step = page
    .locator(".work-timeline")
    .getByRole("link", { name: /Penyusunan Rancangan Awal Renja PD/ });
  await expect(step).toContainText("Tugas Anda");
  await expect(page.getByText(/Timeline Penganggaran/)).toHaveCount(account.focused ? 0 : 1);
  await expect(step).toHaveAttribute(
    "href",
    "/perencanaan?section=dokumen-perencanaan&year=2027&stage=rancangan-renja-pd&opd=pupr",
  );
  // Draf yang baru dibuat menunggu diajukan tim di kotak masuk.
  await expect(
    page.locator(".inbox-item", { hasText: "Penyusunan Rancangan Awal Renja PD" }),
  ).toContainText("Dinas PUPR · TA 2027 · Draf");
  expect(browserErrors).toEqual([]);
}

function stage(id: string, sort: number, name: string, patch: Record<string, unknown>) {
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
    approver: "KEPALA_OPD",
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
