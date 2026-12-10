import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  operator: "00000000-0000-4000-8000-000000000002",
  other: "00000000-0000-4000-8000-000000000003",
  viewer: "00000000-0000-4000-8000-000000000004",
  apip: "00000000-0000-4000-8000-000000000005",
  inactive: "00000000-0000-4000-8000-000000000006",
};

test("migrations, constraints, atomic writes, RLS, and storage policies", async (t) => {
  const db = new PGlite();
  try {
    // Supabase-owned schemas are represented locally; application SQL is unmodified.
    await db.exec(`
      create role anon nologin; create role authenticated nologin;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth, storage to authenticated;
      grant execute on function auth.uid() to authenticated;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant select, insert, update, delete on storage.objects to authenticated;
    `);
    for (const file of [
      "supabase/migrations/202612100001_kskk_backend.sql",
      "supabase/migrations/202612100002_section_catalog.sql",
      "supabase/seed.sql",
    ])
      await db.exec(await readFile(file, "utf8"));
    for (const [name, id] of Object.entries(ids))
      await db.query(
        "insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)",
        [
          id,
          `${name}@example.test`,
          JSON.stringify({ name, role: "Admin KSKK", active: true }),
        ],
      );
    for (const [name, role, opd] of [
      ["admin", "Admin KSKK", null],
      ["operator", "Operator OPD", "pupr"],
      ["other", "Operator OPD", "pendidikan"],
      ["viewer", "Pimpinan Daerah", null],
      ["apip", "Inspektorat/APIP", null],
    ] as const)
      await db.query(
        'update public.profiles set role=$1,"opdId"=$2,active=true where id=$3',
        [role, opd, ids[name]],
      );
    const scalar = async (sql: string, params: unknown[] = []) =>
      (await db.query<Record<string, unknown>>(sql, params)).rows[0];
    const rpc = async (changes: unknown[]) =>
      db.query("select public.kskk_apply_changes($1::jsonb)", [
        JSON.stringify(changes),
      ]);
    const change = (
      id = "act-1",
      record = { note: "Updated" },
      version = 1,
    ) => ({
      table: "activities",
      operation: "update",
      id,
      version,
      record: { id, ...record },
    });
    const reject = async (action: () => Promise<unknown>, code?: string) => {
      await db.exec("savepoint expected_error");
      await assert.rejects(
        action,
        (e: unknown) => !code || (e as { code: string }).code === code,
      );
      await db.exec("rollback to expected_error; release expected_error");
    };
    const check = async (
      name: string,
      user: keyof typeof ids | "anon",
      action: () => Promise<void>,
    ) =>
      t.test(name, async () => {
        await db.exec("begin");
        try {
          await db.exec(
            `set local role ${user === "anon" ? "anon" : "authenticated"}`,
          );
          if (user !== "anon")
            await db.query(
              "select set_config('request.jwt.claim.sub',$1,true)",
              [ids[user]],
            );
          await action();
        } finally {
          await db.exec("rollback");
        }
      });
    await t.test("seed loads all modules and is repeatable", async () => {
      await db.exec(await readFile("supabase/seed.sql", "utf8"));
      assert.equal(
        (await scalar("select count(*)::int as n from public.activities")).n,
        156,
      );
      assert.equal(
        (await scalar("select count(*)::int as n from public.milestones")).n,
        468,
      );
      assert.equal(
        (
          await scalar(
            "select count(*)::int as n from public.section_definitions",
          )
        ).n,
        77,
      );
      assert.equal(
        (await scalar("select count(*)::int as n from public.section_rows")).n,
        308,
      );
    });
    await check("anonymous database access is denied", "anon", async () => {
      await reject(() => db.query("select * from public.activities"), "42501");
    });
    await check(
      "user metadata cannot self-provision administrator privileges",
      "inactive",
      async () => {
        assert.equal(
          (await scalar("select role from public.profiles where id=auth.uid()"))
            .role,
          "Operator OPD",
        );
        assert.equal(
          (await scalar("select count(*)::int as n from public.activities")).n,
          0,
        );
        await reject(() => rpc([change()]), "42501");
      },
    );
    await check(
      "OPD isolation applies to activities, children, and submenu rows",
      "operator",
      async () => {
        assert.equal(
          (
            await scalar(
              'select count(*)::int as n from public.activities where "opdId" <> $1',
              ["pupr"],
            )
          ).n,
          0,
        );
        assert.equal(
          (
            await scalar(
              'select count(*)::int as n from public.milestones where "activityId" = $1',
              ["act-2"],
            )
          ).n,
          0,
        );
        assert.equal(
          (
            await scalar(
              'select count(*)::int as n from public.section_rows where "opdId" <> $1 or "opdId" is null',
              ["pupr"],
            )
          ).n,
          0,
        );
        await rpc([change()]);
        assert.equal(
          (
            await scalar(
              "select version from public.activities where id='act-1'",
            )
          ).version,
          2,
        );
        await reject(() => rpc([change("act-2")]), "40001");
        await reject(
          () =>
            rpc([
              {
                ...change(),
                version: 2,
                record: { id: "act-1", opdId: "pendidikan" },
              },
            ]),
          "42501",
        );
      },
    );
    await check(
      "profiles cannot change their own role, OPD, or activation",
      "operator",
      async () => {
        await reject(
          () =>
            db.query(
              "update public.profiles set role='Admin KSKK' where id=auth.uid()",
            ),
          "42501",
        );
        await reject(
          () =>
            db.query(
              "update public.profiles set \"opdId\"='pendidikan' where id=auth.uid()",
            ),
          "42501",
        );
        await reject(
          () =>
            db.query(
              "update public.profiles set active=false where id=auth.uid()",
            ),
          "42501",
        );
        await db.query(
          "update public.profiles set name='Operator Baru' where id=auth.uid()",
        );
      },
    );
    await check(
      "leadership can read but cannot mutate operational data",
      "viewer",
      async () => {
        assert.equal(
          (await scalar("select count(*)::int as n from public.activities")).n,
          156,
        );
        await reject(() => rpc([change()]), "40001");
      },
    );
    await check(
      "invalid percentages, dates, budgets, and weights are rejected",
      "admin",
      async () => {
        for (const record of [
          { physical: 101 },
          { financial: -1 },
          { budget: -10 },
          { deadline: "2025-01-01" },
        ])
          await reject(
            () => rpc([{ ...change(), record: { id: "act-1", ...record } }]),
            "23514",
          );
        await reject(
          () =>
            rpc([
              {
                table: "settings",
                operation: "update",
                id: "global",
                version: 1,
                record: { id: "global", weights: [10, 10, 10, 10] },
              },
            ]),
          "23514",
        );
      },
    );
    await check(
      "empty score weights and non-finite budgets are rejected",
      "admin",
      async () => {
        await reject(
          () =>
            rpc([
              {
                table: "settings",
                operation: "update",
                id: "global",
                version: 1,
                record: { id: "global", weights: [] },
              },
            ]),
          "23514",
        );
        for (const budget of ["NaN", "Infinity"])
          await reject(
            () => rpc([{ ...change(), record: { id: "act-1", budget } }]),
            "23514",
          );
      },
    );
    await check(
      "stale versions reject the entire batch and preserve prior data",
      "admin",
      async () => {
        const before = await scalar(
          "select note,version from public.activities where id='act-1'",
        );
        await reject(
          () => rpc([change(), change("act-2", { note: "stale" }, 99)]),
          "40001",
        );
        assert.deepEqual(
          await scalar(
            "select note,version from public.activities where id='act-1'",
          ),
          before,
        );
        await rpc([change()]);
        await reject(() => rpc([change()]), "40001");
      },
    );
    await check(
      "RPC disallows unrelated tables and server-owned columns",
      "admin",
      async () => {
        await reject(
          () =>
            rpc([
              {
                table: "profiles",
                operation: "update",
                id: ids.operator,
                record: { id: ids.operator, role: "Admin KSKK" },
              },
            ]),
          "42501",
        );
        await reject(() =>
          rpc([{ ...change(), record: { id: "act-1", version: 999 } }]),
        );
        await reject(() =>
          rpc([
            { ...change(), record: { id: "act-1", injected_column: true } },
          ]),
        );
      },
    );
    await check(
      "OPD can follow up LHP but cannot alter or close findings",
      "operator",
      async () => {
        await rpc([
          {
            table: "lhp",
            operation: "update",
            id: "LHP/2026/01",
            version: 1,
            record: {
              id: "LHP/2026/01",
              action: "Dokumen dilengkapi",
              status: "Dalam Proses",
            },
          },
        ]);
        await reject(
          () =>
            rpc([
              {
                table: "lhp",
                operation: "update",
                id: "LHP/2026/01",
                version: 2,
                record: { id: "LHP/2026/01", status: "Selesai" },
              },
            ]),
          "42501",
        );
        await reject(
          () =>
            rpc([
              {
                table: "lhp",
                operation: "update",
                id: "LHP/2026/01",
                version: 2,
                record: { id: "LHP/2026/01", finding: "Changed" },
              },
            ]),
          "42501",
        );
        await reject(
          () =>
            rpc([
              {
                table: "settings",
                operation: "update",
                id: "global",
                version: 1,
                record: { id: "global", region: "Changed" },
              },
            ]),
          "40001",
        );
      },
    );
    await check(
      "APIP can close findings and cannot change activities",
      "apip",
      async () => {
        await rpc([
          {
            table: "lhp",
            operation: "update",
            id: "LHP/2026/01",
            version: 1,
            record: { id: "LHP/2026/01", status: "Selesai" },
          },
        ]);
        await reject(() => rpc([change()]), "40001");
      },
    );
    await check(
      "notification read state is scoped to the authenticated user",
      "operator",
      async () => {
        await rpc([{ table: "notification_reads", id: "n1" }]);
        await rpc([{ table: "notification_reads", id: "n1" }]);
        assert.equal(
          (
            await scalar(
              "select user_id from public.notification_reads limit 1",
            )
          ).user_id,
          ids.operator,
        );
        await reject(
          () =>
            db.query(
              "insert into public.notification_reads(notification_id,user_id) values ('n1',$1)",
              [ids.other],
            ),
          "42501",
        );
        await db.query("select set_config('request.jwt.claim.sub',$1,true)", [
          ids.other,
        ]);
        assert.equal(
          (
            await scalar(
              "select count(*)::int as n from public.notification_reads",
            )
          ).n,
          0,
        );
      },
    );
    await check(
      "private evidence and objects follow parent OPD permissions",
      "operator",
      async () => {
        await db.query(
          `insert into public.evidence(id,"activityId",name,path,size,mime) values ('file-1','act-1','report.pdf','activities/act-1/file-1',100,'application/pdf')`,
        );
        await db.query(
          "insert into storage.objects(bucket_id,name) values ('kskk-evidence','activities/act-1/file-1')",
        );
        assert.equal(
          (await scalar("select count(*)::int as n from storage.objects")).n,
          1,
        );
        await reject(
          () =>
            db.query(
              `insert into public.evidence(id,"activityId",name,path,size,mime) values ('bad','act-1','bad.pdf','arbitrary/path',100,'application/pdf')`,
            ),
          "23514",
        );
        await reject(
          () =>
            db.query(
              `insert into public.evidence(id,"activityId",name,path,size,mime) values ('file-2','act-2','report.pdf','activities/act-2/file-2',100,'application/pdf')`,
            ),
          "42501",
        );
        await db.query("select set_config('request.jwt.claim.sub',$1,true)", [
          ids.other,
        ]);
        assert.equal(
          (await scalar("select count(*)::int as n from public.evidence")).n,
          0,
        );
        assert.equal(
          (await scalar("select count(*)::int as n from storage.objects")).n,
          0,
        );
        await reject(
          () =>
            db.query(
              "insert into storage.objects(bucket_id,name) values ('kskk-evidence','activities/act-1/forged')",
            ),
          "42501",
        );
        await db.query("select set_config('request.jwt.claim.sub',$1,true)", [
          ids.operator,
        ]);
        await db.query(
          "delete from storage.objects where name='activities/act-1/file-1'",
        );
        await db.query("delete from public.evidence where id='file-1'");
      },
    );
    await check(
      "audit entries record the actor and cannot be forged or deleted",
      "admin",
      async () => {
        await rpc([change()]);
        assert.equal(
          (
            await scalar(
              "select actor_id from public.audit_logs where record_id='act-1' and operation='UPDATE' order by id desc limit 1",
            )
          ).actor_id,
          ids.admin,
        );
        await reject(() => db.query("delete from public.audit_logs"), "42501");
        await reject(
          () =>
            db.query(
              "insert into public.audit_logs(table_name,record_id,operation) values ('activities','act-1','UPDATE')",
            ),
          "42501",
        );
      },
    );
  } finally {
    await db.close();
  }
});
