// Isian tahapan (instrument_stage_entries): tanggal selesai, bukti, dan kendala per tahap. Hanya tahap hasil akhir
// yang dilaporkan dan diperiksa pemeriksa dimensi; aturan pengisinya sama di SQL dan di src/lib/kskk/tahapan.ts.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { createDatabase } from "./support/database";
import { handledBy, partOfStage, recordedIn } from "../src/lib/kskk/monev-catalog";
import { canFillStage, canReviewStage, entriesFor, stagesByStep, stepAuthor, stepProgress } from "../src/lib/kskk/tahapan";
import type { InstrumentStage, InstrumentStageEntry, InstrumentStep, Profile, Stage } from "../src/lib/supabase/types";

const users = {
  admin: ["Admin KSKK", null],
  bupati: ["Pimpinan Daerah", null],
  sekda: ["Sekretaris Daerah", null],
  bappeda: ["Bappeda", null],
  bpkad: ["BPKAD/TAPD", null],
  apip: ["Inspektorat/APIP", null],
  d01: ["Pemeriksa D01", null],
  d04: ["Pemeriksa D04", null],
  kepala: ["Kepala OPD", "pupr"],
  operator: ["Operator OPD", "pupr"],
  tim: ["Tim Penyusun Renja", "pupr"],
  other: ["Operator OPD", "pendidikan"],
} as const;
type User = keyof typeof users;
const ids = Object.fromEntries(
  Object.keys(users).map((name, i) => [name, `00000000-0000-4000-8000-0000000004${String(i).padStart(2, "0")}`]),
) as Record<User, string>;
const profile = (user: User): Profile => ({
  id: ids[user], name: user, role: users[user][0], opdId: users[user][1], active: true,
});

let db: PGlite;
let state: { instrumentSteps: InstrumentStep[]; stages: Stage[] };
let steps: { id: string; scope: "daerah" | "opd" }[];
before(async () => {
  db = await createDatabase();
  for (const [name, [role, opdId]] of Object.entries(users)) {
    const id = ids[name as User];
    await db.query("insert into auth.users(id,email) values ($1,$2)", [id, `${name}.isian@example.test`]);
    await db.query('update public.profiles set name=$1,role=$2,"opdId"=$3,active=true where id=$4', [name, role, opdId, id]);
  }
  state = {
    instrumentSteps: (await db.query<InstrumentStep>("select * from public.instrument_steps")).rows,
    stages: (await db.query<Stage>("select * from public.stages")).rows,
  };
  steps = (await db.query<{ id: string; scope: "daerah" | "opd" }>(
    `select id, scope from public.instrument_steps union all select id, scope from private.instrument_links order by id`,
  )).rows;
});
after(() => db.close());

const as = (user: User) => db.query("select set_config('request.jwt.claim.sub',$1,true)", [ids[user]]);
const reject = async (sql: string, code: string, params: unknown[] = []) => {
  await db.exec("savepoint expected_error");
  await assert.rejects(db.query(sql, params), (e: { code: string }) => e.code === code, sql);
  await db.exec("rollback to expected_error; release expected_error");
};
const add = (id: string, stage: string, opdId: string | null, completedOn: string, extra: Record<string, string> = {}) => {
  const row = { id, stageId: stage, stepId: stage.split("-")[0], year: "2026", opdId, completedOn, ...extra };
  const cols = Object.keys(row);
  return `insert into public.instrument_stage_entries (${cols.map((c) => `"${c}"`).join(",")}) values (${
    Object.values(row).map((v) => (v === null ? "null" : `'${v}'`)).join(",")})`;
};
/** Isian seperti yang diterima aplikasi dari Supabase: tanggal sebagai teks YYYY-MM-DD. */
const entries = async () =>
  (await db.query<InstrumentStageEntry>(
    `select *, "completedOn"::text as "completedOn" from public.instrument_stage_entries`)).rows;
const entry = async (id: string) =>
  (await db.query<InstrumentStageEntry & { verifiedBy: string | null }>(
    "select * from public.instrument_stage_entries where id=$1", [id])).rows[0];

