import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDatabase } from "./support/database";

const script = (name: string) =>
  readFileSync(new URL(`../supabase/setup/${name}`, import.meta.url), "utf8");

test("post-migration check passes and previews evidence warnings", async () => {
  const db = await createDatabase();
  try {
    const [checks, preview] = (await db.exec(script("01_periksa_migrasi.sql"))).filter(
      (r) => r.fields.length > 0,
    );
    assert.ok(Object.keys(checks.rows[0]).length >= 8);
    assert.deepEqual(Object.entries(checks.rows[0]).filter(([, ok]) => ok !== true), []);
    assert.ok(preview.rows.length > 0);
  } finally {
    await db.close();
  }
});

test("account script assigns roles by email and changes nothing when an email is missing", async () => {
  const db = await createDatabase();
  try {
    const role = async (email: string) =>
      (
        await db.query<{ role: string; active: boolean }>(
          "select p.role, p.active from public.profiles p join auth.users u on u.id = p.id where u.email = $1",
          [email],
        )
      ).rows[0];
    await db.query(
      "insert into auth.users(id,email) values ('00000000-0000-4000-8000-000000000301','bupati@instansi.go.id'), ('00000000-0000-4000-8000-000000000302','bappeda@instansi.go.id')",
    );
    await db.exec(script("02_akun_peran.sql"));
    assert.deepEqual(await role("bupati@instansi.go.id"), { role: "Pimpinan Daerah", active: true });

    const partial = script("02_akun_peran.sql")
      .replace("'Bappeda',         ''", "'Bappeda',         'bappeda@instansi.go.id'")
      .replace("'BPKAD/TAPD',      ''", "'BPKAD/TAPD',      'belum-ada@instansi.go.id'");
    await assert.rejects(() => db.exec(partial), /belum-ada@instansi\.go\.id/);
    assert.notEqual((await role("bappeda@instansi.go.id")).role, "Bappeda");
  } finally {
    await db.close();
  }
});

test("Tim Penyusun script binds accounts to their PD and never overwrites an active official", async () => {
  const db = await createDatabase();
  try {
    const profile = async (email: string) =>
      (
        await db.query<{ role: string; opdId: string | null; active: boolean }>(
          'select p.role, p."opdId", p.active from public.profiles p join auth.users u on u.id = p.id where u.email = $1',
          [email],
        )
      ).rows[0];
    await db.query(
      `insert into auth.users(id,email) values
        ('00000000-0000-4000-8000-000000000401','renja.pupr@instansi.go.id'),
        ('00000000-0000-4000-8000-000000000402','renja2.pupr@instansi.go.id'),
        ('00000000-0000-4000-8000-000000000403','renja.dinkes@instansi.go.id'),
        ('00000000-0000-4000-8000-000000000404','kepala.pupr@instansi.go.id')`,
    );
    await db.query(
      `update public.profiles set role = 'Kepala OPD', "opdId" = 'pupr', active = true where id = '00000000-0000-4000-8000-000000000404'`,
    );
    const fill = (pupr: string, kesehatan = "") =>
      script("04_akun_tim_penyusun.sql")
        .replace("'pupr',        jsonb_build_array()", `'pupr',        jsonb_build_array(${pupr})`)
        .replace("'kesehatan',   jsonb_build_array()", `'kesehatan',   jsonb_build_array(${kesehatan})`);

    // Kosong: tidak ada yang berubah.
    const [empty] = (await db.exec(script("04_akun_tim_penyusun.sql"))).filter((r) => r.fields.length);
    assert.equal(empty.rows.length, 0);

    // Akun Kepala OPD yang aktif tidak boleh tertimpa; seluruh daftar dibatalkan.
    await assert.rejects(
      () => db.exec(fill("'renja.pupr@instansi.go.id', 'kepala.pupr@instansi.go.id'")),
      /kepala\.pupr@instansi\.go\.id sudah aktif sebagai Kepala OPD/,
    );
    assert.equal((await profile("renja.pupr@instansi.go.id")).active, false);
    await assert.rejects(() => db.exec(fill("'belum-ada@instansi.go.id'")), /belum-ada@instansi\.go\.id/);
    await assert.rejects(
      () => db.exec(script("04_akun_tim_penyusun.sql").replace("'kominfo',", "'tidak-ada',")
        .replace("'tidak-ada',     jsonb_build_array()", "'tidak-ada',     jsonb_build_array('renja.pupr@instansi.go.id')")),
      /tidak-ada/,
    );

    const [result] = (
      await db.exec(
        fill("'renja.pupr@instansi.go.id', 'Renja2.PUPR@instansi.go.id'", "'renja.dinkes@instansi.go.id'"),
      )
    ).filter((r) => r.fields.length);
    assert.deepEqual(
      result.rows.map((r) => [r.perangkat_daerah, r.email]),
      [
        ["Dinas Kesehatan, PPKB dan PPPA", "renja.dinkes@instansi.go.id"],
        ["Dinas PUPR", "renja.pupr@instansi.go.id"],
        ["Dinas PUPR", "renja2.pupr@instansi.go.id"],
      ],
    );
    assert.deepEqual(await profile("renja.pupr@instansi.go.id"), {
      role: "Tim Penyusun Renja",
      opdId: "pupr",
      active: true,
    });
    assert.equal((await profile("kepala.pupr@instansi.go.id")).role, "Kepala OPD");
    // Menjalankan ulang aman.
    await db.exec(fill("'renja.pupr@instansi.go.id'"));
    // Akun tim aktif wajib terikat pada satu PD.
    await assert.rejects(
      () => db.query(`update public.profiles set "opdId" = null where id = '00000000-0000-4000-8000-000000000401'`),
      /profiles_opd_required/,
    );
  } finally {
    await db.close();
  }
});
