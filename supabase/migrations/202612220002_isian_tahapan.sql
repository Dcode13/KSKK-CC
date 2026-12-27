-- Isian tahapan KSKK 2027: tanggal selesai, bukti, dan kendala setiap tahap (kolom J, K, L Excel "TEMPLATE KSKK
-- RINCI"), per tahun kerja, unit, dan objek. Status tahap, status langkah, dan Nilai Kecepatan tidak disimpan; semuanya
-- dihitung dari tanggal selesai oleh src/lib/kskk/tahapan.ts.
--
-- Pemeriksa dimensi hanya memeriksa tahap hasil akhir (keputusan 22 Des 2026): isian tahap itu berstatus Dilaporkan,
-- lalu Terverifikasi atau Dikembalikan dengan catatan. Isian tahap lain tidak berstatus dan tidak diperiksa. Setelah
-- hasil akhir terverifikasi, tahap sebelumnya terkunci; tahap sesudah hasil akhir tetap dapat diisi karena hanya
-- dipantau. Tahapan dokumen pedoman (stages, stage_documents) dan catatan instrumen (instrument_records) tidak diubah.

-- 1. Penanggung jawab langkah. 90 langkah memakai instrument_steps.author. 76 langkah yang dicatat pada tahapan
--    pedoman mengikuti penyusun tahapan itu (stages.author), sama dengan menu per role; 7 langkah modul ditetapkan
--    di sini. Pengujian memastikan isinya sama dengan recordedIn, partOfStage, dan handledBy di monev-catalog.ts.
alter table private.instrument_links
  add column "stageId" text,
  add column author text check (author in ('BUPATI','SEKDA','BAPPEDA','BPKAD','APIP','OPD','KEPALA_OPD','TIM_RENJA','TIM'));
update private.instrument_links l set "stageId" = v.stage from (values
  ('D01.01.01','rpjmd-tim'), ('D01.01.02','rpjmd-rancangan-awal'), ('D01.01.03','rpjmd-penyempurnaan'), ('D01.01.04','rpjmd-musrenbang'),
  ('D01.01.05','rpjmd-reviu'), ('D01.01.06','rpjmd-perda'), ('D01.02.01','renstra-tim'), ('D01.02.02','renstra-rancangan-awal'),
  ('D01.02.03','renstra-forum'), ('D01.02.04','renstra-rancangan-akhir'), ('D01.02.05','renstra-verifikasi'), ('D01.02.06','renstra-reviu'),
  ('D01.02.07','renstra-perbup'), ('D01.03.01','sk-tim-rkpd'), ('D01.03.03','rancangan-rkpd'), ('D01.03.05','musrenbang-rkpd'),
  ('D01.03.06','perbup-rkpd'), ('D01.03.07','perbup-rkpd'), ('D01.04.01','se-renja'), ('D01.04.02','sk-tim-renja-pd'),
  ('D01.04.03','rancangan-renja-pd'), ('D01.04.04','renja-pd'), ('D01.05.01','pokir-dprd'), ('D01.05.02','pokir-dprd'),
  ('D01.05.03','pokir-dprd'), ('D01.05.04','musdes'), ('D01.05.05','rkpdes'), ('D01.06.01','data-sektoral-rencana'),
  ('D01.06.02','data-sektoral-pengumpulan'), ('D01.06.03','data-sektoral-verifikasi'), ('D01.06.04','data-sektoral-finalisasi'), ('D02.01.01','sk-tim-ssh'),
  ('D02.01.02','usulan-ssh'), ('D02.01.03','survei-ssh'), ('D02.01.04','perbup-ssh'), ('D02.01.05','perbup-ssh'),
  ('D02.01.06','perbup-ssh'), ('D02.02.01','usulan-ssh-perubahan'), ('D02.02.02','survei-ssh-perubahan'), ('D02.02.03','perbup-ssh-perubahan'),
  ('D02.02.04','perbup-ssh-perubahan'), ('D02.03.01','kua-ppas'), ('D02.03.02','kua-ppas'), ('D02.03.03','rka-pd'),
  ('D02.03.04','perda-apbd'), ('D02.04.01','apbdp-evaluasi'), ('D02.04.02','apbdp-usulan-dpa'), ('D02.04.03','apbdp-kesepakatan'),
  ('D02.04.04','apbdp-rka'), ('D02.04.05','apbdp-rka'), ('D02.05.01','apbdes-rancangan'), ('D02.05.02','apbdes-evaluasi'),
  ('D02.05.03','apbdes-perdes'), ('D03.01.01','sk-pengelola'), ('D03.01.02','sk-pengelola'), ('D03.02.01','dokumen-pemilihan'),
  ('D03.02.02','rup'), ('D03.02.03','dokumen-pemilihan'), ('D08.01.01','rup'), ('D08.01.03','dokumen-pemilihan'),
  ('D09.02.01','lkpj'), ('D09.02.02','lkpj'), ('D09.02.03','lkpj'), ('D09.03.01','tutup-buku'),
  ('D09.03.02','rekonsiliasi'), ('D09.03.03','lk-opd'), ('D09.03.04','lkpd'), ('D09.03.05','perda-pertanggungjawaban'),
  ('D09.03.06','perda-pertanggungjawaban'), ('D09.04.01','data-kinerja-pd'), ('D09.04.02','lakip'), ('D09.04.03','lakip'),
  ('D09.04.04','lakip'), ('D09.05.01','data-kinerja-pd'), ('D09.05.02','lppd'), ('D09.05.03','lppd')
) v(id, stage) where l.id = v.id;
-- Rencana aksi tindak lanjut LHP dan Laporan KSKK PD dikerjakan PD; evaluasi periodik dan usulan penghargaan
-- serta sanksi dikerjakan Administrator, pengganti Tim Pengendali KSKK.
update private.instrument_links set author = 'OPD' where id in ('D08.03.01','D08.03.02','D08.03.03','D08.03.04','D09.01.01');
update private.instrument_links set author = 'TIM' where id in ('D09.01.02','D09.01.03');
alter table private.instrument_links add constraint instrument_links_author check (num_nonnulls("stageId", author) = 1);
comment on column private.instrument_links."stageId" is 'Tahapan pedoman tempat langkah ini dicatat; penyusunnya penanggung jawab langkah.';
comment on column private.instrument_links.author is 'Penanggung jawab langkah yang dikerjakan di halaman modulnya sendiri.';

create function private.instrument_author(step_id text) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select author from public.instrument_steps where id = step_id),
    (select coalesce(s.author, l.author) from private.instrument_links l
      left join public.stages s on s.id = l."stageId" where l.id = step_id))
