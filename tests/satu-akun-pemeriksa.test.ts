import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDatabase } from "./support/database";

const merge = readFileSync(new URL("../supabase/setup/06_gabung_akun_pemeriksa.sql", import.meta.url), "utf8");
const accounts = [
  ["bappedaperencanaan", "Pemeriksa D01", null], ["bappedapelaporan", "Pemeriksa D09", null],
  ["keuangananggaran", "Pemeriksa D02", null], ["keuanganbmd", "Pemeriksa D06", null],
  ["kepalabkpp", "Pemeriksa D05", null], ["inspekturdaerah", "Pemeriksa D08", null],
  ["kabanpbj", "Pemeriksa D03", null],
  ["kepala.bappeda", "Kepala OPD", "bappeda"], ["kepala.bpkad", "Kepala OPD", "bpkad"],
  ["kepala.bkpsdm", "Kepala OPD", "bkpsdm"], ["kepala.inspektorat", "Kepala OPD", "inspektorat"],
] as const;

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

test("penggabungan memindahkan riwayat dan tugas ke akun kepala, lalu menghapus akun dobel", async () => {
  const { db, id, login } = await setup();
  try {
    await db.query(`update public.instrument_records set "verifiedBy"=$1 where id like 'r-D01-%'`, [id.get("bappedaperencanaan")]);
    await db.query("insert into public.audit_logs(actor_id,table_name,record_id,operation) values ($1,'uji','uji','UPDATE')", [id.get("bappedaperencanaan")]);
    const { rows: before } = await db.query(`select count(*) from public.instrument_records where "verifiedBy" is not null`);
    await db.exec(merge);
    assert.equal((await db.query("select from auth.users")).rows.length, accounts.length - 6);
    const { rows } = await db.query<{ email: string; dims: string[] }>(
      `select u.email, p."reviewDimensions" as dims from public.profiles p join auth.users u using (id) where p."reviewDimensions" <> '{}' order by 1`);
    assert.deepEqual(rows.map((r) => [r.email.split("@")[0], ...r.dims]), [
      ["kepala.bappeda", "D01", "D09"], ["kepala.bkpsdm", "D05"], ["kepala.bpkad", "D02", "D06"], ["kepala.inspektorat", "D08"],
    ]);
    assert.deepEqual((await db.query(`select count(*) from public.instrument_records where "verifiedBy" = $1`, [id.get("kepala.bappeda")])).rows, before);
    assert.equal((await db.query("select from public.audit_logs where record_id='uji' and actor_id=$1", [id.get("kepala.bappeda")])).rows.length, 1);
    // Dijalankan dua kali: akun lama sudah tidak ada, sehingga tidak ada yang berubah.
    await assert.rejects(db.exec(merge), /Tidak ada yang diubah/);
    await db.exec("rollback");

    await login("kepala.bappeda");
    await assert.rejects(db.exec(`update public.profiles set "reviewDimensions"='{D02}'`), { code: "42501" });
  } finally {
    await db.close();
  }
});

test("Kepala PD yang memeriksa membaca data PD-nya dan dimensinya, dan hanya memverifikasi dimensinya", async () => {
  const { db, login } = await setup();
  try {
    await db.exec(merge);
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
