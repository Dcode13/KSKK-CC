-- Skor Instrumen Monev KSKK: 100/50/0 untuk kecepatan dan ketepatan pada 173 langkah, per unit dan tahun kerja.
--   Kecepatan  100 selesai sebelum/tepat tenggat, 50 terlambat sampai 7 hari, 0 lebih dari 7 hari (Sampul!B16).
--   Ketepatan  100 bukti lengkap dan sesuai substansi, 50 sebagian, 0 tidak ada (Sampul!B17).
-- Tim Pengendali menetapkan skornya; aplikasi hanya menyarankan. Yang belum dinilai tidak punya baris atau bernilai
-- NULL, bukan nol. Rata-rata, kategori, dan rekap sembilan dimensi dihitung di src/lib/kskk/monev-score.ts karena bobot
-- kedua aspek dan metode nilai keseluruhan belum ditetapkan pemilik instrumen.

-- 1. Cakupan 83 langkah yang dicatat pada tahapan atau modul lain. Langkah lainnya memakai instrument_steps.scope.
--    Pengujian memastikan isinya sama dengan src/lib/kskk/monev-catalog.ts.
create table private.instrument_links (
  id text primary key check (id ~ '^D[0-9]{2}\.[0-9]{2}\.[0-9]{2}$'),
  scope text not null check (scope in ('daerah', 'opd'))
);
insert into private.instrument_links (id, scope) select unnest(array[
  'D01.01.01','D01.01.02','D01.01.03','D01.01.04','D01.01.05','D01.01.06','D01.03.01','D01.03.03','D01.03.05',
  'D01.03.06','D01.03.07','D01.04.01','D01.05.01','D01.05.02','D01.05.03','D02.01.01','D02.01.03','D02.01.04',
  'D02.01.05','D02.01.06','D02.02.02','D02.02.03','D02.02.04','D02.03.01','D02.03.02','D02.03.04','D02.04.03',
  'D09.01.02','D09.01.03','D09.02.01','D09.02.02','D09.02.03','D09.03.04','D09.03.05','D09.03.06','D09.04.02',
  'D09.04.03','D09.04.04','D09.05.02','D09.05.03']), 'daerah';
insert into private.instrument_links (id, scope) select unnest(array[
  'D01.02.01','D01.02.02','D01.02.03','D01.02.04','D01.02.05','D01.02.06','D01.02.07','D01.04.02','D01.04.03',
  'D01.04.04','D01.05.04','D01.05.05','D01.06.01','D01.06.02','D01.06.03','D01.06.04','D02.01.02','D02.02.01',
  'D02.03.03','D02.04.01','D02.04.02','D02.04.04','D02.04.05','D02.05.01','D02.05.02','D02.05.03','D03.01.01',
  'D03.01.02','D03.02.01','D03.02.02','D03.02.03','D08.01.01','D08.01.03','D08.03.01','D08.03.02','D08.03.03',
  'D08.03.04','D09.01.01','D09.03.01','D09.03.02','D09.03.03','D09.04.01','D09.05.01']), 'opd';

-- 2. Skor satu pelaksanaan. Langkah berkala dinilai per periode dan langkah per objek dinilai per catatannya;
--    baris tanpa periode dan tanpa catatan berlaku untuk seluruh langkah dan didahulukan saat menghitung.
create table public.instrument_scores (
  id text primary key default gen_random_uuid()::text,
  "stepId" text not null check ("stepId" ~ '^D[0-9]{2}\.[0-9]{2}\.[0-9]{2}$'),
  year text not null check (year ~ '^[0-9]{4}$'),
  "opdId" text references public.opd(id),
  period text not null default '',
  "recordId" text references public.instrument_records(id) on delete cascade,
  applicable boolean not null default true,
  speed smallint check (speed in (0, 50, 100)),
  accuracy smallint check (accuracy in (0, 50, 100)),
  note text not null default '' check (length(note) <= 1000),
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint instrument_scores_value check (
    case when applicable then num_nonnulls(speed, accuracy) > 0 else num_nonnulls(speed, accuracy) = 0 end),
  constraint instrument_scores_reason check (
    length(trim(note)) > 0 or (applicable and coalesce(accuracy, 100) = 100)),
  constraint instrument_scores_target check (period = '' or "recordId" is null)
);
comment on column public.instrument_scores.year is 'Tahun kerja penilaian (settings.year), bukan siklus TA dokumennya.';
comment on column public.instrument_scores."opdId" is 'Perangkat daerah yang dinilai; kosong untuk langkah se-kabupaten.';
comment on column public.instrument_scores.applicable is 'Salah: langkah tidak berlaku bagi unit ini dan dikeluarkan dari penyebut; alasannya wajib diisi.';
create unique index instrument_scores_slot on public.instrument_scores
  ("stepId", year, coalesce("opdId", ''), period, coalesce("recordId", ''));
create index instrument_scores_opd on public.instrument_scores("opdId");
create index instrument_scores_record on public.instrument_scores("recordId");

create function private.instrument_scope(step_id text) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select scope from public.instrument_steps where id = step_id),
    (select scope from private.instrument_links where id = step_id))
