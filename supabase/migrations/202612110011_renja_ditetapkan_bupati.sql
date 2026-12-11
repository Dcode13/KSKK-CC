-- Penetapan Renja PD hanya oleh Bupati. Bappeda memverifikasi Rancangan Akhir dan mengajukannya,
-- tetapi tidak menetapkan apa pun:
--   5. Rancangan Akhir: Kepala PD mengunggah dan mengajukan; Bappeda memverifikasi (Diverifikasi) atau
--      mengembalikan untuk revisi. Verifikasi itu sekaligus mengajukan Penetapan Renja PD (langkah 6)
--      kepada Bupati.
--   6. Penetapan Renja PD: Bupati membuka berkas Rancangan Akhir lalu menetapkan dengan nomor Keputusan
--      Bupati; Rancangan Akhir ikut ditetapkan dengan nomor yang sama. Bila Bupati mengembalikannya,
--      Rancangan Akhir kembali ke Kepala PD untuk diperbaiki, lalu diverifikasi ulang Bappeda dan
--      diajukan kembali otomatis.
-- Dokumen yang sudah ditetapkan sebelum migrasi ini tidak diubah.

-- 1. Rancangan Akhir diverifikasi Bappeda dan ditetapkan Bupati (melalui Penetapan Renja PD).
update public.stages
   set verifier = 'BAPPEDA', approver = 'BUPATI',
       "dueNote" = 'Bersamaan dengan Musrenbang RKPD (maks. 15 Mei N-1). Setelah Forum Konsultasi Publik dan Musrenbang, Kepala PD mengunggah Rancangan Akhir; Bappeda memverifikasi keselarasan dengan RKPD lalu mengajukannya kepada Bupati, yang menetapkannya melalui Penetapan Renja PD'
 where id = 'rancangan-akhir-renja-pd';
update public.stages
   set "dueNote" = 'Diajukan otomatis saat Bappeda memverifikasi Rancangan Akhir; Bupati membuka berkasnya dan menetapkan melalui Keputusan Bupati, atau mengembalikannya kepada Kepala PD'
 where id = 'renja-pd';

-- 2. Verifikasi Bappeda (Diverifikasi) mengajukan Penetapan Renja PD kepada Bupati. Dokumen yang
--    dikembalikan Bupati (Revisi) diajukan ulang dengan berkas Rancangan Akhir terbaru.
create or replace function private.submit_renja_to_bupati() returns trigger language plpgsql security definer set search_path = '' as $$
declare unit text; doc_id text; inserted boolean;
begin
  if new."stageId" <> 'rancangan-akhir-renja-pd' or new.status <> 'Diverifikasi' or old.status = 'Diverifikasi' then
    return null;
  end if;
  select short into unit from public.opd where id = new."opdId";
  insert into public.stage_documents as d (id, "stageId", year, "opdId", title, note, status,
      "submittedAt", "submittedBy", "sourceId", history)
  values (gen_random_uuid()::text, 'renja-pd', new.year, new."opdId",
      'Keputusan Bupati tentang Renja PD ' || coalesce(unit, new."opdId") || ' TA ' || new.year,
      'Rancangan Akhir yang diverifikasi Bappeda: ' || new.title, 'Diajukan', now(), auth.uid(), new.id,
      jsonb_build_array(private.history_entry('Diajukan', null, 'Rancangan Akhir diverifikasi Bappeda dan diajukan kepada Bupati')))
  on conflict ("stageId", year, "opdId") do update
     set status = 'Diajukan', "sourceId" = excluded."sourceId", "submittedAt" = excluded."submittedAt",
         "submittedBy" = excluded."submittedBy", "reviewNote" = '',
         history = d.history || private.history_entry('Diajukan', d.status, 'Rancangan Akhir perbaikan diverifikasi Bappeda dan diajukan kembali kepada Bupati')
   where d.status in ('Draf', 'Revisi')
  returning d.id, (d.xmax = 0) into doc_id, inserted;
  -- Pengajuan ulang sudah diberi tahu oleh notify_stage_document; dokumen baru diberi tahu di sini.
  if inserted then
    perform private.notify('DIAJUKAN', 'Penetapan Renja PD · ' || coalesce(unit, new."opdId") || ' TA ' || new.year
      || ' diajukan Bappeda dan menunggu penetapan Bupati.', '/alur-kerja?doc=' || doc_id, new."opdId");
  end if;
  return null;
end $$;

-- 3. Keputusan Bupati atas Penetapan Renja PD berlaku juga untuk Rancangan Akhir asalnya.
create function private.decide_rancangan_akhir() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new."stageId" <> 'renja-pd' or new."sourceId" is null or new.status = old.status
      or new.status not in ('Ditetapkan', 'Revisi') then
    return null;
  end if;
  update public.stage_documents d
     set status = new.status,
         "approvedAt" = case when new.status = 'Ditetapkan' then new."approvedAt" else d."approvedAt" end,
         "approvedBy" = case when new.status = 'Ditetapkan' then new."approvedBy" else d."approvedBy" end,
         "decreeNumber" = case when new.status = 'Ditetapkan' then new."decreeNumber" else d."decreeNumber" end,
         "reviewNote" = case when new.status = 'Revisi' then new."reviewNote" else d."reviewNote" end,
         history = d.history || private.history_entry(new.status, d.status, case
           when new.status = 'Ditetapkan' then 'Ditetapkan Bupati melalui Keputusan Bupati tentang Renja PD'
             || coalesce(' Nomor ' || nullif(new."decreeNumber", ''), '')
           else 'Dikembalikan Bupati: ' || new."reviewNote" end)
   where d.id = new."sourceId" and d.status = 'Diverifikasi';
  return null;
end $$;
revoke all on function private.decide_rancangan_akhir() from public, anon, authenticated;
create trigger decide_rancangan_akhir after update of status on public.stage_documents
  for each row execute function private.decide_rancangan_akhir();

-- 4. Hanya satu jalur: Rancangan Akhir yang sudah diverifikasi diputuskan Bupati melalui Penetapan
--    Renja PD, dan Penetapan Renja PD yang dikembalikan diajukan ulang lewat verifikasi Bappeda.
create function private.guard_renja_penetapan() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or new.status = old.status then return new; end if;
  if old."stageId" = 'rancangan-akhir-renja-pd' and old.status = 'Diverifikasi' then
    raise exception 'Rancangan Akhir yang sudah diverifikasi Bappeda ditetapkan atau dikembalikan Bupati melalui Penetapan Renja PD.' using errcode = '42501';
  end if;
  -- Rancangan Akhir yang ditetapkan Bappeda sebelum migrasi ini tidak dapat diperbaiki lagi, sehingga
  -- Penetapan Renja PD-nya tetap dapat diajukan ulang oleh Bappeda.
  if old."sourceId" is not null and new.status = 'Diajukan' and exists(
      select 1 from public.stage_documents d where d.id = old."sourceId" and d.status <> 'Ditetapkan') then
    raise exception 'Penetapan Renja PD diajukan kembali otomatis setelah Bappeda memverifikasi perbaikan Rancangan Akhir.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_renja_penetapan before update on public.stage_documents
  for each row execute function private.guard_renja_penetapan();
