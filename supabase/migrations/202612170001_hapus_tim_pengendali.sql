-- Tim Pengendali KSKK tidak dipakai lagi. Tugasnya dijalankan Administrator Sistem dan sembilan pemeriksa dimensi.
-- Profilnya sudah dinonaktifkan oleh 202612160002. Migrasi ini menghapus peran itu dari aturan akses,
-- fungsi, pesan galat dan data contoh. Nilai enum 'Tim Pengendali KSKK' tetap ada karena PostgreSQL tidak dapat
-- menghapus nilai enum yang masih dipakai baris profil lama; constraint profiles_pemeriksa tetap mencegah aktivasinya.

-- 1. Aturan akses: hanya Administrator (dan peran lain yang sudah tercantum).
alter policy audit_read on public.audit_logs
  using (private.current_role() in ('Admin KSKK', 'Inspektorat/APIP'));
alter policy decision_write on public.kskk_decisions
  using (private.current_role() in ('Admin KSKK', 'Pimpinan Daerah'))
  with check (private.current_role() in ('Admin KSKK', 'Pimpinan Daerah'));
alter policy notification_write on public.notifications
  using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');
alter policy settings_write on public.settings
  using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');
alter policy unlock_insert on public.stage_unlocks
  with check (private.current_role() = 'Admin KSKK' and created_by = auth.uid());
alter policy stage_write on public.stages
  using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');
alter policy village_write on public.villages
  using (private.current_role() = 'Admin KSKK') with check (private.current_role() = 'Admin KSKK');

-- 2. Fungsi pemeriksa hak akses.
create or replace function private.can_read_opd(opd_id text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and
    (role in ('Admin KSKK', 'Pimpinan Daerah', 'Sekretaris Daerah', 'Inspektorat/APIP', 'Bappeda', 'BPKAD/TAPD')
     or "opdId" = opd_id))
$$;

create or replace function private.can_write_opd(opd_id text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and
    (role = 'Admin KSKK' or (role in ('Kepala OPD', 'Operator OPD') and "opdId" = opd_id)))
$$;

create or replace function private.can_access_attachment(activity_id text, lhp_id text, document_id text,
  report_id text, decision_id text, writing boolean default false) returns boolean
  language sql stable security definer set search_path = '' as $$
  select case
    when activity_id is not null or lhp_id is not null then private.can_access_evidence(activity_id, lhp_id, writing)
    when document_id is not null then exists(select 1 from public.stage_documents d join public.stages s on s.id = d."stageId" where d.id = document_id and
      case when writing then d.status <> 'Ditetapkan' and (private.has_stage_role(s.author, d."opdId")
        or (s.approver <> 'BUPATI' and private.has_stage_role(s.approver, d."opdId"))
        or (s.verifier is not null and private.has_stage_role(s.verifier, d."opdId")))
      else private.current_role() is not null and (d."opdId" is null or private.can_read_opd(d."opdId")) end)
    when report_id is not null then exists(select 1 from public.kskk_reports r where r.id = report_id and
      case when writing then r.status = 'Draf' and private.has_stage_role('OPD', r."opdId") else private.can_read_opd(r."opdId") end)
    when decision_id is not null then exists(select 1 from public.kskk_decisions k where k.id = decision_id and
      case when writing then k.status = 'Diusulkan' and private.current_role() in ('Admin KSKK', 'Pimpinan Daerah')
      else private.can_read_opd(k."opdId") and private.current_role() not in ('Bappeda', 'BPKAD/TAPD') end)
    else false end
$$;

-- 3. Pemicu dan RPC: peran yang sama, pesan galat menyebut Administrator.
create or replace function private.guard_activity() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and private.current_role() in ('Kepala OPD', 'Operator OPD')
     and not private.stage_gate_open('rok', new.year, new."opdId") then
    raise exception 'ROK TA % dapat dibuat setelah Renja PD ditetapkan Bupati atau dibuka Administrator.', new.year;
  end if;
  return new;
end $$;

create or replace function private.guard_decision() returns trigger
  language plpgsql set search_path = '' as $$