$$;
-- Pengisi tahapan: penanggung jawab langkah, dan untuk langkah tingkat PD juga Kepala dan Operator PD itu.
-- Administrator mengisi semuanya (has_stage_role).
create function private.fills_instrument_step(step_id text, opd_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_stage_role(private.instrument_author(step_id), opd_id)
    or (opd_id is not null and private.has_stage_role('OPD', opd_id))
$$;

-- 2. Isian.
alter table public.instrument_stages add constraint instrument_stages_step unique (id, "stepId");
create table public.instrument_stage_entries (
  id text primary key default gen_random_uuid()::text,
  "stageId" text not null,
  "stepId" text not null,
  year text not null check (year ~ '^[0-9]{4}$'),
  "opdId" text references public.opd(id),
  object text not null default '' check (length(object) <= 200),
  "completedOn" date not null,
  document text not null default '' check (length(document) <= 500),
  obstacle text not null default '' check (length(obstacle) <= 2000),
  status text check (status in ('Dilaporkan', 'Dikembalikan', 'Terverifikasi')),
  "reviewNote" text not null default '' check (length("reviewNote") <= 2000),
  "verifiedAt" timestamptz, "verifiedBy" uuid references auth.users(id) on delete set null,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint instrument_stage_entries_stage foreign key ("stageId", "stepId") references public.instrument_stages(id, "stepId")
);
comment on table public.instrument_stage_entries is 'Isian tahapan KSKK: tanggal selesai, bukti, dan kendala; hanya tahap hasil akhir yang berstatus dan diperiksa.';
comment on column public.instrument_stage_entries.year is 'Tahun kerja (settings.year), tahun yang dipakai untuk menghitung tanggal batas tahapan.';
comment on column public.instrument_stage_entries."opdId" is 'Perangkat daerah; kosong untuk langkah se-kabupaten.';
comment on column public.instrument_stage_entries.object is 'Paket atau desa bila langkahnya dicatat per objek (instrument_steps."objectLabel"); selain itu kosong.';
comment on column public.instrument_stage_entries.document is 'Bukti: nama atau nomor dokumen. Wajib pada tahap hasil akhir.';
comment on column public.instrument_stage_entries.obstacle is 'Kendala. Tahap bertanda "bila" yang tidak terjadi tetap diberi tanggal dengan kendala "Tidak ada".';
comment on column public.instrument_stage_entries.status is 'Hanya tahap hasil akhir: Dilaporkan, Dikembalikan, atau Terverifikasi. Kosong pada tahap lain.';
create unique index instrument_stage_entries_slot on public.instrument_stage_entries
  ("stageId", year, coalesce("opdId", ''), lower(object));
create index instrument_stage_entries_step on public.instrument_stage_entries ("stepId", year);
create index instrument_stage_entries_opd on public.instrument_stage_entries ("opdId");

-- Pemeriksaan isian satu langkah, di luar RLS akun yang sedang menyimpan.
create function private.stage_entries_missing(step_id text, before_position integer, p_year text, opd_id text, p_object text)
  returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.instrument_stages s
  where s."stepId" = step_id and s.position < before_position and not exists(
    select 1 from public.instrument_stage_entries e where e."stageId" = s.id and e.year = p_year
      and e."opdId" is not distinct from opd_id and lower(e.object) = lower(p_object))
$$;
create function private.stage_entry_locked(step_id text, p_position integer, p_year text, opd_id text, p_object text)
  returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.instrument_stage_entries e join public.instrument_stages f on f.id = e."stageId"
    where f."stepId" = step_id and f.final and f.position > p_position and e.year = p_year
      and e."opdId" is not distinct from opd_id and lower(e.object) = lower(p_object) and e.status = 'Terverifikasi')
