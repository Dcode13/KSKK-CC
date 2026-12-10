-- KSKK uses Supabase Auth and the Data API. All authorization lives in PostgreSQL.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.kskk_role as enum ('Pimpinan Daerah', 'Admin KSKK', 'Tim Pengendali KSKK', 'Kepala OPD', 'Operator OPD', 'Inspektorat/APIP');
create domain public.percentage as numeric check (value >= 0 and value <= 100);

create table public.opd (
  id text primary key, name text not null, short text not null, head text not null default '',
  budget numeric not null default 0 check (budget >= 0 and budget < 'Infinity'::numeric)
);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  role public.kskk_role not null default 'Operator OPD',
  "opdId" text references public.opd(id), active boolean not null default false,
  check (not active or role not in ('Kepala OPD', 'Operator OPD') or "opdId" is not null)
);
create function private.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, name) values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1), 'Pengguna'), 120));
  return new;
end $$;
create trigger on_kskk_user_created after insert on auth.users for each row execute function private.new_profile();
-- Existing auth users are deliberately inactive until an administrator provisions them.
insert into public.profiles(id, name) select id, left(coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), split_part(email, '@', 1), 'Pengguna'), 120) from auth.users on conflict do nothing;

create function private.current_role() returns public.kskk_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and active
$$;
create function private.can_read_opd(opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and
    (role in ('Admin KSKK', 'Tim Pengendali KSKK', 'Pimpinan Daerah', 'Inspektorat/APIP') or "opdId" = opd_id))
$$;
create function private.can_write_opd(opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and
    (role in ('Admin KSKK', 'Tim Pengendali KSKK') or (role in ('Kepala OPD', 'Operator OPD') and "opdId" = opd_id)))
$$;

