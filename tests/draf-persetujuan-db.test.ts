import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "./support/database";

test("draf persetujuan berjalan menurut jenjang dan hanya diputuskan pejabat gilirannya", async () => {
  const db = await createDatabase();
  try {
    const users = new Map<string, string>();
    for (const [role, unit] of [
      ["Operator OPD", "pupr"], ["Kepala OPD", "pupr"], ["Operator OPD", "kominfo"], ["Pemeriksa D03", null],
      ["Sekretaris Daerah", null], ["Pimpinan Daerah", null], ["Bappeda", null], ["Tim Penyusun Renja", "pupr"],
    ]) {
      const id = crypto.randomUUID();
      users.set(role + (unit ?? ""), id);
      await db.query("insert into auth.users(id) values ($1)", [id]);
      await db.query('update public.profiles set role=$1, "opdId"=$2, active=true where id=$3', [role, unit, id]);
    }
    const login = (name: string) => db.exec(`set role authenticated; set request.jwt.claim.sub='${users.get(name)}'`);
    const insert = (id: string, approvers: string[], more = {}) => db.query("select public.kskk_apply_changes($1::jsonb)", [
      JSON.stringify([{ table: "approval_drafts", id, operation: "insert", record: {
        id, title: " SK Tim ", note: "", status: "Draf", approvers, history: [{ name: "Palsu" }], ...more } }]),
    ]);
    const attach = (id: string) => db.exec(`
      insert into public.evidence(id,"approvalDraftId",name,path,size,mime) values ('f-${id}','${id}','sk.pdf','approvals/${id}/f-${id}',32,'application/pdf');
      insert into storage.objects(bucket_id,name) values ('kskk-evidence','approvals/${id}/f-${id}')`);
    const set = (id: string, status: string, note = "") =>
      db.query('update public.approval_drafts set status=$1,"reviewNote"=$2 where id=$3', [status, note, id]);
    const sees = async (expected: number, id = "a") => {
      assert.equal((await db.query("select from public.approval_drafts where id=$1", [id])).rows.length, expected);
      assert.equal((await db.query('select from public.evidence where "approvalDraftId"=$1', [id])).rows.length, expected);
      assert.equal((await db.query("select from storage.objects where name like $1", [`approvals/${id}/%`])).rows.length, expected);
    };
    const row = async (id = "a") => (await db.query<{ status: string; step: number; opdId: string; title: string; approvers: string[];
      reviewNote: string; history: { to: string; role: string }[] }>("select * from public.approval_drafts where id=$1", [id])).rows[0];

    await login("Tim Penyusun Renjapupr");
    await assert.rejects(insert("x", ["SEKDA"]), { code: "42501" });
    await login("Pimpinan Daerah");
    await assert.rejects(insert("x", ["SEKDA"]), { code: "42501" });

    await login("Operator OPDpupr");
    await assert.rejects(insert("x", []), { code: "23514" });
    await assert.rejects(insert("x", ["SEKDA"], { status: "Diajukan" }), { code: "23514" });
    await insert("a", ["BUPATI", "SEKDA", "KEPALA_OPD", "SEKDA"], { opdId: "kominfo" });
    assert.deepEqual([(await row()).approvers, (await row()).opdId, (await row()).title], [["KEPALA_OPD", "SEKDA", "BUPATI"], "pupr", "SK Tim"]);
    await assert.rejects(set("a", "Diajukan"), /unggahan dokumen/);
    await attach("a");
    await assert.rejects(set("a", "Disetujui"), { code: "23514" });

    await login("Pimpinan Daerah");
    await sees(0);
    await login("Operator OPDkominfo");
    await sees(0);
    await login("Operator OPDpupr");
    await set("a", "Diajukan");
    assert.equal((await db.query("delete from public.evidence where \"approvalDraftId\"='a'")).affectedRows, 0);
    assert.equal((await db.query("delete from public.approval_drafts")).affectedRows, 0);
    await assert.rejects(set("a", "Disetujui"), { code: "42501" });
    await assert.rejects(set("a", "Draf"), { code: "42501" });

    // Bupati sudah dapat membaca, tetapi gilirannya setelah Kepala PD dan Sekda.
    await login("Pimpinan Daerah");
    await sees(1);
    await assert.rejects(set("a", "Disetujui"), { code: "42501" });
    await login("Bappeda");
    await sees(0);
    await login("Kepala OPDpupr");
    await set("a", "Disetujui");
    assert.deepEqual([(await row()).status, (await row()).step], ["Diajukan", 1]);
    await login("Sekretaris Daerah");
    await assert.rejects(set("a", "Dikembalikan", " "), { code: "23514" });
    await assert.rejects(db.exec("update public.approval_drafts set status='Disetujui', title='Lain'"), { code: "42501" });
    await set("a", "Dikembalikan", "Perbaiki dasar hukum");
    await assert.rejects(set("a", "Disetujui"), { code: "42501" });

    await login("Operator OPDpupr");
    assert.deepEqual([(await row()).status, (await row()).step, (await row()).reviewNote], ["Dikembalikan", 0, "Perbaiki dasar hukum"]);
    await set("a", "Diajukan");
    for (const who of ["Kepala OPDpupr", "Sekretaris Daerah", "Pimpinan Daerah"]) {
      await login(who);
      await set("a", "Disetujui", "Setuju");
    }
    const done = await row();
    assert.deepEqual([done.status, done.step], ["Disetujui", 3]);
    assert.deepEqual(done.history.map((h) => h.to), ["Draf", "Diajukan", "Disetujui", "Dikembalikan", "Diajukan", "Disetujui", "Disetujui", "Disetujui"]);
    assert.equal(done.history.at(-1)?.role, "Pimpinan Daerah");
    await assert.rejects(set("a", "Dikembalikan", "Ubah"), { code: "42501" });
    await login("Operator OPDpupr");
    await assert.rejects(set("a", "Diajukan"), { code: "42501" });
    assert.deepEqual((await db.query("select title from public.notifications where route='/persetujuan' order by id")).rows.map((n) => (n as { title: string }).title).sort(),
      ["DIKEMBALIKAN", "DISETUJUI"]);

    // Pemeriksa murni mengajukan draf tingkat kabupaten; Kepala PD tidak dapat dipilih.
    await login("Pemeriksa D03");
    await sees(0);
    await assert.rejects(insert("b", ["KEPALA_OPD"]), { code: "23514" });
    await insert("b", ["SEKDA"]);
    await attach("b");
    await sees(1, "b");
    await set("b", "Diajukan");
    await login("Operator OPDpupr");
    await sees(0, "b");
    await login("Sekretaris Daerah");
    await set("b", "Disetujui");
    assert.equal((await row("b")).status, "Disetujui");
  } finally {
    await db.close();
  }
});