$$;

create function private.guard_instrument_stage_entry() returns trigger language plpgsql set search_path = '' as $$
declare st public.instrument_stages; slot public.instrument_stage_entries := coalesce(old, new);
  master public.instrument_steps; fill boolean; admin boolean; review text; event text := '';
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  select * into st from public.instrument_stages where id = slot."stageId";
  if st.id is null then raise exception 'Tahap tidak dikenal.' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then
    new."stepId" := st."stepId";
    if (private.instrument_scope(st."stepId") = 'opd') <> (new."opdId" is not null) then
      raise exception 'Perangkat daerah isian tidak sesuai dengan cakupan langkahnya.' using errcode = '23514';
    end if;
    select * into master from public.instrument_steps where id = st."stepId";
    if master.id is not null and not master.active then
      raise exception 'Langkah instrumen ini tidak digunakan.' using errcode = '23514';
    end if;
    new.object := trim(new.object);
    if (coalesce(master."objectLabel", '') = '') <> (new.object = '') then
      raise exception 'Isian objek tidak sesuai dengan langkahnya.' using errcode = '23514';
    end if;
    slot := new;
  end if;
  fill := private.fills_instrument_step(st."stepId", slot."opdId");
  admin := private.current_role() = 'Admin KSKK';
  if not fill and tg_op <> 'UPDATE' then
    raise exception 'Isian tahap diisi oleh penanggung jawab langkah ini.' using errcode = '42501';
  end if;
  -- Tahap sebelum hasil akhir terkunci setelah hasil akhirnya terverifikasi, kecuali bagi Administrator.
  if not st.final and not admin
    and private.stage_entry_locked(st."stepId", st.position, slot.year, slot."opdId", slot.object) then
    raise exception 'Hasil akhir langkah ini sudah terverifikasi; tahap sebelumnya tidak dapat diubah.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    if old.status = 'Terverifikasi' and not admin then
      raise exception 'Isian yang sudah terverifikasi hanya dapat dihapus Administrator.' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and (new."stageId", new."stepId", new.year, new."opdId", new.object)
    is distinct from (old."stageId", old."stepId", old.year, old."opdId", old.object) then
    raise exception 'Tahap, tahun, perangkat daerah, dan objek isian tidak dapat diubah.' using errcode = '42501';
  end if;
  new.document := trim(new.document); new.obstacle := trim(new.obstacle);
  if new."completedOn" > (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Tanggal selesai tidak boleh melewati hari ini.' using errcode = '23514';
  end if;

  if not st.final then
    if not fill then raise exception 'Isian tahap diisi oleh penanggung jawab langkah ini.' using errcode = '42501'; end if;
    if new.status is not null then raise exception 'Hanya tahap hasil akhir yang diperiksa.' using errcode = '23514'; end if;
    new."reviewNote" := ''; new."verifiedAt" := null; new."verifiedBy" := null;
    new.history := coalesce(old.history, '[]');
    return new;
  end if;

  -- Tahap hasil akhir.
  if new.document = '' then raise exception 'Bukti hasil akhir wajib diisi.' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then
    if coalesce(new.status, 'Dilaporkan') <> 'Dilaporkan' then
      raise exception 'Isian hasil akhir baru harus berstatus Dilaporkan.' using errcode = '23514';
    end if;
    if private.stage_entries_missing(st."stepId", st.position, new.year, new."opdId", new.object) > 0 then
      raise exception 'Isi dulu tanggal selesai semua tahap sebelum hasil akhir.' using errcode = '23514';
    end if;
    new.status := 'Dilaporkan'; new."reviewNote" := ''; new."verifiedAt" := null; new."verifiedBy" := null;
    new.history := jsonb_build_array(private.history_entry('Dilaporkan', null, ''));
    return new;
  end if;
  review := trim(new."reviewNote");
  new."reviewNote" := old."reviewNote"; new."verifiedAt" := old."verifiedAt"; new."verifiedBy" := old."verifiedBy";
  new.history := old.history;
  if new.status = old.status or (old.status = 'Dikembalikan' and new.status = 'Dilaporkan') then
    if not fill or (old.status = 'Terverifikasi' and not admin) then
      raise exception 'Isian hasil akhir hanya dapat diubah pengisinya sebelum terverifikasi.' using errcode = '42501';
    end if;
    if new.status = old.status then
      if old.status <> 'Terverifikasi' then return new; end if;
      event := 'Isian dikoreksi Administrator.';
    else
      if private.stage_entries_missing(st."stepId", st.position, new.year, new."opdId", new.object) > 0 then
        raise exception 'Isi dulu tanggal selesai semua tahap sebelum hasil akhir.' using errcode = '23514';
      end if;
      new."reviewNote" := '';
    end if;
  else
    if not private.has_stage_role(left(st."stepId", 3), null) then
      raise exception 'Hasil akhir diperiksa oleh pemeriksa dimensi langkah ini.' using errcode = '42501';
    end if;
    if (new."completedOn", new.document, new.obstacle) is distinct from (old."completedOn", old.document, old.obstacle) then
      raise exception 'Isian tidak dapat diubah saat diperiksa.' using errcode = '42501';
    end if;
    if new.status = 'Terverifikasi' and old.status = 'Dilaporkan' then
      if private.stage_entries_missing(st."stepId", st.position, new.year, new."opdId", new.object) > 0 then
        raise exception 'Tahap sebelum hasil akhir belum lengkap.' using errcode = '23514';
      end if;
      new."verifiedAt" := now(); new."verifiedBy" := auth.uid(); new."reviewNote" := '';
    elsif new.status = 'Dikembalikan' and old.status in ('Dilaporkan', 'Terverifikasi') then
      if review = '' then raise exception 'Catatan pengembalian wajib diisi.' using errcode = '23514'; end if;
      new."reviewNote" := review; new."verifiedAt" := null; new."verifiedBy" := null; event := review;
    else
      raise exception 'Perpindahan status isian dari % ke % tidak diizinkan.', old.status, new.status using errcode = '23514';
    end if;
  end if;
  new.history := old.history || private.history_entry(new.status, old.status, event);
  return new;
end $$;
create trigger guard_instrument_stage_entry before insert or update or delete on public.instrument_stage_entries
  for each row execute function private.guard_instrument_stage_entry();

-- Pengembalian diberitahukan kepada PD-nya, seperti catatan instrumen.
create function private.notify_instrument_stage_entry() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from 'Dikembalikan' or old.status = 'Dikembalikan' or new."opdId" is null then return null; end if;
  perform private.notify('DIKEMBALIKAN', 'Hasil akhir ' || s.no || ' ' || s.name || ' TA ' || new.year || ' dikembalikan: '
    || new."reviewNote", '/kotak-masuk', new."opdId")
  from public.instrument_stages s where s.id = new."stageId";
  return null;
end $$;
create trigger notify_instrument_stage_entry after update of status on public.instrument_stage_entries
  for each row execute function private.notify_instrument_stage_entry();

-- 3. Hak akses: dibaca menurut batas OPD; pemeriksa hanya dimensinya. Siapa yang boleh menulis ditentukan pemicunya.
create trigger version_record before update on public.instrument_stage_entries for each row execute function private.bump_version();
create trigger audit_record after insert or update or delete on public.instrument_stage_entries for each row execute function private.audit_change();
alter table public.instrument_stage_entries enable row level security;
revoke all on public.instrument_stage_entries from anon, authenticated;
grant select, insert, update, delete on public.instrument_stage_entries to authenticated;
create policy instrument_stage_entry_access on public.instrument_stage_entries for all to authenticated
  using (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")))
  with check (private.current_role() is not null and ("opdId" is null or private.can_read_opd("opdId")));
create policy reviewer_stage_entries on public.instrument_stage_entries for all to authenticated
  using (private.review_dimension() = left("stepId", 3)) with check (private.review_dimension() = left("stepId", 3));
create policy reviewer_stage_entries_scope on public.instrument_stage_entries as restrictive for all to authenticated
  using (private.review_dimension() is null or private.review_dimension() = left("stepId", 3))
  with check (private.review_dimension() is null or private.review_dimension() = left("stepId", 3));

revoke all on function private.instrument_author(text), private.fills_instrument_step(text, text),
  private.stage_entries_missing(text, integer, text, text, text), private.stage_entry_locked(text, integer, text, text, text),
  private.guard_instrument_stage_entry(), private.notify_instrument_stage_entry() from public, anon;
grant execute on function private.instrument_author(text), private.fills_instrument_step(text, text),
  private.stage_entries_missing(text, integer, text, text, text), private.stage_entry_locked(text, integer, text, text, text)
  to authenticated;

-- 4. Disimpan lewat kskk_apply_changes dan diperbarui otomatis lewat Supabase Realtime.
create or replace function private.savable_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['activities','milestones','warnings','procurement','lhp','settings','section_rows',
    'stages','stage_documents','stage_unlocks','kskk_reports','kskk_decisions','villages','village_progress',
    'instrument_steps','instrument_records','instrument_scores','instrument_stage_entries']
$$;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'instrument_stage_entries') then
    alter publication supabase_realtime add table public.instrument_stage_entries;
  end if;
end $$;