$$;
create function private.score_label(s public.instrument_scores) returns text language sql immutable set search_path = '' as $$
  select case when s.applicable then concat_ws(' · ', 'Kecepatan ' || s.speed, 'Ketepatan ' || s.accuracy) else 'Tidak berlaku' end
$$;

create function private.guard_instrument_score() returns trigger language plpgsql set search_path = '' as $$
declare s public.instrument_steps; r public.instrument_records; scope text;
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if not private.has_stage_role('TIM', null) then
    raise exception 'Skor instrumen ditetapkan oleh Tim Pengendali KSKK.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.note := trim(new.note);
  if tg_op = 'UPDATE' then
    if (new."stepId", new.year, new."opdId", new.period, new."recordId")
      is distinct from (old."stepId", old.year, old."opdId", old.period, old."recordId") then
      raise exception 'Langkah, tahun, dan unit yang dinilai tidak dapat diubah.' using errcode = '42501';
    end if;
    new.history := old.history;
    if (new.applicable, new.speed, new.accuracy, new.note) is distinct from (old.applicable, old.speed, old.accuracy, old.note) then
      new.history := old.history || private.history_entry(private.score_label(new), private.score_label(old), new.note);
    end if;
    return new;
  end if;
  scope := private.instrument_scope(new."stepId");
  if scope is null then raise exception 'Langkah instrumen tidak dikenal.' using errcode = '23514'; end if;
  if (scope = 'opd') <> (new."opdId" is not null) then
    raise exception 'Unit yang dinilai tidak sesuai dengan cakupan langkahnya.' using errcode = '23514';
  end if;
  select * into s from public.instrument_steps where id = new."stepId";
  if new.period <> '' and (s.id is null or s."objectLabel" <> '' or not private.valid_period(s.frequency, new.period)) then
    raise exception 'Periode tidak sesuai dengan frekuensi langkah.' using errcode = '23514';
  end if;
  if new."recordId" is not null then
    select * into r from public.instrument_records where id = new."recordId";
    if r.id is null or s."objectLabel" = '' or r."stepId" <> new."stepId" or r."opdId" is distinct from new."opdId"
      or r.year::integer <> new.year::integer - s."yearOffset" then
      raise exception 'Catatan yang dinilai tidak sesuai dengan langkah, unit, atau tahunnya.' using errcode = '23514';
    end if;
  end if;
  new.history := jsonb_build_array(private.history_entry(private.score_label(new), null, new.note));
  return new;
end $$;
create trigger guard_instrument_score before insert or update or delete on public.instrument_scores
  for each row execute function private.guard_instrument_score();

-- Cakupan, frekuensi, dan objek langkah juga menentukan arti skornya.
create or replace function private.guard_instrument_step() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (new.id, new.dimension, new."groupId", new.sort) is distinct from (old.id, old.dimension, old."groupId", old.sort) then
    raise exception 'Identitas langkah instrumen tidak dapat diubah.' using errcode = '42501';
  end if;
  if (new.scope, new.frequency, new."objectLabel" = '', new."yearOffset") is distinct from (old.scope, old.frequency, old."objectLabel" = '', old."yearOffset")
    and (exists(select 1 from public.instrument_records where "stepId" = old.id)
      or exists(select 1 from public.instrument_scores where "stepId" = old.id)) then
    raise exception 'Cakupan, frekuensi, objek, dan siklus tahun tidak dapat diubah karena langkah ini sudah dicatat atau dinilai.' using errcode = '23514';
  end if;
  return new;
end $$;

-- 3. Hak akses: dibaca menurut batas OPD, ditulis Tim Pengendali dan Administrator.
create trigger version_record before update on public.instrument_scores for each row execute function private.bump_version();
create trigger audit_record after insert or update or delete on public.instrument_scores for each row execute function private.audit_change();
alter table public.instrument_scores enable row level security;
revoke all on public.instrument_scores from anon, authenticated;
grant select, insert, update, delete on public.instrument_scores to authenticated;
create policy instrument_score_read on public.instrument_scores for select to authenticated
  using (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")));
create policy instrument_score_insert on public.instrument_scores for insert to authenticated
  with check (private.has_stage_role('TIM', null));
create policy instrument_score_update on public.instrument_scores for update to authenticated
  using (private.has_stage_role('TIM', null)) with check (private.has_stage_role('TIM', null));
create policy instrument_score_delete on public.instrument_scores for delete to authenticated
  using (private.has_stage_role('TIM', null));

revoke all on private.instrument_links from public, anon, authenticated;
revoke all on function private.instrument_scope(text), private.score_label(public.instrument_scores),
  private.guard_instrument_score() from public, anon;
grant execute on function private.instrument_scope(text), private.score_label(public.instrument_scores) to authenticated;

create or replace function private.savable_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['activities','milestones','warnings','procurement','lhp','settings','section_rows',
    'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','villages','village_progress',
    'instrument_steps','instrument_records','instrument_scores']
$$;

-- 4. Pembaruan otomatis lewat Supabase Realtime.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'instrument_scores') then
    alter publication supabase_realtime add table public.instrument_scores;
  end if;
end $$;
