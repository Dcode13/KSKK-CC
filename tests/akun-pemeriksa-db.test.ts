import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDatabase } from "./support/database";

const split = readFileSync(new URL("../supabase/setup/06_pisah_akun_pemeriksa.sql", import.meta.url), "utf8");
const accounts = [
  ["bappedaperencanaan", "Pemeriksa D01", null], ["bappedapelaporan", "Pemeriksa D09", null],
  ["keuangananggaran", "Pemeriksa D02", null], ["keuanganbmd", "Pemeriksa D06", null],
  ["kepalabkpp", "Pemeriksa D05", null], ["inspekturdaerah", "Pemeriksa D08", null],
  ["kabanpbj", "Pemeriksa D03", null],
  ["kepala.bappeda", "Kepala OPD", "bappeda"], ["kepala.bpkad", "Kepala OPD", "bpkad"],
  ["kepala.bkpsdm", "Kepala OPD", "bkpsdm"], ["kepala.inspektorat", "Kepala OPD", "inspektorat"],
] as const;

const duties = `update public.profiles p set "reviewDimensions" = v.d from (values
  ('bappeda','{D01,D09}'::text[]), ('bpkad','{D02,D06}'), ('bkpsdm','{D05}'), ('inspektorat','{D08}')) v(o,d)
  where p."opdId" = v.o and p.role = 'Kepala OPD'`;

async function setup() {
  const db = await createDatabase();
  const id = new Map<string, string>();
  for (const [name, role, unit] of accounts) {
    const uid = crypto.randomUUID();
    id.set(name, uid);
    await db.query("insert into auth.users(id,email) values ($1,$2)", [uid, name + "@gmail.com"]);
    await db.query('update public.profiles set role=$1, "opdId"=$2, active=true where id=$3', [role, unit, uid]);
  }
  await db.exec(`
    insert into public.instrument_records(id,"stepId",year,"opdId",period,object,"completedOn",document)
    select 'r-' || left(s.id,3) || '-' || o.id, s.id, '2026', o.id, '', '', '2025-01-01', 'Bukti'
    from (select distinct on (dimension) * from public.instrument_steps
      where scope='opd' and frequency='tahunan' and "objectLabel"='' order by dimension, id) s,
      (values ('pupr'),('bappeda')) o(id);
    insert into public.evidence(id,"instrumentRecordId",name,path,size,mime,created_by)
    select id,id,'file.pdf','instruments/'||id||'/'||id,100,'application/pdf','${id.get("kepala.bappeda")}' from public.instrument_records;`);
  const login = (name: string) =>
    db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${id.get(name)}'`);
  return { db, id, login };
}

test("pemisahan mencabut tugas dari akun Kepala PD yang sudah punya akun pemeriksa sendiri", async () => {
  const { db, id, login } = await setup();
  const held = async () => (await db.query<{ email: string; dims: string[] }>(
    `select u.email, p."reviewDimensions" as dims from public.profiles p join auth.users u using (id) where p."reviewDimensions" <> '{}' order by 1`,
  )).rows.map((r) => [r.email.split("@")[0], ...r.dims]);
  const records = async () => (await db.query<{ id: string }>("select id from public.instrument_records order by id")).rows.map((r) => r.id);
  try {
    await db.exec(duties);
    // Akun pemeriksa yang nonaktif belum dapat menggantikan Kepala PD.
    await db.query("update public.profiles set active=false where id=$1", [id.get("keuanganbmd")]);
    await db.exec(split);
    assert.deepEqual(await held(), [["kepala.bpkad", "D06"]]);
    await db.query("update public.profiles set active=true where id=$1", [id.get("keuanganbmd")]);
    await db.exec(split);
    assert.deepEqual(await held(), []);
    assert.equal((await db.query("select from auth.users")).rows.length, accounts.length);

    const all = await records();
    await login("kepala.bappeda");
    assert.deepEqual(await records(), all.filter((r) => r.endsWith("-bappeda")));
    await assert.rejects(db.exec(`update public.profiles set "reviewDimensions"='{D02}'`), { code: "42501" });
    await login("bappedaperencanaan");
    assert.deepEqual(await records(), all.filter((r) => r.startsWith("r-D01-")));
  } finally {
    await db.close();
  }
});

test("Kepala PD yang memeriksa membaca data PD-nya dan dimensinya, dan hanya memverifikasi dimensinya", async () => {
  const { db, login } = await setup();
  try {
    await db.exec(duties);
    const ids = async (sql: string) => (await db.query<{ id: string }>(sql)).rows.map((r) => r.id).sort();
    const verify = (record: string) => db.query("update public.instrument_records set status='Terverifikasi' where id=$1", [record]);
    const all = await ids("select id from public.instrument_records");
    const expected = all.filter((r) => /-bappeda$|-D0[19]-/.test(r));
    assert.ok(expected.some((r) => r.endsWith("pupr")) || !all.some((r) => /-D0[19]-/.test(r)));

    await login("kepala.bappeda");
    assert.deepEqual(await ids("select id from public.instrument_records"), expected);
    assert.deepEqual(await ids("select id from public.evidence"), expected);
    assert.equal((await db.query("select from public.opd")).rows.length, 22);
    const own = all.find((r) => /-D0[34]-bappeda$/.test(r))!;
    await assert.rejects(verify(own), { code: "42501" });

    await login("kepala.bkpsdm");
    assert.equal((await verify("r-D05-pupr")).affectedRows, 1);
    assert.equal((await verify("r-D05-bappeda")).affectedRows, 1);
    assert.deepEqual(await ids("select id from public.instrument_records"), ["r-D05-bappeda", "r-D05-pupr"]);
    await assert.rejects(db.exec(`insert into public.instrument_scores("stepId",year,"opdId",speed,accuracy) values ('D04.01.01','2026','pupr',100,100)`), { code: "42501" });

    // Kepala PD tanpa tugas pemeriksa tetap hanya membaca PD-nya, dan pemeriksa murni tetap satu dimensi.
    await db.exec("reset role");
    await db.exec(`update public.profiles set "reviewDimensions"='{}' where "opdId"='bpkad'`);
    await login("kepala.bpkad");
    assert.deepEqual(await ids("select id from public.opd"), ["bpkad"]);
    assert.deepEqual(await ids("select id from public.instrument_records"), []);
    await login("kabanpbj");
    assert.deepEqual(await ids("select id from public.instrument_records"), all.filter((r) => r.startsWith("r-D03-")));
    await db.exec("reset role");
    await assert.rejects(db.exec(`update public.profiles set "reviewDimensions"='{D01}' where role='Pemeriksa D03'`), { code: "23514" });
  } finally {
    await db.close();
  }
});