create table public.activities (
  id text primary key default gen_random_uuid()::text, code text not null unique,
  "opdId" text not null references public.opd(id), program text not null, name text not null check (length(trim(name)) > 0),
  sub text not null default '', budget numeric not null check (budget >= 0 and budget < 'Infinity'::numeric), output text not null default '',
  start date not null, deadline date not null, pic text not null default '', note text not null default '',
  target public.percentage not null default 0, physical public.percentage not null default 0,
  financial public.percentage not null default 0, "financialTarget" public.percentage not null default 0,
  status text not null default 'On Track' check (status in ('On Track','Warning','At Risk','Critical','Overdue')),
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  obstacle text not null default '', solution text not null default '', year text not null check (year ~ '^[0-9]{4}$'),
  check (deadline >= start)
);
create table public.milestones (
  id text primary key default gen_random_uuid()::text, "activityId" text not null references public.activities(id) on delete cascade,
  name text not null, deadline date not null, weight public.percentage not null, target public.percentage not null, actual public.percentage not null default 0
);
create table public.warnings (
  id text primary key default gen_random_uuid()::text, "activityId" text not null references public.activities(id) on delete cascade,
  type text not null, deviation numeric not null default 0, deadline date not null,
  status text not null check (status in ('On Track','Warning','At Risk','Critical','Overdue')),
  cause text not null default '', action text not null default '', pic text not null default '',
  resolved boolean not null default false, escalated boolean not null default false,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array')
);
create table public.procurement (
  id text primary key default gen_random_uuid()::text, "activityId" text not null references public.activities(id) on delete cascade,
  name text not null, method text not null, stage integer not null default 0 check (stage between 0 and 7),
  deadline date not null, budget numeric not null check (budget >= 0 and budget < 'Infinity'::numeric)
);
create table public.lhp (
  id text primary key default gen_random_uuid()::text, "opdId" text not null references public.opd(id), type text not null,
  finding text not null, recommendation text not null, date date not null, deadline date not null,
  rule integer not null check (rule > 0), status text not null default 'Open' check (status in ('Open','Dalam Proses','Selesai')),
  tgr numeric not null default 0 check (tgr >= 0 and tgr < 'Infinity'::numeric), action text not null default '',
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'), check (deadline >= date)
);
create table public.settings (
  id text primary key default 'global' check (id = 'global'), region text not null check (length(trim(region)) > 0),
  year text not null check (year ~ '^[0-9]{4}$'), weights numeric[] not null default '{25,25,25,25}',
  check (cardinality(weights) = 4 and array_ndims(weights) = 1 and array_lower(weights,1) = 1 and array_position(weights,null) is null and 0 <= all(weights) and 100 >= all(weights) and weights[1]+weights[2]+weights[3]+weights[4] = 100)
);
insert into public.settings(region, year) values ('Pemerintah Daerah', '2026');
create table public.section_definitions (
  id text primary key, module text not null, section text not null, unique(module, section)
);
create table public.section_rows (
  id text primary key default gen_random_uuid()::text, module text not null, section text not null,
  "opdId" text references public.opd(id), code text not null, description text not null check (length(trim(description)) > 0),
  unit text not null, value text not null, period text not null, status text not null,
  foreign key (module, section) references public.section_definitions(module, section)
);
create table public.notifications (
  id text primary key default gen_random_uuid()::text, "opdId" text references public.opd(id),
  title text not null, text text not null, route text not null check (route ~ '^/[^/]'), created_at timestamptz not null default now()
);
create table public.notification_reads (
  notification_id text not null references public.notifications(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key(notification_id, user_id)
);
create table public.evidence (
  id text primary key default gen_random_uuid()::text,
  "activityId" text references public.activities(id), "lhpId" text references public.lhp(id),
  name text not null, path text not null unique, date date not null default current_date,
  size bigint not null check (size > 0 and size <= 10485760), mime text not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  check (num_nonnulls("activityId", "lhpId") = 1),
  check (coalesce(path = 'activities/' || "activityId" || '/' || id, false) or coalesce(path = 'lhp/' || replace("lhpId", '/', '_') || '/' || id, false))
);
create table public.audit_logs (
  id bigint generated always as identity primary key, actor_id uuid references auth.users(id) on delete set null,
  table_name text not null, record_id text not null, operation text not null,
  old_data jsonb, new_data jsonb, created_at timestamptz not null default now()
);

create function private.bump_version() returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1; new.created_at := old.created_at; new.updated_at := clock_timestamp(); return new;
end $$;
create function private.audit_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs(actor_id, table_name, record_id, operation, old_data, new_data)
  values (auth.uid(), tg_table_name, coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id'), tg_op, to_jsonb(old), to_jsonb(new));
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['activities','milestones','warnings','procurement','lhp','settings','section_rows'] loop
    execute format('alter table public.%I add column version integer not null default 1, add column created_at timestamptz not null default now(), add column updated_at timestamptz not null default now()', t);
    execute format('create trigger version_record before update on public.%I for each row execute function private.bump_version()', t);
  end loop;
  foreach t in array array['opd','profiles','activities','milestones','warnings','procurement','lhp','settings','section_rows','evidence','notifications'] loop
    execute format('create trigger audit_record after insert or update or delete on public.%I for each row execute function private.audit_change()', t);
  end loop;
  foreach t in array array['opd','profiles','activities','milestones','warnings','procurement','lhp','settings','section_definitions','section_rows','notifications','notification_reads','evidence','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant insert, update, delete on public.opd, public.activities, public.milestones, public.warnings, public.procurement, public.lhp, public.section_rows, public.notifications to authenticated;
grant update on public.settings to authenticated;
grant update(name) on public.profiles to authenticated;
grant insert, delete on public.evidence to authenticated;
grant insert on public.notification_reads to authenticated;

create policy profile_read on public.profiles for select to authenticated using (id = auth.uid() or private.current_role() = 'Admin KSKK');
create policy profile_name on public.profiles for update to authenticated using (id = auth.uid() and active) with check (id = auth.uid() and active);
create policy opd_read on public.opd for select to authenticated using (private.can_read_opd(id));
create policy opd_write on public.opd for all to authenticated using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');
create policy activity_read on public.activities for select to authenticated using (private.can_read_opd("opdId"));
create policy activity_write on public.activities for all to authenticated using (private.can_write_opd("opdId")) with check (private.can_write_opd("opdId"));

create function private.can_access_activity(activity_id text, writing boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.activities where id = activity_id and case when writing then private.can_write_opd("opdId") else private.can_read_opd("opdId") end)
$$;
do $$ declare t text; begin
  foreach t in array array['milestones','warnings','procurement'] loop
    execute format('create policy child_read on public.%I for select to authenticated using (private.can_access_activity("activityId"))', t);
    execute format('create policy child_write on public.%I for all to authenticated using (private.can_access_activity("activityId", true)) with check (private.can_access_activity("activityId", true))', t);
  end loop;
end $$;
create policy lhp_read on public.lhp for select to authenticated using (private.can_read_opd("opdId"));
create policy lhp_write on public.lhp for all to authenticated using (private.current_role() in ('Admin KSKK','Inspektorat/APIP') or private.can_write_opd("opdId")) with check (private.current_role() in ('Admin KSKK','Inspektorat/APIP') or private.can_write_opd("opdId"));
-- OPD staff may follow up a finding, but only APIP/admin can author or close one.
create function private.guard_lhp() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or private.current_role() in ('Admin KSKK','Inspektorat/APIP') then return coalesce(new,old); end if;
  if tg_op <> 'UPDATE' then raise exception 'Hanya APIP/Admin dapat membuat atau menghapus temuan.' using errcode = '42501'; end if;
  if (to_jsonb(new) - array['action','status','version','updated_at']) is distinct from (to_jsonb(old) - array['action','status','version','updated_at']) or (new.status = 'Selesai' and old.status <> 'Selesai') then
    raise exception 'Hanya APIP/Admin dapat mengubah temuan atau menyatakan selesai.' using errcode = '42501';
  end if; return new;
end $$;
create trigger guard_lhp before insert or update or delete on public.lhp for each row execute function private.guard_lhp();
create policy settings_read on public.settings for select to authenticated using (private.current_role() is not null);
create policy settings_write on public.settings for update to authenticated using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');
create policy definitions_read on public.section_definitions for select to authenticated using (private.current_role() is not null);
create policy section_read on public.section_rows for select to authenticated using (private.can_read_opd("opdId") and (module <> 'pengaturan' or private.current_role() = 'Admin KSKK'));
create policy section_write on public.section_rows for all to authenticated using (
  (module = 'pengaturan' and private.current_role() = 'Admin KSKK') or
  (module <> 'pengaturan' and (private.can_write_opd("opdId") or (module = 'apip' and private.current_role() = 'Inspektorat/APIP')))
) with check (
  (module = 'pengaturan' and private.current_role() = 'Admin KSKK') or
  (module <> 'pengaturan' and (private.can_write_opd("opdId") or (module = 'apip' and private.current_role() = 'Inspektorat/APIP')))
);
create policy notification_read on public.notifications for select to authenticated using (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")));
create policy notification_write on public.notifications for all to authenticated using (private.current_role() in ('Admin KSKK','Tim Pengendali KSKK')) with check (private.current_role() in ('Admin KSKK','Tim Pengendali KSKK'));
create policy read_own on public.notification_reads for select to authenticated using (user_id = auth.uid());
create policy mark_own on public.notification_reads for insert to authenticated with check (user_id = auth.uid() and exists(select 1 from public.notifications where id = notification_id));
create policy audit_read on public.audit_logs for select to authenticated using (private.current_role() in ('Admin KSKK','Inspektorat/APIP'));

create function private.can_access_evidence(activity_id text, lhp_id text, writing boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
  select case when activity_id is not null then private.can_access_activity(activity_id, writing)
    else exists(select 1 from public.lhp where id = lhp_id and case when writing then private.can_write_opd("opdId") or private.current_role() = 'Inspektorat/APIP' else private.can_read_opd("opdId") end) end
$$;
create policy evidence_read on public.evidence for select to authenticated using (private.can_access_evidence("activityId", "lhpId"));
create policy evidence_insert on public.evidence for insert to authenticated with check (created_by = auth.uid() and private.can_access_evidence("activityId", "lhpId", true));
create policy evidence_delete on public.evidence for delete to authenticated using (private.can_access_evidence("activityId", "lhpId", true));

-- Private objects require an authorized metadata row. Upload creates metadata first;
-- failed uploads remove it. Deletion removes the object before its metadata.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('kskk-evidence','kskk-evidence',false,10485760,array['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict(id) do nothing;
create policy kskk_file_read on storage.objects for select to authenticated using (bucket_id = 'kskk-evidence' and exists(select 1 from public.evidence e where e.path = storage.objects.name));
create policy kskk_file_insert on storage.objects for insert to authenticated with check (bucket_id = 'kskk-evidence' and exists(select 1 from public.evidence e where e.path = storage.objects.name and e.created_by = auth.uid() and private.can_access_evidence(e."activityId",e."lhpId",true)));
create policy kskk_file_delete on storage.objects for delete to authenticated using (bucket_id = 'kskk-evidence' and exists(select 1 from public.evidence e where e.path = storage.objects.name and private.can_access_evidence(e."activityId",e."lhpId",true)));

-- Atomic mutations with optimistic locking. SECURITY INVOKER preserves every RLS policy.
create function public.kskk_apply_changes(changes jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare change jsonb; t text; payload jsonb; cols text; vals text; assignments text; affected integer;
begin
  if private.current_role() is null then raise exception 'Akun tidak aktif.' using errcode = '42501'; end if;
  if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 500 then raise exception 'Perubahan tidak valid.'; end if;
  for change in select value from jsonb_array_elements(changes) loop
    t := change->>'table'; payload := change->'record';
    if t = 'notification_reads' then
      insert into public.notification_reads(notification_id) values (change->>'id') on conflict do nothing;
      continue;
    end if;
    if t is null or t not in ('activities','milestones','warnings','procurement','lhp','settings','section_rows') then raise exception 'Tabel tidak diizinkan.' using errcode = '42501'; end if;
    if change->>'operation' = 'delete' then
      execute format('delete from public.%I where id = $1 and version = $2', t) using change->>'id', (change->>'version')::integer;
    elsif change->>'operation' in ('insert','update') then
      if jsonb_typeof(payload) <> 'object' or payload->>'id' is distinct from change->>'id' or payload ?| array['version','created_at','updated_at'] then raise exception 'Record tidak valid.'; end if;
      if exists(select 1 from jsonb_object_keys(payload) k where not exists(select 1 from pg_catalog.pg_attribute a where a.attrelid = format('public.%I',t)::regclass and a.attname = k and a.attnum > 0 and not a.attisdropped)) then raise exception 'Kolom tidak valid.'; end if;
      select string_agg(format('%I',k),', '), string_agg(format('r.%I',k),', '), string_agg(format('%I = r.%I',k,k),', ')
        into cols, vals, assignments from jsonb_object_keys(payload) k;
      if change->>'operation' = 'insert' then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r',t,cols,vals,t) using payload;
      else
        execute format('update public.%I as target set %s from jsonb_populate_record(null::public.%I,$1) r where target.id = $2 and target.version = $3',t,assignments,t) using payload,change->>'id',(change->>'version')::integer;
      end if;
    else raise exception 'Operasi tidak valid.'; end if;
    get diagnostics affected = row_count;
    if affected <> 1 then raise exception 'Data berubah atau akses ditolak. Muat ulang sebelum menyimpan.' using errcode = '40001'; end if;
  end loop;
end $$;
revoke all on function public.kskk_apply_changes(jsonb) from public, anon;
grant execute on function public.kskk_apply_changes(jsonb) to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on function private.current_role(), private.can_read_opd(text), private.can_write_opd(text), private.can_access_activity(text,boolean), private.can_access_evidence(text,text,boolean) to authenticated;

create index activities_opd on public.activities("opdId");
create index activities_deadline on public.activities(deadline);
create index milestones_activity on public.milestones("activityId");
create index warnings_activity on public.warnings("activityId");
create index procurement_activity on public.procurement("activityId");
create index lhp_opd on public.lhp("opdId");
create index sections_lookup on public.section_rows(module,section,"opdId");
create index evidence_activity on public.evidence("activityId");
create index evidence_lhp on public.evidence("lhpId");
create index notification_reads_user on public.notification_reads(user_id);
create index audit_record on public.audit_logs(table_name,record_id,created_at desc);