declare tim boolean := private.has_stage_role('TIM', null);
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'Diusulkan' or not tim then raise exception 'Hanya usulan yang belum diputuskan yang dapat dihapus Administrator.' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if not tim then raise exception 'Usulan penghargaan dan sanksi disusun oleh Administrator.' using errcode = '42501'; end if;
    if new.status <> 'Diusulkan' then raise exception 'Usulan baru harus berstatus Diusulkan.' using errcode = '23514'; end if;
    new."decreeNumber" := ''; new."decisionNote" := ''; new."proposedAt" := now(); new."proposedBy" := auth.uid();
    new."decidedAt" := null; new."decidedBy" := null;
    new.history := jsonb_build_array(private.history_entry('Diusulkan', null, ''));
    return new;
  end if;
  if old.status <> 'Diusulkan' then raise exception 'Keputusan yang sudah ditetapkan atau ditolak tidak dapat diubah.' using errcode = '42501'; end if;
  new."proposedAt" := old."proposedAt"; new."proposedBy" := old."proposedBy"; new."decidedAt" := old."decidedAt"; new."decidedBy" := old."decidedBy";
  new.history := old.history;
  if new.status = 'Diusulkan' then
    if not tim then raise exception 'Usulan hanya dapat diubah Administrator.' using errcode = '42501'; end if;
    new."decreeNumber" := old."decreeNumber"; new."decisionNote" := old."decisionNote";
    return new;
  end if;
  if not private.has_stage_role('BUPATI', null) then raise exception 'Penghargaan dan sanksi ditetapkan oleh Bupati.' using errcode = '42501'; end if;
  if (new.kind, new."opdId", new.period, new.recipient, new.basis) is distinct from (old.kind, old."opdId", old.period, old.recipient, old.basis) then
    raise exception 'Substansi usulan tidak dapat diubah saat diputuskan.' using errcode = '42501';
  end if;
  if new.status = 'Ditetapkan' then
    if length(trim(new."decreeNumber")) = 0 then raise exception 'Isi nomor Keputusan Bupati.' using errcode = '23514'; end if;
    if not exists(select 1 from public.evidence where "decisionId" = old.id) then
      raise exception 'Unggah Keputusan Bupati sebelum menetapkan.' using errcode = '23514';
    end if;
  else
    if length(trim(new."decisionNote")) = 0 then raise exception 'Tuliskan alasan penolakan.' using errcode = '23514'; end if;
    new."decreeNumber" := '';
  end if;
  new."decidedAt" := now(); new."decidedBy" := auth.uid();
  new.history := old.history || private.history_entry(new.status, old.status, case when new.status = 'Ditetapkan' then 'Nomor ' || trim(new."decreeNumber") else new."decisionNote" end);
  return new;
end $$;

create or replace function private.guard_stage_cycle() returns trigger
  language plpgsql set search_path = '' as $$
declare inaugurated date; s public.stages;
begin
  if current_user <> 'authenticated' then return new; end if;
  select * into s from public.stages where id = new."stageId";
  if s.scope = 'desa' then
    raise exception 'Tahapan desa dicatat per desa pada halaman Musdes & APBDes.' using errcode = '23514';
  end if;
  if s.cycle is distinct from 'periode' then return new; end if;
  select "inaugurationDate" into inaugurated from public.settings where id = 'global';
  if inaugurated is null then
    raise exception 'Tanggal pelantikan KDH belum diisi. Administrator mengisinya di Pengaturan.' using errcode = '23514';
  end if;
  if new.year <> extract(year from inaugurated)::integer::text then
    raise exception 'Dokumen RPJMD dan Renstra PD mengikuti masa jabatan KDH yang dilantik tahun %.', extract(year from inaugurated)::integer
      using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function private.guard_warning() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if private.current_role() = 'Admin KSKK' then
    if tg_op = 'DELETE' then return old; end if;
    if tg_op = 'UPDATE' then
      if new.resolved is distinct from old.resolved then
        if new.resolved and length(trim(new.action)) = 0 then
          raise exception 'Isi tindakan korektif sebelum menutup warning.' using errcode = '23514';
        end if;
        new.history := old.history || jsonb_build_array(jsonb_build_object('date', (now() at time zone 'Asia/Makassar')::date,
          'text', case when new.resolved then 'Ditutup setelah tindakan korektif diverifikasi oleh ' else 'Dibuka kembali oleh ' end
            || coalesce((select name from public.profiles where id = auth.uid()), 'Administrator') || '.'));
      end if;
    end if;
    return new;
  end if;
  if tg_op <> 'UPDATE' then
    raise exception 'Warning dibuat oleh mesin EWS atau Administrator.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['action','cause','escalated','version','updated_at']) is distinct from
     (to_jsonb(old) - array['action','cause','escalated','version','updated_at']) or (old.escalated and not new.escalated) then
    raise exception 'OPD hanya dapat mengisi penyebab dan tindakan korektif. Penutupan warning dilakukan Administrator.' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.kskk_run_ews(force boolean default false) returns integer
  language plpgsql security definer set search_path = '' as $$
begin
  if private.current_role() is null then raise exception 'Akun tidak aktif.' using errcode = '42501'; end if;
  if force and private.current_role() <> 'Admin KSKK' then
    raise exception 'Hanya Administrator yang dapat menjalankan ulang EWS.' using errcode = '42501';
  end if;
  return private.kskk_ews_daily(force);
end $$;

-- 4. Data contoh submenu (dari seed demo). Tanpa seed, perintah ini tidak mengubah baris apa pun.
update public.section_rows set unit = 'Administrator Sistem' where unit = 'Tim Pengendali';
update public.section_rows set unit = 'Pemeriksa Instrumen Monev' where unit = 'Tim Pengendali KSKK';
update public.section_rows set description = 'Pemeriksa Instrumen Monev (D01–D09)' where description = 'Tim Pengendali KSKK';
