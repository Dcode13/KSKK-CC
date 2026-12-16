import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "./support/database";
import { reviewers, supportingStages } from "../src/lib/kskk/reviewers";
import { dimensions, recordedIn, partOfStage } from "../src/lib/kskk/monev-catalog";

test("all nine reviewers can read evidence, verify and score only their own dimension", async () => {
  const db = await createDatabase();
  try {
    await db.exec(`
      insert into auth.users(id,email) values ('00000000-0000-4000-8000-000000000001','pd@example.test');
      insert into public.instrument_records(id,"stepId",year,"opdId",period,object,"completedOn",document)
      select distinct on (dimension) left(id,3),id,'2026',case when scope='opd' then 'pupr' end,
        case frequency when 'tahunan' then '' when 'bulanan' then '01' when 'semester' then 'S1'
          when 'triwulan' then 'T1' else 'C1' end,
        case when "objectLabel"='' then '' else 'Paket' end,'2025-01-01','Bukti'
      from public.instrument_steps order by dimension,id;
      insert into public.evidence(id,"instrumentRecordId",name,path,size,mime,created_by)
      select id,id,'file.pdf','instruments/'||id||'/'||id,100,'application/pdf',
        '00000000-0000-4000-8000-000000000001' from public.instrument_records;
      insert into storage.objects(bucket_id,name) select 'kskk-evidence',path from public.evidence;
    `);
    await assert.rejects(db.exec("update public.profiles set role = 'Tim Pengendali KSKK', active = true"), {code: "23514"});
    await assert.rejects(db.exec("update public.instrument_steps set approver='D01' where dimension='02'"), {code:"23514"});
    const sources = [...Object.entries(recordedIn), ...Object.entries(partOfStage).map(([id, stage]) => [id,[stage]] as const)];
    for (const reviewer of reviewers) {
      const { role, code } = reviewer;
      const uid = crypto.randomUUID();
      await db.query("insert into auth.users(id) values ($1)", [uid]);
      await db.query("update public.profiles set active=true,role=$1 where id=$2", [role,uid]);
      await db.exec(`set role authenticated; set request.jwt.claim.sub='${uid}'`);
      const rows = (await db.query<{id:string;stepId:string;opdId:string|null}>("select * from public.instrument_records")).rows;
      assert.deepEqual(rows.map((r) => r.id),[code]);
      assert.deepEqual((await db.query("select id from public.evidence")).rows,[{id:code}]);
      assert.deepEqual((await db.query("select name from storage.objects")).rows,[{name:`instruments/${code}/${code}`}]);
      assert.equal((await db.query("delete from public.evidence")).affectedRows,0);
      assert.equal((await db.query("delete from storage.objects")).affectedRows,0);
      assert.equal((await db.query("update public.instrument_records set status='Terverifikasi'")).affectedRows,1);
      assert.equal((await db.query<{ verifiedBy: string }>('select "verifiedBy" from public.instrument_records')).rows[0].verifiedBy,uid);
      const score = 'insert into public.instrument_scores ("stepId",year,"opdId",speed,accuracy) values ($1, $2, $3, 100, 100)';
      await db.query(score,[rows[0].stepId,"2026",rows[0].opdId]);
      const other = code === "D04" ? "D03.01.01" : "D04.01.01";
      await assert.rejects(db.query(score,[other,"2027","pupr"]), {code: "42501"});
      assert.equal((await db.query("update public.instrument_scores set speed=50")).affectedRows,1);
      const visible = (await db.query<{id:string}>("select id from public.stages where private.reviews_stage(id)")).rows.map((s) => s.id);
      const dimension = dimensions.find((d) => "D" + d.no === code)!;
      for (const stage of dimension.groups.flatMap((g) => supportingStages(g, reviewer)))
        assert.ok(visible.includes(stage), code + " " + stage);
      for (const [id,stages] of sources) if (id.startsWith(code))
        for (const stage of stages) assert.ok(visible.includes(stage), id + " " + stage);
      await db.exec('reset role');
    }
  } finally {
    await db.close();
  }
});