test("every step has one person in charge, the same in SQL and in the application", async () => {
  const links = (await db.query<{ id: string; stageId: string | null; author: string | null }>(
    `select id, "stageId", author from private.instrument_links order by id`)).rows;
  for (const link of links)
    if (link.id in handledBy) assert.deepEqual([link.stageId, link.author], [null, handledBy[link.id]], link.id);
    else assert.deepEqual([link.stageId, link.author], [recordedIn[link.id]?.[0] ?? partOfStage[link.id], null], link.id);
  assert.equal(steps.length, 173);
  const authors = (await db.query<{ id: string; author: string }>(
    "select id, private.instrument_author(id) author from (select id from public.instrument_steps union all select id from private.instrument_links) s",
  )).rows;
  for (const { id, author } of authors) assert.equal(stepAuthor(id, state), author, id);
  assert.equal(stepAuthor("D01.01.01", state), "BAPPEDA");
  assert.equal(stepAuthor("D01.04.01", state), "BUPATI");
  assert.equal(stepAuthor("D09.01.02", state), "TIM");
});

test("who fills a step's stages matches between SQL and the application for every role and unit", async () => {
  await db.exec("begin");
  for (const user of Object.keys(users) as User[]) {
    for (const unit of ["pupr", "pendidikan"]) {
      await as(user);
      const rows = (await db.query<{ id: string; fills: boolean }>(
        `select id, private.fills_instrument_step(id, case when private.instrument_scope(id) = 'opd' then $1 end) fills
         from (select id from public.instrument_steps union all select id from private.instrument_links) s order by id`, [unit],
      )).rows;
      for (const { id, fills } of rows) {
        const scope = steps.find((s) => s.id === id)!.scope;
        assert.equal(canFillStage(profile(user), id, scope === "opd" ? unit : null, state), fills, `${user} ${unit} ${id}`);
      }
    }
  }
  await db.exec("rollback");
  // Contoh: PD mengisi langkah PD-nya; Bappeda mengisi RPJMD; pemeriksa tidak mengisi, hanya memeriksa.
  assert.ok(canFillStage(profile("operator"), "D04.01.01", "pupr", state));
  assert.ok(!canFillStage(profile("other"), "D04.01.01", "pupr", state));
  assert.ok(canFillStage(profile("bappeda"), "D01.01.01", null, state));
  assert.ok(!canFillStage(profile("kepala"), "D01.01.01", null, state));
  assert.ok(!canFillStage(profile("d04"), "D04.01.01", "pupr", state));
  assert.ok(canReviewStage(profile("d04"), "D04.01.01") && !canReviewStage(profile("d01"), "D04.01.01"));
  assert.ok(canReviewStage(profile("admin"), "D04.01.01") && !canReviewStage(profile("operator"), "D04.01.01"));
});

