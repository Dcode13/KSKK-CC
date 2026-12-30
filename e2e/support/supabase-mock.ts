import { expect, type Page } from "@playwright/test";
import seed from "../../src/components/sites/kskk/seed.json";
import instrument from "../../src/lib/kskk/monev-steps.json";
import tahapan from "../../docs/prd/monev-kskk/tahapan-kskk-2027.json";

export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;
export type Change = { table: string; id: string; operation: string; record: Row };

const actor = "00000000-0000-4000-8000-000000000501";

/** Semua tabel yang dibaca loadState, kosong kecuali yang diberikan. */
export function tables(rows: Partial<Tables>): Tables {
  return {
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
    opd: [],
    stages: [],
    stage_documents: [],
    stage_unlocks: [],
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
    ...rows,
  } as Tables;
}

/**
 * Supabase tiruan untuk satu profil: Auth, REST, RPC kskk_apply_changes dan Storage.
 * Dipasang pada context agar tab yang dibuka tombol "Buka" ikut tertangkap.
 * Mengembalikan perubahan yang disimpan dan galat browser.
 */
export async function mockSupabase(
  page: Page,
  { email, profile, data }: { email: string; profile: Row; data: Tables },
) {
  const user = {
    id: actor,
    email,
    role: "authenticated",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const saved: Change[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.context().route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/auth/v1/token") {
      const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
      return reply({
        access_token: `${base64({ alg: "HS256", typ: "JWT" })}.${base64({ sub: actor, exp: Math.floor(Date.now() / 1000) + 3600, aud: "authenticated", role: "authenticated" })}.signature`,
        refresh_token: "test-refresh-token",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    }
    if (url.pathname === "/auth/v1/user") return reply(user);
    if (url.pathname === "/rest/v1/profiles") {
      const current = { id: actor, active: true, ...profile };
      return reply(url.searchParams.has("id") ? current : data.profiles ?? [current]);
    }
    if (url.pathname === "/rest/v1/rpc/kskk_run_ews") return reply(0);
    if (url.pathname === "/rest/v1/rpc/kskk_apply_changes") {
      const { changes } = request.postDataJSON() as { changes: Change[] };
      for (const change of changes) {
        saved.push(change);
        const rows = data[change.table];
        const at = rows.findIndex((r) => r.id === change.id);
        if (change.operation === "insert") rows.push({ ...change.record, version: 1 });
        else if (change.operation === "update")
          rows[at] = { ...rows[at], ...change.record, version: Number(rows[at].version) + 1 };
        else rows.splice(at, 1);
      }
      return reply(null);
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/kskk-evidence/")) {
      const path = url.pathname.replace("/storage/v1", "");
      if (request.method() === "POST") return reply({ signedURL: `${path}?token=signed` });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4 berkas" });
    }
    if (url.pathname.startsWith("/storage/v1/object/kskk-evidence/"))
      return reply({ Key: "kskk-evidence/test", Id: "object-id" });
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "evidence" && request.method() === "POST") {
      data.evidence.push({
        date: "2026-12-11",
        activityId: null,
        lhpId: null,
        documentId: null,
        reportId: null,
        decisionId: null,
        villageProgressId: null,
        instrumentRecordId: null,
        apbdEntryId: null,
        approvalDraftId: null,
        ...request.postDataJSON(),
      });
      return reply(null, 201);
    }
    if (table in data && request.method() === "GET") return reply(data[table]);
    throw new Error(`Unexpected Supabase request: ${request.method()} ${url.pathname}`);
  });
  return { saved, errors };
}

export async function signIn(page: Page, email: string, heading = "Selamat Datang di SI-KSKK") {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Kata Sandi", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "MASUK", exact: true }).click();
  await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
}

/** Baris langkah instrumen yang tertutup: nama, tanggal batas, dan tombol dokumennya. */
export const stepRow = (page: Page, name: string) =>
  page.locator("tr.step-row").filter({ has: page.getByRole("button", { name, exact: true }) });

/** Mengklik satu langkah instrumen dan mengembalikan rincian tujuh kolomnya. */
export async function openStep(page: Page, name: string) {
  const row = stepRow(page, name);
  await row.getByRole("button", { name, exact: true }).click();
  await expect(row).toHaveClass(/open/);
  return page.locator("tr.step-row.open + tr.step-detail").filter({ has: page.getByText(name, { exact: true }) });
}

export function stage(id: string, sort: number, name: string, patch: Row) {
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

export function stageDocument(id: string, stageId: string, opdId: string | null, patch: Row = {}) {
  return {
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
    sourceId: null,
    version: 1,
    ...patch,
  };
}

/** Langkah instrumen yang dicatat di aplikasi, seperti isi migrasi 202612140001; nomornya nomor asli instrumen. */
export function instrumentStep(id: string, name: string, patch: Row = {}) {
  return {
    id,
    dimension: id.slice(1, 3),
    groupId: id.slice(0, 6),
    sort: 10,
    no: Object.values(instrument).flat().find((s) => s.id === id)!.no,
    name,
    variable: "",
    evidence: `Dokumen ${name}`,
    deadline: "Berkelanjutan",
    target: "",
    scope: "opd",
    author: "OPD",
    approver: id.slice(0, 3),
    frequency: "tahunan",
    objectLabel: "",
    yearOffset: 0,
    dueMonth: null,
    dueDay: null,
    active: true,
    version: 1,
    ...patch,
  };
}

/** Tahapan Renja PD sesuai pedoman (langkah 2–6) setelah migrasi 202612110011. */
export const renjaStages = [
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
    author: "KEPALA_OPD", verifier: "BAPPEDA", approver: "BUPATI", dueMonth: 5, dueDay: 15, prerequisites: ["rancangan-renja-pd"],
  }),
  stage("renja-pd", 100, "Penetapan Renja PD", {
    author: "BAPPEDA", approver: "BUPATI", dueMonth: 7, dueDay: 30, prerequisites: ["rancangan-akhir-renja-pd"],
  }),
];

/** Baris instrument_stages langkah yang id-nya diawali `prefix`, dari JSON hasil impor Excel (sama dengan migrasinya). */
export function instrumentStages(prefix: string) {
  return tahapan.dimensions.flatMap((d) =>
    d.steps
      .filter((step) => step.stepId.startsWith(prefix))
      .flatMap((step) =>
        step.stages.map((stage, i) => ({
          id: stage.id,
          stepId: step.stepId,
          position: i + 1,
          no: stage.no,
          name: stage.name,
          output: stage.output ?? "",
          deadline: stage.deadline ?? "",
          dueRule: stage.dueDate,
          proposedDate: stage.proposedDate,
          responsible: stage.responsible ?? "",
          basis: stage.basis ?? "",
          final: stage.final,
          conditional: stage.conditional,
          teamNote: stage.teamNote ?? "",
          version: 1,
        })),
      ),
  );
}
