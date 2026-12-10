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
