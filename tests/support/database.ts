import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Supabase-owned schemas are represented locally; application SQL is unmodified.
const fixture = `
  create role anon nologin; create role authenticated nologin;
  create publication supabase_realtime;
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  grant usage on schema auth, storage to authenticated;
  grant execute on function auth.uid() to authenticated;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, unique(bucket_id,name));
  alter table storage.objects enable row level security;
  grant select, insert, update, delete on storage.objects to authenticated;
`;

/** Creates an embedded PostgreSQL with every migration and the demo seed applied. */
export async function createDatabase() {
  const db = new PGlite();
  await db.exec(fixture);
  const migrations = (await readdir("supabase/migrations"))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  // Each file runs separately, as Supabase does, so new enum values are committed before use.
  for (const file of migrations)
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  await db.exec(await readFile("supabase/seed.sql", "utf8"));
  return db;
}