test("the PD fills its stages, reports the final result, and only the dimension reviewer verifies it", async () => {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    await as("operator");
    // Tahap biasa: tanpa status, tidak diperiksa.
    await db.query(add("a1", "D04.01.01-1", "pupr", "2026-01-20", { document: " Daftar layanan ", obstacle: "Tidak ada" }));
    assert.deepEqual(
      (({ stepId, status, document, history }) => ({ stepId, status, document, history }))(await entry("a1")),
      { stepId: "D04.01.01", status: null, document: "Daftar layanan", history: [] },
    );
    await reject(add("x", "D04.01.01-2", "pupr", "2026-02-20", { status: "Dilaporkan" }), "23514");
    await reject(add("x", "D04.01.01-2", "pupr", "2099-01-01"), "23514"); // melewati hari ini
    await reject(add("x", "D04.01.01-2", null, "2026-02-20"), "23514"); // langkah PD tanpa PD
    await reject(add("x", "D04.01.01-2", "pupr", "2026-02-20", { object: "Paket A" }), "23514"); // tanpa objek
    // Hasil akhir baru dapat dilaporkan setelah semua tahap sebelumnya bertanggal.
    await reject(add("a5", "D04.01.01-5", "pupr", "2026-04-03", { document: "SPP" }), "23514");
    await db.query(add("a2", "D04.01.01-2", "pupr", "2026-02-25"));
    await db.query(add("a3", "D04.01.01-3", "pupr", "2026-03-15"));
    await db.query(add("a4", "D04.01.01-4", "pupr", "2026-03-20"));
    await reject(add("a5", "D04.01.01-5", "pupr", "2026-04-03"), "23514"); // bukti hasil akhir wajib
    await db.query(add("a5", "D04.01.01-5", "pupr", "2026-04-03", { document: "SPP di papan layanan" }));
    const reported = await entry("a5");
    assert.equal(reported.status, "Dilaporkan");
    assert.deepEqual(reported.history.map((h) => [h.from, h.to]), [[null, "Dilaporkan"]]);
    await reject("update public.instrument_stage_entries set year='2027' where id='a1'", "42501");
    await reject("update public.instrument_stage_entries set status='Terverifikasi' where id='a5'", "42501");

    // PD lain dan pemeriksa dimensi lain tidak melihat isian ini.
    await as("other");
    assert.equal((await db.query("select 1 from public.instrument_stage_entries")).rows.length, 0);
    await reject(add("y", "D04.01.01-1", "pupr", "2026-01-20"), "42501");
    await as("d01");
    assert.equal((await db.query("select 1 from public.instrument_stage_entries")).rows.length, 0);

    // Pemeriksa D04 hanya memeriksa hasil akhir: tidak mengisi, tidak mengubah isinya, dan wajib memberi catatan.
    await as("d04");
    assert.equal((await db.query("select 1 from public.instrument_stage_entries")).rows.length, 5);
    await reject(add("z", "D04.01.02-1", "pupr", "2026-01-20"), "42501");
    await reject("update public.instrument_stage_entries set obstacle='x' where id='a1'", "42501");
    await reject(`update public.instrument_stage_entries set status='Terverifikasi', "completedOn"='2026-03-31' where id='a5'`, "42501");
    await reject("update public.instrument_stage_entries set status='Dikembalikan' where id='a5'", "23514");
    await db.query(`update public.instrument_stage_entries set status='Dikembalikan', "reviewNote"=' Foto papan belum ada ' where id='a5'`);
    assert.deepEqual(
      (({ status, reviewNote }) => ({ status, reviewNote }))(await entry("a5")),
      { status: "Dikembalikan", reviewNote: "Foto papan belum ada" },
    );
    await db.exec("reset role");
    const notes = (await db.query<{ text: string }>(`select text from public.notifications where "opdId"='pupr' and title='DIKEMBALIKAN'`)).rows;
    assert.deepEqual(notes.map((n) => n.text), ["Hasil akhir 1.5 Mengumumkan SPP di ruang layanan dan media TA 2026 dikembalikan: Foto papan belum ada"]);
    await db.exec("set local role authenticated");

    // PD memperbaiki dan melaporkan ulang; tahap yang hilang menahan verifikasi.
    await as("operator");
    await db.query(`update public.instrument_stage_entries set document='SPP dan foto papan', status='Dilaporkan' where id='a5'`);
    assert.equal((await entry("a5")).reviewNote, "");
    await db.query("delete from public.instrument_stage_entries where id='a2'");
    await as("d04");
    await reject("update public.instrument_stage_entries set status='Terverifikasi' where id='a5'", "23514");
    await as("operator");
    // Lewat kskk_apply_changes seperti aplikasi.
    await db.query("select public.kskk_apply_changes($1)", [JSON.stringify([{
      table: "instrument_stage_entries", id: "a2", operation: "insert",
      record: { id: "a2", stageId: "D04.01.01-2", stepId: "D04.01.01", year: "2026", opdId: "pupr", object: "", completedOn: "2026-02-25", document: "", obstacle: "" },
    }])]);
    await as("d04");
    await db.query("update public.instrument_stage_entries set status='Terverifikasi' where id='a5'");
    const verified = await entry("a5");
    assert.equal(verified.verifiedBy, ids.d04);
    assert.deepEqual(verified.history.map((h) => h.to), ["Dilaporkan", "Dikembalikan", "Dilaporkan", "Terverifikasi"]);

    // Setelah terverifikasi semuanya terkunci bagi PD; Administrator tetap dapat mengoreksi.
    await as("operator");
    await reject("update public.instrument_stage_entries set obstacle='Ubah' where id='a1'", "42501");
    await reject("delete from public.instrument_stage_entries where id='a1'", "42501");
    await reject("update public.instrument_stage_entries set document='Ubah' where id='a5'", "42501");
    await reject("delete from public.instrument_stage_entries where id='a5'", "42501");
    await as("admin");
    await db.query("update public.instrument_stage_entries set obstacle='Dikoreksi' where id='a1'");
    await db.query("update public.instrument_stage_entries set document='SPP dan foto papan (asli)' where id='a5'");
    assert.equal((await entry("a5")).history.at(-1)!.note, "Isian dikoreksi Administrator.");

    // Status dan Nilai Kecepatan dihitung dari isian: hasil akhir 3 hari lewat batas 31 Maret.
    const rows = await entries();
    const stages = (await db.query<InstrumentStage>("select * from public.instrument_stages where \"stepId\"='D04.01.01'")).rows;
    const filled = entriesFor(rows, { stepId: "D04.01.01", year: "2026", opdId: "pupr" });
    const progress = stepProgress(stagesByStep(stages).get("D04.01.01")!, (s) => filled.get(s.id)?.completedOn, { tahun: 2026 }, "2026-12-22");
    assert.deepEqual([progress.state, progress.done, progress.total, progress.speed], ["Selesai", 5, 5, 50]);
    assert.equal(entriesFor(rows, { stepId: "D04.01.01", year: "2026", opdId: "pendidikan" }).size, 0);
  } finally {
    await db.exec("rollback; reset role");
  }
});

