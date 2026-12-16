import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "./support/database";
import { linkedScope } from "../src/lib/kskk/monev-score";
import steps from "../src/lib/kskk/monev-steps.json";
import { organizationScores } from "../src/lib/supabase/repository";
import type { Activity, Organization, Stage } from "../src/lib/supabase/types";

const users = {
  admin: ["Admin KSKK", null],
  bupati: ["Pimpinan Daerah", null],
  d01: ["Pemeriksa D01", null],
  d03: ["Pemeriksa D03", null],
  d04: ["Pemeriksa D04", null],
  d08: ["Pemeriksa D08", null],
  d09: ["Pemeriksa D09", null],
  bappeda: ["Bappeda", null],
  bpkad: ["BPKAD/TAPD", null],
  apip: ["Inspektorat/APIP", null],
  kepala: ["Kepala OPD", "pupr"],
  operator: ["Operator OPD", "pupr"],
  other: ["Operator OPD", "pendidikan"],
  sekda: ["Sekretaris Daerah", null],
  penyusun: ["Tim Penyusun Renja", "pupr"],
} as const;
type User = keyof typeof users;
const ids = Object.fromEntries(
  Object.keys(users).map((name, i) => [
    name,
    `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
  ]),
) as Record<User, string>;

test("workflow: gates, document flow, reports, decisions, and EWS", async (t) => {
  const db = await createDatabase();
  try {
    for (const [name, [role, opd]] of Object.entries(users)) {
      const id = ids[name as User];
      await db.query("insert into auth.users(id,email) values ($1,$2)", [
        id,
        `${name}@example.test`,
      ]);
      await db.query(
        'update public.profiles set name=$1,role=$2,"opdId"=$3,active=true where id=$4',
        [name, role, opd, id],
      );
    }
    const row = async (sql: string, params: unknown[] = []) =>
      (await db.query<Record<string, unknown>>(sql, params)).rows[0];
    const count = async (sql: string, params: unknown[] = []) =>
      Number((await row(`select count(*)::int as n from (${sql}) x`, params)).n);
    const as = (user: User) =>
      db.query("select set_config('request.jwt.claim.sub',$1,true)", [
        ids[user],
      ]);
    const rpc = (changes: unknown[]) =>
      db.query("select public.kskk_apply_changes($1::jsonb)", [
        JSON.stringify(changes),
      ]);
    const insert = (table: string, record: Record<string, unknown>) =>
      rpc([{ table, operation: "insert", id: record.id, record }]);
    const update = async (
      table: string,
      id: string,
      record: Record<string, unknown>,
    ) => {
      const { version } = await row(
        `select version from public.${table} where id=$1`,
        [id],
      );
      return rpc([
        {
          table,
          operation: "update",
          id,
          version,
          record: { id, ...record },
        },
      ]);
    };
    const attach = (column: string, parent: string, folder: string) =>
      db.query(
        `insert into public.evidence(id,"${column}",name,path,size,mime) values ($1,$2,'dokumen.pdf',$3,100,'application/pdf')`,
        [`file-${parent}`, parent, `${folder}/${parent}/file-${parent}`],
      );
    const reject = async (action: () => Promise<unknown>, code?: string) => {
      await db.exec("savepoint expected_error");
      await assert.rejects(action, (e: unknown) => {
        if (code && (e as { code: string }).code !== code)
          throw new Error(
            `Expected ${code}, received ${(e as { code: string }).code}: ${(e as Error).message}`,
          );
        return true;
      });
      await db.exec("rollback to expected_error; release expected_error");
    };
    // Superuser setup bypasses workflow guards, as seeds and migrations do.
    const decided = (stage: string, year: string, opd: string | null) =>
      db.query(
        `insert into public.stage_documents(id,"stageId",year,"opdId",title,status) values ($1,$2,$3,$4,$2,'Ditetapkan')`,
        [`${stage}-${year}-${opd ?? "daerah"}`, stage, year, opd],
      );
    const check = (name: string, action: () => Promise<void>) =>
      t.test(name, async () => {
        await db.exec("begin");
        try {
          await action();
        } finally {
          await db.exec("rollback; reset role");
        }
      });
    const authenticated = () => db.exec("set local role authenticated");

    await check("the first work year opens execution stages whose N-1 prerequisites predate the system", async () => {
      const unlocks = (
        await db.query<{ stageId: string; year: string; opdId: string | null; reason: string }>(
          `select "stageId", year, "opdId", reason from public.stage_unlocks order by "stageId"`,
        )
      ).rows;
      assert.deepEqual(
        unlocks.map((u) => [u.stageId, u.year, u.opdId]),
        [
          ["dokumen-pemilihan", "2026", null],
          ["rok", "2026", null],
        ],
      );
      assert.match(unlocks[0].reason, /RUP/);
      assert.equal(await row(`select private.stage_gate_open('dokumen-pemilihan','2026','pupr') as open`).then((r) => r.open), true);
      // Siklus berikutnya kembali mengikuti gerbang: RUP TA 2027 belum ditetapkan.
      assert.equal(await row(`select private.stage_gate_open('dokumen-pemilihan','2027','pupr') as open`).then((r) => r.open), false);
    });

    await check("Renja follows the pedoman order: SE Bupati, then SOP by Sekda, then Tim Penyusun", async () => {
      await authenticated();
      const renjaTeam = {
        id: "sk-pupr",
        stageId: "sk-tim-renja-pd",
        year: "2027",
        opdId: "pupr",
        title: "SK Tim Renja PUPR",
      };
      const sop = { id: "sop", stageId: "sop-rkpd-renja", year: "2027", title: "SOP Penyusunan Renja PD" };
      await as("kepala");
      await reject(() => insert("stage_documents", renjaTeam), "P0001");
      await reject(() => insert("stage_documents", { id: "se", stageId: "se-renja", year: "2027", title: "SE" }), "42501");
      // Sekda belum dapat menyusun SOP sebelum SE Bupati terbit.
      await as("sekda");
      await reject(() => insert("stage_documents", sop), "P0001");
      await as("bupati");
      await insert("stage_documents", { id: "se", stageId: "se-renja", year: "2027", title: "SE Bupati Renja 2027" });
      await reject(() => update("stage_documents", "se", { status: "Ditetapkan" }), "23514");
      await attach("documentId", "se", "documents");
      await update("stage_documents", "se", { status: "Ditetapkan", decreeNumber: "800/01/SE/2026" });
      assert.equal((await row("select status from public.stage_documents where id='se'")).status, "Ditetapkan");
      // SE terbit: Tim Penyusun masih menunggu SOP; SOP hanya disusun dan ditetapkan Sekda.
      await as("kepala");
      await reject(() => insert("stage_documents", renjaTeam), "P0001");
      await as("d04");
      await reject(() => insert("stage_documents", sop), "42501");
      await as("bupati");
      await reject(() => insert("stage_documents", sop), "42501");
      await as("sekda");
      await insert("stage_documents", sop);
      await attach("documentId", "sop", "documents");
      await update("stage_documents", "sop", { status: "Ditetapkan", decreeNumber: "800/02/SOP/2026" });
      const decided = await row("select status, history from public.stage_documents where id='sop'");
      assert.equal(decided.status, "Ditetapkan");
      assert.equal((decided.history as { role: string }[]).at(-1)?.role, "Sekretaris Daerah");
      // SK Tim Penyusun hanya diunggah dan ditetapkan Kepala PD masing-masing, tanpa pengajuan.
      await as("operator");
      await reject(() => insert("stage_documents", renjaTeam), "42501");
      await as("kepala");
      await reject(() => insert("stage_documents", { ...renjaTeam, id: "sk-lain", opdId: "pendidikan" }), "42501");
      await insert("stage_documents", renjaTeam);
      assert.equal((await row("select status from public.stage_documents where id='sk-pupr'")).status, "Draf");
      await attach("documentId", "sk-pupr", "documents");
      await update("stage_documents", "sk-pupr", { status: "Ditetapkan", decreeNumber: "SK 050/03/2027" });
      const sk = await row(`select status, "approvedBy" from public.stage_documents where id='sk-pupr'`);
      assert.deepEqual([sk.status, sk.approvedBy], ["Ditetapkan", ids.kepala]);
    });

    await check("each PD's operator is its Tim Penyusun Renja: it drafts the Rancangan Awal, and only its Kepala PD sets it", async () => {
      await decided("se-renja", "2027", null);
      await decided("sop-rkpd-renja", "2027", null);
      await authenticated();
      const awal = {
        id: "awal",
        stageId: "rancangan-renja-pd",
        year: "2027",
        opdId: "pupr",
        title: "Rancangan Awal Renja PUPR 2027",
      };
      // Tim baru dapat menyusun setelah SK Tim Penyusun ditetapkan Kepala PD.
      await as("penyusun");
      await reject(() => insert("stage_documents", awal), "P0001");
      // SK Tim tetap disusun perangkat daerah, bukan tim yang dibentuknya.
      await reject(
        () => insert("stage_documents", { id: "sk", stageId: "sk-tim-renja-pd", year: "2027", opdId: "pupr", title: "SK Tim" }),
        "42501",
      );
      await as("kepala");
      await insert("stage_documents", { id: "sk", stageId: "sk-tim-renja-pd", year: "2027", opdId: "pupr", title: "SK Tim" });
      await attach("documentId", "sk", "documents");
      await update("stage_documents", "sk", { status: "Ditetapkan", decreeNumber: "SK 050/03/2027" });

      // Rancangan Awal disusun Tim Penyusun Renja: operator PD-nya, dibantu akun anggota tambahan.
      // Kepala PD menetapkan, bukan menyusun; operator dan anggota PD lain ditolak.
      await as("kepala");
      await reject(() => insert("stage_documents", { ...awal, id: "awal-kepala" }), "42501");
      await as("other");
      await reject(() => insert("stage_documents", { ...awal, id: "awal-lain" }), "42501");
      await as("penyusun");
      await reject(() => insert("stage_documents", { ...awal, id: "awal-lain", opdId: "pendidikan" }), "42501");
      await as("operator");
      await insert("stage_documents", awal);
      await reject(() => update("stage_documents", "awal", { status: "Diajukan" }), "23514");
      await as("penyusun");
      await update("stage_documents", "awal", { title: "Rancangan Awal Renja PUPR 2027 (lengkap)" });
      await attach("documentId", "awal", "documents");
      await as("operator");
      await update("stage_documents", "awal", { status: "Diajukan" });
      await reject(() => update("stage_documents", "awal", { status: "Ditetapkan" }), "42501");
      await as("kepala");
      await update("stage_documents", "awal", { status: "Ditetapkan", decreeNumber: "Rancangan Awal 2027" });
      const history = (await row("select history from public.stage_documents where id='awal'")).history as {
        to: string;
        role: string;
      }[];
      assert.deepEqual(
        history.map((h) => [h.to, h.role]),
        [
          ["Draf", "Operator OPD"],
          ["Diajukan", "Operator OPD"],
          ["Ditetapkan", "Kepala OPD"],
        ],
      );

      // Akun tim hanya membaca PD-nya sendiri dan tidak mengubah data operasional.
      await as("penyusun");
      assert.equal(await count(`select * from public.activities where "opdId" <> 'pupr'`), 0);
      assert.ok(await count(`select * from public.activities where "opdId" = 'pupr'`));
      assert.equal(await count(`select * from public.stage_documents where "opdId" = 'pupr'`), 2);
      const [activity] = (await db.query<{ id: string }>(`select id from public.activities where "opdId" = 'pupr' limit 1`)).rows;
      await reject(() => update("activities", activity.id, { physical: 99 }), "40001");
      await reject(
        () => insert("kskk_reports", { id: "lap", opdId: "pupr", period: "2027-01" }),
        "42501",
      );
      await reject(() => insert("stage_documents", { id: "akhir", stageId: "rancangan-akhir-renja-pd", year: "2027", opdId: "pupr", title: "Rancangan Akhir" }), "42501");
    });

    await check("Bappeda only verifies the Kepala PD's Rancangan Akhir and submits it; the Bupati opens it and sets it as the Renja PD", async () => {
      await decided("rancangan-renja-pd", "2027", "pupr");
      await authenticated();
      const akhir = {
        id: "akhir",
        stageId: "rancangan-akhir-renja-pd",
        year: "2027",
        opdId: "pupr",
        title: "Rancangan Akhir Renja PUPR 2027",
      };
      // Rancangan Akhir hasil Forum Konsultasi Publik & Musrenbang diunggah Kepala PD, bukan operator.
      await as("operator");
      await reject(() => insert("stage_documents", { ...akhir, id: "akhir-op" }), "42501");
      // Penetapan Renja PD belum terbuka sebelum Rancangan Akhir terverifikasi.
      await as("bappeda");
      await reject(
        () => insert("stage_documents", { id: "renja-manual", stageId: "renja-pd", year: "2027", opdId: "pupr", title: "Renja" }),
        "P0001",
      );
      await as("kepala");
      await insert("stage_documents", { ...akhir, approvedBy: ids.kepala, sourceId: "renja-manual", status: "Draf" });
      const fresh = await row(`select "approvedBy", "sourceId" from public.stage_documents where id='akhir'`);
      assert.deepEqual([fresh.approvedBy, fresh.sourceId], [null, null]);
      await reject(() => update("stage_documents", "akhir", { status: "Diajukan" }), "23514");
      await attach("documentId", "akhir", "documents");
      await update("stage_documents", "akhir", { status: "Diajukan" });
      await reject(() => update("stage_documents", "akhir", { title: "Changed" }), "42501");
      // Kepala PD tidak menetapkan Rancangan Akhir: Bappeda memverifikasi lebih dahulu.
      await reject(() => update("stage_documents", "akhir", { status: "Ditetapkan" }), "23514");
      await reject(() => update("stage_documents", "akhir", { status: "Diverifikasi" }), "42501");
      await as("bappeda");
      await reject(() => update("stage_documents", "akhir", { status: "Revisi" }), "23514");
      await update("stage_documents", "akhir", {
        status: "Revisi",
        reviewNote: "Program prioritas belum selaras dengan RKPD.",
      });
      await as("operator");
      await reject(() => update("stage_documents", "akhir", { title: "Changed" }), "42501");
      await as("kepala");
      await update("stage_documents", "akhir", { title: "Rancangan Akhir Renja PUPR 2027 (revisi)" });
      await update("stage_documents", "akhir", { status: "Diajukan" });
      await as("other");
      assert.equal(await count("select * from public.stage_documents where id='akhir'"), 0);
      // Bappeda memverifikasi Rancangan Akhir, tidak menetapkannya.
      await as("bappeda");
      await reject(() => update("stage_documents", "akhir", { status: "Ditetapkan" }), "23514");
      await update("stage_documents", "akhir", { status: "Diverifikasi", reviewNote: "Selaras dengan RKPD 2027." });
      const history = (await row("select history from public.stage_documents where id='akhir'")).history as {
        to: string;
        name: string;
      }[];
      assert.deepEqual(
        history.map((h) => h.to),
        ["Draf", "Diajukan", "Revisi", "Diajukan", "Diverifikasi"],
      );
      assert.equal(history[2].name, "bappeda");
      // Setelah diverifikasi, Rancangan Akhir hanya diputuskan Bupati melalui Penetapan Renja PD.
      await reject(
        () => update("stage_documents", "akhir", { status: "Revisi", reviewNote: "Tarik kembali." }),
        "42501",
      );
      await as("bupati");
      await reject(() => update("stage_documents", "akhir", { status: "Ditetapkan" }), "42501");

      // Verifikasi Bappeda mengajukan Penetapan Renja PD kepada Bupati dengan berkas Rancangan Akhir.
      const submitted = await row(
        `select * from public.stage_documents where "stageId"='renja-pd' and year='2027' and "opdId"='pupr'`,
      );
      const renja = String(submitted.id);
      assert.equal(submitted.status, "Diajukan");
      assert.equal(submitted.sourceId, "akhir");
      assert.equal(submitted.submittedBy, ids.bappeda);
      assert.equal(submitted.title, "Keputusan Bupati tentang Renja PD Dinas PUPR TA 2027");
      assert.deepEqual(
        (submitted.history as { to: string; role: string }[]).map((h) => [h.to, h.role]),
        [["Diajukan", "Bappeda"]],
      );
      assert.equal(
        await count(`select * from public.notifications where route = $1 and title = 'DIAJUKAN'`, [`/alur-kerja?doc=${renja}`]),
        1,
      );
      // Bupati membuka berkas Rancangan Akhir, tetapi tidak mengunggah berkas.
      assert.equal(await count(`select * from public.evidence where "documentId" = 'akhir'`), 1);
      await reject(() => attach("documentId", renja, "documents"), "42501");
      await reject(() => update("stage_documents", renja, { status: "Revisi" }), "23514");
      // Dikembalikan Bupati: Rancangan Akhir kembali ke Kepala PD dengan catatan Bupati.
      await update("stage_documents", renja, { status: "Revisi", reviewNote: "Nomenklatur program perlu disesuaikan." });
      const returned = await row(`select status, "reviewNote", history from public.stage_documents where id='akhir'`);
      assert.equal(returned.status, "Revisi");
      assert.equal(returned.reviewNote, "Nomenklatur program perlu disesuaikan.");
      const back = (returned.history as { to: string; role: string; note: string }[]).at(-1)!;
      assert.deepEqual([back.to, back.role], ["Revisi", "Pimpinan Daerah"]);
      assert.match(back.note, /^Dikembalikan Bupati: Nomenklatur/);
      // Bappeda tidak mengajukan ulang sendiri, dan tidak dapat mengganti berkas asal.
      await as("bappeda");
      await update("stage_documents", renja, { title: "Keputusan Bupati tentang Renja PD PUPR 2027 (perbaikan)", sourceId: null });
      assert.equal((await row(`select "sourceId" from public.stage_documents where id=$1`, [renja])).sourceId, "akhir");
      await reject(() => update("stage_documents", renja, { status: "Diajukan" }), "42501");
      // Kepala PD memperbaiki; verifikasi ulang Bappeda mengajukannya kembali kepada Bupati.
      await as("kepala");
      await update("stage_documents", "akhir", { title: "Rancangan Akhir Renja PUPR 2027 (perbaikan Bupati)" });
      await update("stage_documents", "akhir", { status: "Diajukan" });
      await as("bappeda");
      await update("stage_documents", "akhir", { status: "Diverifikasi" });
      const resubmitted = await row("select status, history from public.stage_documents where id=$1", [renja]);
      assert.equal(resubmitted.status, "Diajukan");
      assert.deepEqual(
        (resubmitted.history as { to: string; role: string }[]).map((h) => [h.to, h.role]),
        [
          ["Diajukan", "Bappeda"],
          ["Revisi", "Pimpinan Daerah"],
          ["Diajukan", "Bappeda"],
        ],
      );
      await as("kepala");
      await reject(() => update("stage_documents", renja, { status: "Ditetapkan" }), "42501");
      await as("bappeda");
      await reject(() => update("stage_documents", renja, { status: "Ditetapkan" }), "42501");
      // Bupati menetapkan; Rancangan Akhir ikut ditetapkan Bupati dengan nomor yang sama.
      await as("bupati");
      await update("stage_documents", renja, { status: "Ditetapkan", decreeNumber: "Kepbup 050/12/2026" });
      const done = await row("select * from public.stage_documents where id=$1", [renja]);
      assert.equal(done.status, "Ditetapkan");
      assert.equal(done.decreeNumber, "Kepbup 050/12/2026");
      assert.equal(done.approvedBy, ids.bupati);
      const source = await row("select * from public.stage_documents where id='akhir'");
      assert.deepEqual(
        [source.status, source.decreeNumber, source.approvedBy, source.verifiedBy],
        ["Ditetapkan", "Kepbup 050/12/2026", ids.bupati, ids.bappeda],
      );
      const decree = (source.history as { to: string; role: string; note: string }[]).at(-1)!;
      assert.deepEqual([decree.to, decree.role], ["Ditetapkan", "Pimpinan Daerah"]);
      assert.match(decree.note, /Nomor Kepbup 050\/12\/2026$/);
      assert.ok(
        await count(`select * from public.notifications where route = '/alur-kerja?doc=akhir' and title = 'DITETAPKAN'`),
      );
      assert.ok(
        await count(`select * from public.notifications where route = $1 and title = 'DITETAPKAN'`, [`/alur-kerja?doc=${renja}`]),
      );
      await as("operator");
      await reject(() => update("stage_documents", renja, { title: "Late edit" }), "42501");
      const deleted = await db.query("delete from public.evidence where id='file-akhir' returning id");
      assert.equal(deleted.rows.length, 0);
      // ROK for TA 2027 opens once the Renja PD is approved.
      await insert("activities", {
        id: "act-2027",
        code: "ROK-2027-001",
        opdId: "pupr",
        program: "Program",
        name: "Kegiatan 2027",
        budget: 1,
        start: "2027-01-01",
        deadline: "2027-12-31",
        year: "2027",
      });
      await as("other");
      await reject(
        () =>
          insert("activities", {
            id: "act-2027-b",
            code: "ROK-2027-002",
            opdId: "pendidikan",
            program: "Program",
            name: "Kegiatan 2027",
            budget: 1,
            start: "2027-01-01",
            deadline: "2027-12-31",
            year: "2027",
          }),
        "P0001",
      );
    });

    await check("Admin can force-open a gate with a recorded reason", async () => {
      await authenticated();
      const unlock = {
        id: "unlock-1",
        stageId: "usulan-ssh",
        year: "2027",
        opdId: "pupr",
        reason: "SK Tim SSH ditetapkan di luar sistem.",
      };
      await as("operator");
      await reject(() => insert("stage_unlocks", unlock), "42501");
      await as("admin");
      await insert("stage_unlocks", unlock);
      assert.equal(
        (await row("select created_by from public.stage_unlocks where id='unlock-1'")).created_by,
        ids.admin,
      );
      await reject(
        () => rpc([{ table: "stage_unlocks", operation: "delete", id: "unlock-1", version: 1 }]),
        "42501",
      );
      await as("operator");
      await insert("stage_documents", {
        id: "ssh",
        stageId: "usulan-ssh",
        year: "2027",
        opdId: "pupr",
        title: "Usulan SSH PUPR",
      });
      await as("other");
      await reject(
        () =>
          insert("stage_documents", {
            id: "ssh-2",
            stageId: "usulan-ssh",
            year: "2027",
            opdId: "pendidikan",
            title: "Usulan SSH",
          }),
        "P0001",
      );
    });

    await check("kabupaten-wide stages wait for every OPD's prerequisite", async () => {
      const gate = async () =>
        (await row("select private.stage_gate_open('lkpd','2026',null) as open")).open;
      assert.equal(await gate(), false);
      const opds = (await db.query<{ id: string }>("select id from public.opd")).rows;
      for (const { id } of opds.slice(1)) await decided("lk-opd", "2026", id);
      assert.equal(await gate(), false);
      await decided("lk-opd", "2026", opds[0].id);
      assert.equal(await gate(), true);
    });

    await check("only Admin changes stage deadlines", async () => {
      await authenticated();
      await as("admin");
      await update("stages", "renja-pd", { dueDay: 31 });
      await reject(() => update("stages", "renja-pd", { name: "Changed" }), "42501");
      await as("operator");
      await reject(() => update("stages", "renja-pd", { dueDay: 1 }), "40001");
      await as("admin");
      await update("settings", "global", { weights: [40, 20, 20, 20], ewsThresholds: [3, 8, 15] });
      await as("bupati");
      await reject(() => update("settings", "global", { weights: [25, 25, 25, 25] }), "40001");
    });

    await check("Bappeda and BPKAD read every OPD but do not change activities", async () => {
      await authenticated();
      await as("bappeda");
      assert.equal(await count("select * from public.activities"), 156);
      await reject(() => update("activities", "act-1", { note: "x" }), "40001");
      assert.equal(await count("select * from public.kskk_decisions"), 0);
    });

    await check("Sekda reads every OPD but does not change activities", async () => {
      await authenticated();
      await as("sekda");
      assert.equal(await count("select * from public.activities"), 156);
      await reject(() => update("activities", "act-1", { note: "x" }), "40001");
    });

    await check("Laporan KSKK PD is computed from system data and evaluated by D09", async () => {
      await authenticated();
      await as("operator");
      await insert("kskk_reports", {
        id: "report",
        opdId: "pupr",
        period: "2026-11",
        note: "Kendala cuaca.",
        value: 99,
      });
      let report = await row(`select *, "dueDate"::text as due from public.kskk_reports where id='report'`);
      assert.equal(report.value, null);
      assert.equal(report.due, "2026-12-10");
      await reject(() => update("kskk_reports", "report", { status: "Dikirim" }), "42501");
      await as("kepala");
      await update("kskk_reports", "report", { status: "Dikirim", value: 99 });
      report = await row("select * from public.kskk_reports where id='report'");
      const live = await row("select * from private.kskk_indicators('pupr','2026')");
      assert.equal(Number(report.budget), Number(Number(live.budget).toFixed(2)));
      assert.equal(Number(report.activities), Number(live.total));
      const expected =
        (Number(report.budget) + Number(report.physical) + Number(report.speed) + Number(report.accuracy)) / 4;
      assert.ok(Math.abs(Number(report.value) - expected) < 0.02);
      await as("operator");
      await reject(() => update("kskk_reports", "report", { note: "Edit" }), "42501");
      await as("d09");
      await reject(() => update("kskk_reports", "report", { status: "Draf" }), "23514");
      await reject(() => update("kskk_reports", "report", { status: "Dievaluasi" }), "23514");
      await update("kskk_reports", "report", {
        status: "Dievaluasi",
        category: "Perlu Perhatian",
        recommendation: "Percepat realisasi fisik.",
      });
      await reject(() => update("kskk_reports", "report", { recommendation: "x" }), "42501");
      await as("operator");
      assert.ok(
        await count("select * from public.notifications where route like '/evaluasi?tab=laporan%'"),
      );
    });

    await check("SQL report indicators match the dashboard scoring", async () => {
      const activities = (
        await db.query<Activity>(`select a.*, coalesce((select jsonb_agg(e) from public.evidence e where e."activityId" = a.id), '[]') as evidence from public.activities a where year = '2026'`)
      ).rows.map((a) => ({
        ...a,
        budget: Number(a.budget),
        physical: Number(a.physical),
        financial: Number(a.financial),
        // PostgREST returns dates as YYYY-MM-DD strings; PGlite returns Date objects.
        deadline: (a.deadline as unknown as Date).toISOString().slice(0, 10),
      }));
      const orgs = (await db.query<Organization>("select * from public.opd")).rows;
      for (const org of organizationScores(orgs, activities)) {
        const sql = await row("select * from private.kskk_indicators($1,'2026')", [org.id]);
        const values = [sql.budget, sql.physical, sql.speed, sql.accuracy].map((v) => Number(v ?? 0));
        values.forEach((v, i) => assert.ok(Math.abs(v - org.scores[i]) < 1e-6, `${org.id} aspek ${i}`));
      }
    });

    await check("rewards and sanctions need a Keputusan Bupati", async () => {
      await authenticated();
      const proposal = {
        id: "award",
        kind: "Penghargaan",
        period: "2026-11",
        opdId: "pupr",
        basis: "Nilai KSKK tertinggi periode November.",
      };
      await as("kepala");
      await reject(() => insert("kskk_decisions", proposal), "42501");
      await as("admin");
      await insert("kskk_decisions", proposal);
      await as("d09");
      await reject(
        () => update("kskk_decisions", "award", { status: "Ditetapkan", decreeNumber: "1" }),
        "40001",
      );
      await as("bupati");
      await reject(() => update("kskk_decisions", "award", { status: "Ditetapkan" }), "23514");
      await reject(
        () => update("kskk_decisions", "award", { status: "Ditetapkan", decreeNumber: "Kepbup 1" }),
        "23514",
      );
      await attach("decisionId", "award", "decisions");
      await reject(
        () =>
          update("kskk_decisions", "award", {
            status: "Ditetapkan",
            decreeNumber: "Kepbup 1",
            basis: "Changed",
          }),
        "42501",
      );
      await update("kskk_decisions", "award", { status: "Ditetapkan", decreeNumber: "Kepbup 1" });
      assert.equal(
        (await row("select status from public.kskk_decisions where id='award'")).status,
        "Ditetapkan",
      );
      await reject(() => update("kskk_decisions", "award", { decreeNumber: "Kepbup 2" }), "42501");
      await as("other");
      assert.equal(await count("select * from public.kskk_decisions"), 0);
      await as("operator");
      assert.equal(await count("select * from public.kskk_decisions"), 1);
    });

    await check("RPJMD and Renstra belong to the KDH term: one set per inauguration year", async () => {
      await authenticated();
      const sk = { id: "rpjmd-sk", stageId: "rpjmd-tim", year: "2025", title: "SK Tim Penyusun RPJMD" };
      // Tanpa tanggal pelantikan, siklusnya belum ada.
      await as("bappeda");
      await reject(() => insert("stage_documents", sk), "23514");
      await reject(() => update("settings", "global", { inaugurationDate: "2025-02-20" }));
      await as("admin");
      await update("settings", "global", { inaugurationDate: "2025-02-20" });
      await as("bappeda");
      await reject(() => insert("stage_documents", { ...sk, year: "2027" }), "23514");
      await insert("stage_documents", sk);
      await attach("documentId", "rpjmd-sk", "documents");
      await update("stage_documents", "rpjmd-sk", { status: "Diajukan" });
      assert.equal(await count(`select 1 from public.notifications where text like '%Periode KDH 2025 diajukan%'`), 1);
      await as("bupati");
      await update("stage_documents", "rpjmd-sk", { status: "Ditetapkan", decreeNumber: "Kepbup 1/2025" });
      // Langkah berikutnya terbuka; langkah sesudahnya masih terkunci.
      await as("bappeda");
      await insert("stage_documents", { ...sk, id: "awal", stageId: "rpjmd-rancangan-awal" });
      await reject(() => insert("stage_documents", { ...sk, id: "musrenbang", stageId: "rpjmd-musrenbang" }), "P0001");
      // Tahapan tahunan tidak terikat tahun pelantikan.
      await as("kepala");
      await insert("stage_documents", { id: "ds", stageId: "data-sektoral-rencana", year: "2026", opdId: "pupr", title: "Rencana" });
    });

    await check("Renstra: reviewers return or pass the PD's draft; the Perbup waits for the Perda RPJMD", async () => {
      await db.exec(`update public.settings set "inaugurationDate" = '2025-02-20' where id = 'global'`);
      for (const step of ["renstra-tim", "renstra-rancangan-awal", "renstra-rancangan", "renstra-forum", "renstra-rancangan-akhir"])
        await decided(step, "2025", "pupr");
      await decided("renstra-se", "2025", null);
      await authenticated();
      const doc = (id: string, stageId: string) => ({ id, stageId, year: "2025", opdId: "pupr", title: id });
      await as("kepala");
      await reject(() => insert("stage_documents", doc("reviu", "renstra-reviu")), "P0001");
      await insert("stage_documents", doc("verifikasi", "renstra-verifikasi"));
      await attach("documentId", "verifikasi", "documents");
      await update("stage_documents", "verifikasi", { status: "Diajukan" });
      await reject(() => update("stage_documents", "verifikasi", { status: "Ditetapkan" }), "42501");
      await as("bappeda");
      await update("stage_documents", "verifikasi", { status: "Revisi", reviewNote: "Selaraskan target dengan RPJMD." });
      await as("kepala");
      await update("stage_documents", "verifikasi", { status: "Diajukan" });
      await as("bappeda");
      await update("stage_documents", "verifikasi", { status: "Ditetapkan" });
      await as("kepala");
      await insert("stage_documents", doc("reviu", "renstra-reviu"));
      await attach("documentId", "reviu", "documents");
      await update("stage_documents", "reviu", { status: "Diajukan" });
      await as("apip");
      await update("stage_documents", "reviu", { status: "Ditetapkan" });
      await as("bappeda");
      await reject(() => insert("stage_documents", doc("perbup", "renstra-perbup")), "P0001");
      await db.exec("reset role");
      await decided("rpjmd-perda", "2025", null);
      await authenticated();
      await insert("stage_documents", doc("perbup", "renstra-perbup"));
    });

    await check("relative deadlines: Admin adjusts the offset, never the anchor", async () => {
      await authenticated();
      await as("admin");
      await update("stages", "rpjmd-rancangan-awal", { dueOffset: 60, dueUnit: "hari" });
      await reject(() => update("stages", "rpjmd-rancangan-awal", { dueAnchor: "rpjmd-tim" }), "42501");
      await reject(() => update("stages", "rpjmd-rancangan-awal", { dueOffset: null }), "23514");
      await reject(() => update("stages", "rpjmd-rancangan-awal", { dueMonth: 3, dueDay: 1 }), "23514");
      await as("kepala");
      await reject(() => update("stages", "rpjmd-rancangan-awal", { dueOffset: 90 }));
    });

    await check("APBD Perubahan: KUPA waits for every PD's proposal, the Perda for every reviewed RKA", async () => {
      await decided("apbdp-usulan-dpa", "2026", "pupr");
      await authenticated();
      const kupa = { id: "kupa", stageId: "apbdp-kupa-ppas", year: "2026", title: "KUPA-PPAS Perubahan" };
      await as("bpkad");
      await reject(() => insert("stage_documents", kupa), "P0001");
      await db.exec("reset role");
      await db.exec(`insert into public.stage_documents(id,"stageId",year,"opdId",title,status)
        select 'usulan-' || id, 'apbdp-usulan-dpa', '2026', id, 'Usulan', 'Ditetapkan' from public.opd where id <> 'pupr'`);
      await decided("apbdp-kesepakatan", "2026", null);
      await authenticated();
      await insert("stage_documents", kupa);
      await as("operator");
      await insert("stage_documents", { id: "rka", stageId: "apbdp-rka", year: "2026", opdId: "pupr", title: "RKA Perubahan" });
      await attach("documentId", "rka", "documents");
      await update("stage_documents", "rka", { status: "Diajukan" });
      await as("apip");
      await update("stage_documents", "rka", { status: "Diverifikasi", reviewNote: "Sesuai prioritas daerah." });
      await as("bpkad");
      await update("stage_documents", "rka", { status: "Ditetapkan" });
      await reject(
        () => insert("stage_documents", { id: "perda", stageId: "apbdp-perda", year: "2026", title: "Perda" }),
        "P0001",
      );
    });

    await check("instrument: the responsible role records, its reviewer verifies, and other PD see nothing", async () => {
      await authenticated();
      const record = (id: string, stepId: string, patch: Record<string, unknown> = {}) => ({
        id, stepId, year: "2027", opdId: "pupr", period: "", object: "",
        completedOn: "2026-12-10", document: "Dokumen uji", ...patch,
      });
      const add = (...args: Parameters<typeof record>) => insert("instrument_records", record(...args));
      const standard = "D04.01.01"; // Standar Pelayanan Publik: PD → Pemeriksa D04
      await as("bupati");
      await reject(() => add("a", standard), "42501");
      await as("operator");
      await reject(() => add("a", standard, { opdId: "pendidikan" }), "42501");
      await reject(() => add("a", standard, { opdId: null }), "23514");
      await reject(() => add("a", standard, { completedOn: "2999-01-01" }), "23514");
      await reject(() => add("a", standard, { document: " " }), "23514");
      await reject(() => add("a", standard, { status: "Terverifikasi" }), "23514");
      await add("a", standard);
      await reject(() => add("ganda", standard), "23505");
      await reject(() => update("instrument_records", "a", { year: "2028" }), "42501");
      await update("instrument_records", "a", { document: "SPP 2027" });
      await reject(() => update("instrument_records", "a", { status: "Terverifikasi" }), "42501");

      // Periode mengikuti frekuensi; objek wajib untuk langkah yang dicatat per paket atau desa.
      await reject(() => add("t", "D04.01.05"), "23514");
      await reject(() => add("t", "D04.01.05", { period: "T5" }), "23514");
      await add("t1", "D04.01.05", { period: "T1" });
      await add("t2", "D04.01.05", { period: "T2" });
      await reject(() => add("p", "D03.04.04", { period: "03" }), "23514");
      await add("p1", "D03.04.04", { period: "03", object: "Jalan A" });
      await add("p2", "D03.04.04", { period: "03", object: "Jalan B" });
      await reject(() => add("p3", "D03.04.04", { period: "03", object: "jalan a " }), "23505");
      await reject(() => add("o", standard, { object: "Tidak perlu" }), "23514");

      await as("d04");
      await reject(() => update("instrument_records", "a", { status: "Terverifikasi" }), "23514");
      await as("operator");
      await attach("instrumentRecordId", "a", "instruments");
      await as("d04");
      await reject(() => update("instrument_records", "a", { status: "Dikembalikan", reviewNote: " " }), "23514");
      await update("instrument_records", "a", { status: "Dikembalikan", reviewNote: "Lengkapi biaya layanan." });
      await as("operator");
      assert.equal(
        await count(`select 1 from public.notifications where text like '%Lengkapi biaya layanan.%' and "opdId" = 'pupr'`),
        1,
      );
      await as("operator");
      await update("instrument_records", "a", { status: "Dilaporkan" });
      await as("d04");
      await reject(
        () => update("instrument_records", "a", { status: "Terverifikasi", document: "Diganti" }),
        "42501",
      );
      await update("instrument_records", "a", { status: "Terverifikasi" });
      await reject(() => update("instrument_records", "a", { document: "Ubah" }), "42501");
      await reject(() => db.query("delete from public.instrument_records where id = 'a'"), "42501");
      const file = await db.query("delete from public.evidence where id = 'file-a'");
      assert.equal(file.affectedRows, 0);

      // SPIP diperiksa Pemeriksa D08.
      await as("operator");
      await add("s", "D08.02.01");
      await attach("instrumentRecordId", "s", "instruments");
      await as("kepala");
      await reject(() => update("instrument_records", "s", { status: "Terverifikasi" }), "42501");
      await as("d08");
      await update("instrument_records", "s", { status: "Terverifikasi" });

      await as("other");
      assert.equal(await count("select 1 from public.instrument_records"), 0);
      assert.equal(await count(`select 1 from public.evidence where "instrumentRecordId" is not null`), 0);

      // Langkah se-kabupaten terbaca semua akun.
      await as("sekda");
      await add("k", "D01.03.08", { opdId: null });
      await as("other");
      assert.equal(await count("select 1 from public.instrument_records"), 1);
    });

    await check("instrument: only the administrator edits steps and corrects verified records", async () => {
      await authenticated();
      for (const user of ["d04", "kepala", "bupati"] as const) {
        await as(user);
        await reject(() => update("instrument_steps", "D04.01.01", { name: "Ubah" }), "40001");
      }
      await as("admin");
      await update("instrument_steps", "D04.01.01", { name: "Standar Pelayanan", dueMonth: 3, dueDay: 1 });
      await reject(() => update("instrument_steps", "D04.01.01", { scope: "daerah" }), "23514");
      await reject(() => update("instrument_steps", "D04.01.01", { sort: 1 }), "42501");
      await reject(() => db.query("delete from public.instrument_steps where id = 'D04.01.01'"), "42501");

      await as("operator");
      await insert("instrument_records", {
        id: "a", stepId: "D04.01.01", year: "2027", opdId: "pupr", completedOn: "2026-12-10", document: "SPP",
      });
      await attach("instrumentRecordId", "a", "instruments");
      await as("kepala");
      await reject(() => update("instrument_records", "a", { status: "Terverifikasi" }), "42501");
      await as("d04");
      await update("instrument_records", "a", { status: "Terverifikasi" });
      await as("admin");
      await reject(() => update("instrument_steps", "D04.01.01", { frequency: "triwulan" }), "23514");
      await update("instrument_records", "a", { document: "SPP dikoreksi", note: "Nomor diperbaiki" });
      const fixed = await row("select status, document, history from public.instrument_records where id = 'a'");
      assert.deepEqual([fixed.status, fixed.document], ["Terverifikasi", "SPP dikoreksi"]);
      assert.match(JSON.stringify(fixed.history), /dikoreksi Administrator/);
      await db.query("delete from public.evidence where id = 'file-a'");
      await db.query("delete from public.instrument_records where id = 'a'");
      assert.equal(await count("select 1 from public.instrument_records"), 0);
      assert.equal(await count("select 1 from public.audit_logs where table_name = 'instrument_records'"), 4);
      // Langkah yang dinonaktifkan tidak dapat dicatat lagi.
      await update("instrument_steps", "D04.01.02", { active: false });
      await as("operator");
      await reject(
        () => insert("instrument_records", {
          id: "b", stepId: "D04.01.02", year: "2027", opdId: "pupr", completedOn: "2026-12-10", document: "Foto",
        }),
        "23514",
      );
    });

    await check("instrument scores: reviewers score their own dimension, and blanks never become zero", async () => {
      await authenticated();
      const add = (id: string, stepId: string, patch: Record<string, unknown> = {}) =>
        insert("instrument_scores", { id, stepId, year: "2027", opdId: "pupr", speed: 100, accuracy: 100, ...patch });
      for (const user of ["operator", "kepala", "bupati", "apip"] as const) {
        await as(user);
        await reject(() => add("a", "D04.01.01"), "42501");
      }
      await as("d04");
      // Skor hanya 100, 50, atau 0; ketepatan di bawah 100 dan langkah yang tidak berlaku wajib beralasan.
      await reject(() => add("a", "D04.01.01", { speed: 75 }), "23514");
      await reject(() => add("a", "D04.01.01", { speed: null, accuracy: null }), "23514");
      await reject(() => add("a", "D04.01.01", { accuracy: 50 }), "23514");
      await reject(() => add("a", "D04.01.01", { applicable: false, speed: null, accuracy: null }), "23514");
      await reject(() => add("a", "D04.01.01", { applicable: false, note: "Bukan unit layanan" }), "23514");
      await add("a", "D04.01.01", { accuracy: null });
      await reject(() => add("ganda", "D04.01.01"), "23505");
      assert.equal((await row("select accuracy from public.instrument_scores where id = 'a'")).accuracy, null);
      await update("instrument_scores", "a", { accuracy: 50, note: "Biaya layanan belum dimuat." });
      const scored = await row("select history from public.instrument_scores where id = 'a'");
      assert.match(JSON.stringify(scored.history), /Kecepatan 100 · Ketepatan 50/);
      await reject(() => update("instrument_scores", "a", { opdId: "pendidikan" }), "42501");

      // Cakupan langkah menentukan unitnya, termasuk langkah yang dicatat pada tahapan lain.
      await as("d01");
      await reject(() => add("k", "D01.01.01"), "23514");
      await add("k", "D01.01.01", { opdId: null });
      await reject(() => add("r", "D01.02.01", { opdId: null }), "23514");
      await add("r", "D01.02.01", { speed: null, accuracy: null, applicable: false, note: "Tenggat di luar tahun kerja" });
      await as("admin");
      await reject(() => add("x", "D10.01.01"), "23514");

      // Langkah berkala dinilai per periode, langkah per paket dinilai per catatannya.
      await as("d04");
      await reject(() => add("t", "D04.01.05", { period: "S1" }), "23514");
      await reject(() => add("t", "D01.02.02", { period: "T1" }), "42501");
      await add("t1", "D04.01.05", { period: "T1" });
      await as("operator");
      for (const [id, year] of [["p1", "2027"], ["p0", "2026"]])
        await insert("instrument_records", {
          id, stepId: "D03.04.04", year, opdId: "pupr", period: "03", object: "Jalan A",
          completedOn: "2026-12-10", document: "Laporan",
        });
      await as("d03");
      await reject(() => add("p", "D03.04.04", { recordId: "p0" }), "23514");
      await reject(() => add("p", "D04.01.01", { recordId: "p1" }), "42501");
      await add("p", "D03.04.04", { recordId: "p1" });
      await as("admin");
      await reject(() => update("instrument_steps", "D04.01.05", { frequency: "tahunan" }), "23514");

      // PD membaca skornya sendiri dan skor se-kabupaten, tanpa dapat mengubahnya.
      await as("operator");
      assert.equal(await count("select 1 from public.instrument_scores"), 5);
      await reject(() => update("instrument_scores", "a", { accuracy: 100 }), "40001");
      // Skor ikut terhapus bersama catatannya.
      await db.query("delete from public.instrument_records where id = 'p1'");
      assert.equal(await count("select 1 from public.instrument_scores"), 4);
      await as("other");
      assert.equal(await count("select 1 from public.instrument_scores"), 1);
      await as("d04");
      await db.query("delete from public.instrument_scores where id = 'a'");
      assert.equal(await count("select 1 from public.instrument_scores"), 3);
    });

    await check("instrument scores: the scope list covers every linked step exactly once", async () => {
      const stages = (await db.query<{ id: string; scope: string }>("select id, scope from public.stages")).rows;
      const links = (await db.query<{ id: string; scope: string }>("select id, scope from private.instrument_links")).rows;
      const own = (await db.query<{ id: string }>("select id from public.instrument_steps")).rows.map((r) => r.id);
      const all = Object.values(steps).flat().map((s) => s.id);
      assert.deepEqual([...own, ...links.map((l) => l.id)].sort(), [...all].sort());
      for (const { id, scope } of links) assert.equal(linkedScope(id, stages as Stage[]), scope, id);
    });

    await check("villages: the assigned PD reports step by step and its Kepala verifies with evidence", async () => {
      await authenticated();
      const village = { id: "desa-a", name: "Contoh A", district: "Contoh", opdId: "pupr" };
      // Daftar desa dikelola Admin.
      for (const user of ["kepala", "bappeda", "bupati"] as const) {
        await as(user);
        await reject(() => insert("villages", village), "42501");
      }
      await as("admin");
      await insert("villages", village);
      await insert("villages", { ...village, id: "desa-b", name: "Contoh B", opdId: "pendidikan" });
      await reject(() => insert("villages", { ...village, id: "ganda" }), "23505");

      const report = (id: string, stageId: string, villageId = "desa-a") => ({
        id, villageId, stageId, year: "2027", completedOn: "2026-10-12",
      });
      await as("d01");
      await reject(() => insert("village_progress", report("m", "musdes")), "42501");
      await as("other");
      await reject(() => insert("village_progress", report("m", "musdes")));
      await as("operator");
      assert.equal(await count("select 1 from public.villages"), 1);
      await reject(() => insert("village_progress", report("r", "rkpdes")), "23514");
      await reject(() => insert("village_progress", { ...report("m", "musdes"), completedOn: "2999-01-01" }), "23514");
      await reject(() => insert("village_progress", report("x", "se-renja")), "23514");
      await reject(() => insert("village_progress", { ...report("m", "musdes"), status: "Terverifikasi" }), "23514");
      await insert("village_progress", report("m", "musdes"));
      await insert("village_progress", report("r", "rkpdes"));
      await reject(() => update("village_progress", "m", { year: "2028" }), "42501");
      await reject(
        () => db.query("delete from public.village_progress where id = 'm'"),
        "23514",
      );
      // Verifikasi: hanya Kepala PD pembina, dengan bukti, dan berurutan.
      await reject(() => update("village_progress", "m", { status: "Terverifikasi" }), "42501");
      await as("kepala");
      await reject(() => update("village_progress", "m", { status: "Terverifikasi" }), "23514");
      await as("operator");
      await attach("villageProgressId", "m", "villages");
      await attach("villageProgressId", "r", "villages");
      await as("kepala");
      await reject(() => update("village_progress", "r", { status: "Terverifikasi" }), "23514");
      await reject(
        () => update("village_progress", "m", { status: "Terverifikasi", completedOn: "2026-10-01" }),
        "42501",
      );
      await update("village_progress", "m", { status: "Terverifikasi" });
      await reject(() => update("village_progress", "r", { status: "Dikembalikan", reviewNote: " " }), "23514");
      await update("village_progress", "r", { status: "Dikembalikan", reviewNote: "Nomor RKPDes keliru." });
      assert.equal(
        await count(`select 1 from public.notifications where text like '%Contoh A%Nomor RKPDes keliru.%' and route = '/perencanaan?section=desa'`),
        1,
      );
      await as("operator");
      await update("village_progress", "r", { status: "Dilaporkan", documentNumber: "RKPDes 01/2026" });
      await reject(() => update("village_progress", "m", { note: "ubah" }), "42501");
      await as("kepala");
      await update("village_progress", "r", { status: "Terverifikasi" });
      const done = await row(`select status, "reviewNote", "verifiedBy", history from public.village_progress where id = 'r'`);
      assert.deepEqual([done.status, done.reviewNote, done.verifiedBy], ["Terverifikasi", "", ids.kepala]);
      assert.deepEqual(
        (done.history as { to: string }[]).map((h) => h.to),
        ["Dilaporkan", "Dikembalikan", "Dilaporkan", "Terverifikasi"],
      );
      // Laporan sebelumnya tidak dapat dikembalikan selama langkah berikutnya terverifikasi.
      await reject(() => update("village_progress", "m", { status: "Dikembalikan", reviewNote: "Cek." }), "23514");
      await reject(() => db.query("delete from public.village_progress where id = 'r'"), "42501");
      // Bukti terverifikasi terkunci; PD lain tidak melihat desa, laporan, maupun buktinya.
      await as("operator");
      assert.equal((await db.query(`delete from public.evidence where id = 'file-r' returning id`)).rows.length, 0);
      await as("other");
      assert.deepEqual(
        [
          await count(`select 1 from public.villages where id = 'desa-a'`),
          await count("select 1 from public.village_progress"),
          await count(`select 1 from public.evidence where "villageProgressId" is not null`),
        ],
        [0, 0, 0],
      );
      await as("bupati");
      assert.equal(await count("select 1 from public.village_progress"), 2);
      // Tahapan desa tidak memakai dokumen tahapan.
      await as("admin");
      await reject(
        () => insert("stage_documents", { id: "salah", stageId: "musdes", year: "2027", title: "Musdes" }),
        "23514",
      );
    });

    await check("OPD records corrective actions; only Admin closes warnings", async () => {
      await authenticated();
      await as("operator");
      await update("warnings", "EW-2026-001", { action: "Menambah tenaga kerja." });
      await reject(() => update("warnings", "EW-2026-001", { resolved: true }), "42501");
      await reject(() => update("warnings", "EW-2026-001", { status: "Warning" }), "42501");
      await as("admin");
      const open = (await row(
        `select w.id from public.warnings w join public.activities a on a.id = w."activityId" where not w.resolved and w.action = '' limit 1`,
      )).id as string;
      await reject(() => update("warnings", open, { resolved: true }), "23514");
      await update("warnings", "EW-2026-001", { resolved: true });
      const closed = await row("select history from public.warnings where id='EW-2026-001'");
      assert.match(JSON.stringify(closed.history), /Ditutup setelah tindakan korektif diverifikasi oleh admin/);
    });

    await check("the EWS engine derives status and escalates warnings", async () => {
      await authenticated();
      await as("operator");
      await update("activities", "act-1", {
        target: 70,
        physical: 40,
        financialTarget: 65,
        financial: 49,
        deadline: "2030-06-30",
      });
      assert.equal((await row("select status from public.activities where id='act-1'")).status, "Critical");
      const open = async () =>
        Object.fromEntries(
          (
            await db.query<{ type: string; status: string }>(
              `select type, status from public.warnings where "activityId"='act-1' and not resolved`,
            )
          ).rows.map((w) => [w.type, w.status]),
        );
      assert.deepEqual(await open(), {
        "Deviasi fisik": "Critical",
        "Deviasi keuangan": "At Risk",
        "Evidence tidak lengkap": "Warning",
      });
      await update("activities", "act-1", { physical: 75, financial: 70 });
      assert.equal((await row("select status from public.activities where id='act-1'")).status, "Warning");
      assert.equal((await open())["Deviasi fisik"], "Critical");
      await attach("activityId", "act-1", "activities");
      assert.equal((await row("select status from public.activities where id='act-1'")).status, "On Track");
      // Tenggat 5 hari lagi: status Warning; lalu lewat tenggat: naik ke Overdue.
      const soon = new Date(Date.now() + 5 * 86400000).toLocaleDateString("en-CA", {
        timeZone: "Asia/Makassar",
      });
      await update("activities", "act-1", { deadline: soon });
      assert.equal((await open())["Deadline kritis"], "Warning");
      await update("activities", "act-1", { deadline: "2026-01-31" });
      assert.equal((await row("select status from public.activities where id='act-1'")).status, "Overdue");
      assert.equal((await open())["Deadline kritis"], "Overdue");
      // Kode status tetap, tetapi riwayat ditulis dalam bahasa Indonesia.
      assert.deepEqual(
        (
          await db.query<{ text: string }>(
            `select e->>'text' as text from public.warnings w, jsonb_array_elements(w.history) e
              where w."activityId"='act-1' and w.type='Deadline kritis' and not w.resolved`,
          )
        ).rows.map((r) => r.text),
        ["Dibuat oleh mesin EWS dengan status Peringatan.", "Status naik dari Peringatan ke Terlambat."],
      );
      await reject(() => db.query("select public.kskk_run_ews(true)"), "42501");
      const first = Number((await row("select public.kskk_run_ews() as n")).n);
      assert.ok(first > 100);
      assert.equal(Number((await row("select public.kskk_run_ews() as n")).n), 0);
      await as("admin");
      assert.equal(Number((await row("select public.kskk_run_ews(true) as n")).n), first);
    });

    await check("pg_cron runs the daily EWS without a user session; users cannot call it directly", async () => {
      // Sesi pemilik tanpa JWT, sama seperti job pg_cron yang dijadwalkan dari SQL Editor.
      const total = Number((await row("select private.kskk_ews_daily() as n")).n);
      assert.ok(total > 100);
      assert.equal(await count("select 1 from public.ews_runs"), 1);
      assert.equal(Number((await row("select private.kskk_ews_daily() as n")).n), 0);
      assert.ok((await count(`select 1 from public.warnings where type = 'Evidence tidak lengkap'`)) > 0);
      await authenticated();
      await as("admin");
      await reject(() => db.query("select private.kskk_ews_daily(true)"), "42501");
      assert.equal(Number((await row("select public.kskk_run_ews() as n")).n), 0);
    });
  } finally {
    await db.close();
  }
});
