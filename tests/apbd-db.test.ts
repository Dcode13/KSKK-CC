import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "./support/database";
import { apbdChecks } from "../src/lib/kskk/apbd";

test("alur APBD per PD melindungi berkas, hasil isian dan identitas pemeriksa", async () => {
  const db = await createDatabase();
  try {
    const users = new Map<string, string>();
    for (const [role, unit] of [
      ["Operator OPD", "pupr"], ["Kepala OPD", "pupr"], ["Operator OPD", "pendidikan"],
      ["Pemeriksa D01", null], ["Pemeriksa D03", null], ["Pemeriksa D08", null], ["Bappeda", null],
      ["Pimpinan Daerah", null],
    ]) {
      const id = crypto.randomUUID();
      users.set(role + (unit ?? ""), id);
      await db.query("insert into auth.users(id) values ($1)", [id]);
      await db.query('update public.profiles set role=$1, "opdId"=$2, active=true where id=$3', [role, unit, id]);
    }
    const login = (name: string) => db.exec(`set role authenticated; set request.jwt.claim.sub='${users.get(name)}'`);
    const canSee = async (expected: number) => {
      for (const source of ["public.apbd_entries", 'public.evidence where "apbdEntryId" is not null', "storage.objects"])
        assert.equal((await db.query(`select * from ${source}`)).rows.length, expected, source);
    };
    const update = (status: string, note = "") => db.query(
      'update public.apbd_entries set status=$1, "reviewNote"=$2 where id=$3', [status, note, "a"],
    );
    await login("Operator OPDpupr");
    for (const check of apbdChecks) {
      const { rows } = await db.query<{codes: string[]}>("select private.apbd_dimensions($1) as codes", [check.code]);
      assert.deepEqual(rows[0].codes, check.reviewers.map((r) => r.code), check.code);
      assert.ok(check.activities.length > 0);
    }
    const insert = (opdId: string, reviewer: string) => db.query("select public.kskk_apply_changes($1::jsonb)", [
      JSON.stringify([{ table: "apbd_entries", id: "a", operation: "insert", record: {
        id: "a", opdId, reviewer, checkCode: "L1.1", activity: "SK Pengelola", result: "SK 1",
        completedOn: "2027-01-11", history: [{ name: "Palsu" }],
      } }]),
    ]);
    await assert.rejects(insert("pendidikan", "D03"), { code: "42501" });
    await assert.rejects(insert("pupr", "D01"), { code: "23514" });
    await insert("pupr", "D03");
    await assert.rejects(update("Diajukan"), /unggahan bukti/);
    await db.exec(`insert into public.evidence(id, "apbdEntryId", name, path, size, mime)
      values ('pdf','a','sk.pdf','apbd/a/pdf',32,'application/pdf')`);
    await assert.rejects(update("Diajukan"), /unggahan bukti/);
    await db.exec("insert into storage.objects(bucket_id,name) values ('kskk-evidence','apbd/a/pdf')");
    await canSee(1);
    await login("Pemeriksa D03");
    await canSee(0);
    await login("Pimpinan Daerah");
    await canSee(0);
    await login("Kepala OPDpupr");
    await update("Diajukan");
    await assert.rejects(update("Terverifikasi"), { code: "42501" });
    await assert.rejects(db.exec("update public.apbd_entries set result='baru'"), { code: "42501" });
    assert.equal((await db.query("delete from storage.objects")).affectedRows, 0);
    assert.equal((await db.query("delete from public.evidence where id='pdf'")).affectedRows, 0);
    for (const who of ["Operator OPDpendidikan", "Pemeriksa D01"]) {
      await login(who);
      await canSee(0);
    }
    for (const who of ["Bappeda", "Pemeriksa D08", "Pimpinan Daerah"]) {
      await login(who);
      await canSee(1);
      assert.equal((await update("Terverifikasi")).affectedRows, 0);
    }
    await login("Pemeriksa D03");
    await canSee(1);
    await assert.rejects(update("Dikembalikan", " "), { code: "23514" });
    await assert.rejects(db.exec("update public.apbd_entries set result='lain', status='Terverifikasi'"), { code: "42501" });
    await update("Dikembalikan", "Perbaiki nomor SK");
    await login("Operator OPDpupr");
    await db.exec("update public.apbd_entries set status='Diajukan', result='SK 12', history='[]'");
    await login("Pemeriksa D03");
    await update("Terverifikasi", "Sesuai");
    await assert.rejects(update("Dikembalikan", "Ubah"), { code: "42501" });
    const [entry] = (await db.query<{history: {to: string; by: string}[]}>("select history from public.apbd_entries")).rows;
    assert.deepEqual(entry.history.map((h) => h.to), ["Draf", "Diajukan", "Dikembalikan", "Diajukan", "Terverifikasi"]);
    assert.equal(entry.history.at(-1)?.by, users.get("Pemeriksa D03"));
  } finally {
    await db.close();
  }
});