test("district steps are filled by the person in charge, per object where the step has one", async () => {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    // RPJMD: Bappeda, tanpa PD.
    await as("kepala");
    await reject(add("r1", "D01.01.01-1", null, "2026-01-10"), "42501");
    await as("bappeda");
    await reject(add("r1", "D01.01.01-1", "pupr", "2026-01-10"), "23514");
    await db.query(add("r1", "D01.01.01-1", null, "2026-01-10"));
    // Semua akun aktif membaca langkah se-kabupaten, tetapi tidak mengubahnya.
    await as("operator");
    assert.equal((await db.query("select 1 from public.instrument_stage_entries where id='r1'")).rows.length, 1);
    await reject("update public.instrument_stage_entries set obstacle='x' where id='r1'", "42501");

    // Paket PBJ: satu isian per paket untuk setiap tahap.
    await reject(add("p0", "D03.04.01-1", "pupr", "2026-03-01"), "23514");
    await db.query(add("p1", "D03.04.01-1", "pupr", "2026-03-01", { object: " Jalan Desa A " }));
    await db.query(add("p2", "D03.04.01-1", "pupr", "2026-03-05", { object: "Jembatan B" }));
    await reject(add("p3", "D03.04.01-1", "pupr", "2026-03-06", { object: "jalan desa a" }), "23505");
    assert.equal((await entry("p1")).object, "Jalan Desa A");
    const rows = await entries();
    assert.deepEqual(
      [...entriesFor(rows, { stepId: "D03.04.01", year: "2026", opdId: "pupr", object: "jalan desa a" }).values()].map((e) => e.id),
      ["p1"],
    );

    // Langkah yang dinonaktifkan Administrator tidak dapat diisi.
    await as("admin");
    await db.query("update public.instrument_steps set active=false where id='D04.01.03'");
    await as("operator");
    await reject(add("n1", "D04.01.03-1", "pupr", "2026-02-01"), "23514");
  } finally {
    await db.exec("rollback; reset role");
  }
});

test("stages after the final one stay open once the final result is verified", async () => {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    await as("bappeda");
    const dates = ["2026-05-30", "2026-06-05", "2026-06-14", "2026-06-20"];
    for (const [i, date] of dates.entries())
      await db.query(add(`k${i + 1}`, `D01.03.10-${i + 1}`, null, date, i === 3 ? { document: "Perbup RKPD Perubahan" } : {}));
    await as("d01");
    await db.query("update public.instrument_stage_entries set status='Terverifikasi' where id='k4'");
    await as("bappeda");
    await reject("update public.instrument_stage_entries set \"completedOn\"='2026-05-31' where id='k1'", "42501");
    await db.query(add("k5", "D01.03.10-5", null, "2026-06-30"));
    await db.query("update public.instrument_stage_entries set obstacle='SIPD sempat gangguan' where id='k5'");
    assert.equal((await entry("k5")).status, null);
  } finally {
    await db.exec("rollback; reset role");
  }
});
