import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import organizations from "../src/components/sites/kskk/opd.json";
import { demoLogin } from "../src/components/sites/kskk/demo-accounts";
import { createDatabase } from "./support/database";

test("SOTK matches the 22 departments in the application and preserves old assignments and custom names", async () => {
  const db = await createDatabase();
  try {
    const expected = organizations.map(({ id, sotkNo, type, name, short }) => ({ id, sotkNo, type, name, short }))
      .sort((a, b) => a.sotkNo - b.sotkNo);
    assert.deepEqual(expected.map((o) => o.sotkNo), Array.from({ length: 22 }, (_, i) => i + 1));
    // Tipe sesuai nomor urut PDF, dikelompokkan per bagian A, B, dan C.
    assert.equal(expected.map((o) => o.type).join(""), "BCB" + "AAABABCAAABBBB" + "AACBA");
    await db.exec(`
      update public.opd set name='Dinas Perhubungan', short='Dinas Perhubungan', head='Nama lokal', budget=321 where id='perhubungan';
      insert into auth.users(id,email) values (gen_random_uuid(),'operator@example.test'), (gen_random_uuid(),'kepala@example.test');
      update public.profiles set active=true,role='Operator OPD',"opdId"='perhubungan',name='Operator Dinas Perhubungan' where name='operator';
      update public.profiles set active=true,role='Kepala OPD',"opdId"='perhubungan',name='Pejabat khusus' where name='kepala';
    `);
    const migration = readFileSync("supabase/migrations/202612270001_sotk_gorontalo_utara.sql", "utf8");
    await db.exec(migration);
    await db.exec(migration);
    assert.deepEqual((await db.query('select id, "sotkNo", type, name, short from public.opd order by "sotkNo"')).rows, expected);
    assert.deepEqual((await db.query("select head, budget::int from public.opd where id='perhubungan'")).rows,
      [{ head: "Nama lokal", budget: 321 }]);
    assert.deepEqual((await db.query(`select name,role from public.profiles where active and "opdId"='perhubungan' order by role`)).rows, [
      { name: "Pejabat khusus", role: "Kepala OPD" },
      { name: "Operator Dinas LH, Perikanan dan Perhubungan", role: "Operator OPD" },
    ]);
  } finally {
    await db.close();
  }
});

test("assigning PD roles is atomic and refuses to take over an active account", async () => {
  const db = await createDatabase();
  try {
    const script = readFileSync("supabase/setup/05_akun_pd.sql", "utf8");
    const [report] = (await db.exec(script)).filter((r) => r.fields.length);
    assert.equal(report.rows.length, 22);
    await db.exec(`
      insert into auth.users(id,email) values (gen_random_uuid(),'kepala@example.test'), (gen_random_uuid(),'operator@example.test');
    `);
    const assign = script.replace("('bpbd',         '', '')", "('bpbd', 'kepala@example.test', 'operator@example.test')");
    await assert.rejects(db.exec(assign.replace("operator@example.test", "kepala@example.test")), /sudah aktif/);
    assert.deepEqual((await db.query("select * from public.profiles where active")).rows, []);
    await db.exec(assign);
    await db.exec(assign);
    await assert.rejects(db.exec(script.replace("('setda',        '', '')", "('setda', 'operator@example.test', '')")), /sudah aktif/);
    assert.deepEqual((await db.query(`select role from public.profiles where active and "opdId"='bpbd' order by role`)).rows, [
      { role: "Kepala OPD" }, { role: "Operator OPD" },
    ]);
  } finally {
    await db.close();
  }
});

test("akun demo: pemeriksa terpisah dari Kepala PD dan tampil dengan nomor Monev serta jabatannya", (t) => {
  t.mock.property(process, "env", { ...process.env, NEXT_PUBLIC_DEMO_LOGIN_SUFFIX: "" });
  assert.equal(demoLogin(), undefined);
  process.env.NEXT_PUBLIC_DEMO_LOGIN_SUFFIX = "akhiran";
  const groups = demoLogin()!.groups;
  assert.deepEqual(groups.map((g) => g.accounts.length), [6, 9, 22, 22]);
  const all = groups.flatMap((g) => g.accounts);
  assert.equal(new Set(all.map((a) => a.username)).size, 59);
  assert.equal(new Set(all.map((a) => a.label)).size, 59);
  assert.deepEqual(groups[1].accounts.map((a) => [a.label, a.username]), [
    ["Monev 1 · Kepala Bapperida", "bappedaperencanaan"], ["Monev 2 · Kepala Badan Keuangan", "keuangananggaran"],
    ["Monev 3 · Kabag PBJ", "kabanpbj"], ["Monev 4 · Asisten Pemerintahan dan Kesra", "asistenkesra"],
    ["Monev 5 · Kepala BKPSDM", "kepalabkpp"], ["Monev 6 · Kepala Badan Keuangan", "keuanganbmd"],
    ["Monev 7 · Asisten Administrasi dan Umum", "asistenumum"], ["Monev 8 · Inspektur Daerah", "inspekturdaerah"],
    ["Monev 9 · Kepala Bapperida", "bappedapelaporan"],
  ]);
  assert.ok(!all.some((a) => /D0\d/.test(a.label)));
  for (const o of organizations) {
    assert.equal(groups[2].accounts[o.sotkNo - 1].username, "kepala." + o.id);
    assert.equal(groups[3].accounts[o.sotkNo - 1].username, (["bpkad", "bappeda"].includes(o.id) ? "operator." : "") + o.id);
  }
});
