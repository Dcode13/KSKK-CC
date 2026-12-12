-- Tahapan RPJMD (2.1), Renstra PD (2.2), Data Sektoral (2.9), SSH Perubahan (3.2), dan APBD Perubahan (3.4)
-- sesuai tabel Pedoman Teknis KSKK. Seluruhnya memakai alur dokumen yang sudah ada
-- (Draf → Diajukan → Diverifikasi → Ditetapkan, gerbang prasyarat, riwayat, dan bukti).
--
-- Yang baru pada mesin tahapan:
--   1. Siklus periode: RPJMD dan Renstra disusun sekali per masa jabatan KDH. Kolom year dokumennya
--      berisi tahun pelantikan KDH (settings."inaugurationDate"), bukan tahun anggaran.
--   2. Tenggat relatif: "45 hari setelah KDH dilantik" atau "30 hari setelah Musrenbang RPJMD ditetapkan".
-- Tahapan ini tidak menjadi prasyarat tahapan yang sudah berjalan (RKPD, Renja PD, APBD), sehingga
-- dokumen tahun berjalan tidak ikut terkunci.

-- 1. Tanggal acuan pelantikan KDH; diisi Tim Pengendali di Pengaturan.
alter table public.settings add column "inaugurationDate" date;
comment on column public.settings."inaugurationDate" is
  'Tanggal pelantikan KDH: acuan tenggat RPJMD dan Renstra PD, dan tahun siklusnya.';

-- 2. Siklus dan tenggat relatif tahapan.
alter table public.stages
  add column cycle text not null default 'tahunan' check (cycle in ('tahunan', 'periode')),
  add column "dueAnchor" text,
  add column "dueOffset" integer check ("dueOffset" between 0 and 400),
  add column "dueUnit" text check ("dueUnit" in ('hari', 'bulan')),
  add constraint stages_due_relative check (
    num_nonnulls("dueAnchor", "dueOffset", "dueUnit") in (0, 3) and ("dueAnchor" is null or "dueMonth" is null));
comment on column public.stages."dueAnchor" is
  'Acuan tenggat relatif: ''pelantikan'' (tanggal pelantikan KDH) atau id tahapan (tanggal penetapan dokumennya).';

-- Tim Pengendali dapat mengatur lama tenggat relatif, tetapi tidak acuannya.
create or replace function private.guard_stage() returns trigger language plpgsql set search_path = '' as $$
declare due text[] := array['yearOffset','dueMonth','dueDay','dueOffset','dueUnit','dueNote','version','updated_at'];
begin
  if current_user <> 'authenticated' then return new; end if;
  if (to_jsonb(new) - due) is distinct from (to_jsonb(old) - due) then
    raise exception 'Hanya tenggat tahapan yang dapat diubah.' using errcode = '42501';
  end if;
  return new;
end $$;

-- 3. Dokumen tahapan periode hanya untuk masa jabatan KDH yang tercatat.
create function private.guard_stage_cycle() returns trigger language plpgsql set search_path = '' as $$
declare inaugurated date;
begin
  if current_user <> 'authenticated' then return new; end if;
  if not exists(select 1 from public.stages where id = new."stageId" and cycle = 'periode') then return new; end if;
  select "inaugurationDate" into inaugurated from public.settings where id = 'global';
  if inaugurated is null then
    raise exception 'Tanggal pelantikan KDH belum diisi. Tim Pengendali mengisinya di Pengaturan.' using errcode = '23514';
  end if;
  if new.year <> extract(year from inaugurated)::integer::text then
    raise exception 'Dokumen RPJMD dan Renstra PD mengikuti masa jabatan KDH yang dilantik tahun %.', extract(year from inaugurated)::integer
      using errcode = '23514';
  end if;
  return new;
end $$;
create trigger guard_stage_cycle before insert on public.stage_documents
  for each row execute function private.guard_stage_cycle();

-- 4. Notifikasi dokumen periode menyebut masa jabatan KDH, bukan TA.
create or replace function private.notify_stage_document() returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.stages; unit text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select * into s from public.stages where id = new."stageId";
  select short into unit from public.opd where id = new."opdId";
  perform private.notify(upper(new.status), s.name || coalesce(' · ' || unit, '')
      || case when s.cycle = 'periode' then ' Periode KDH ' else ' TA ' end || new.year || case new.status
      when 'Diajukan' then ' diajukan dan menunggu ' || case when s.verifier is null then 'penetapan.' else 'verifikasi.' end
      when 'Revisi' then ' dikembalikan untuk revisi.'
      when 'Diverifikasi' then ' telah diverifikasi dan menunggu penetapan.'
      else ' telah ditetapkan.' end,
    '/alur-kerja?doc=' || new.id, new."opdId");
  return null;
end $$;

-- 5. RPJMD (Pedoman 2.1) dan Renstra PD (2.2).
--    Verifikasi dan reviu: penyusun mengajukan dokumen, lalu Bappeda/Inspektorat menyatakan selesai atau
--    mengembalikannya dengan rekomendasi. Hasil verifikasi/reviu dapat dilampirkan pemeriksanya.
insert into public.stages (id, phase, dimension, reference, sort, name, output, scope, author, verifier, approver,
  "yearOffset", cycle, "dueAnchor", "dueOffset", "dueUnit", "dueNote", prerequisites) values
  ('rpjmd-tim','perencanaan','II','2.1',500,'Pembentukan Tim Penyusun RPJMD','SK Tim Penyusun RPJMD','daerah','BAPPEDA',null,'BUPATI',
    0,'periode','pelantikan',7,'hari','Disahkan berdasarkan Keputusan Bupati','{}'),
  ('rpjmd-rancangan-awal','perencanaan','II','2.1',501,'Penyusunan Rancangan Awal RPJMD','Dokumen Rancangan Awal RPJMD','daerah','BAPPEDA',null,'BAPPEDA',
    0,'periode','pelantikan',45,'hari','Disampaikan ke Gubernur untuk evaluasi','{rpjmd-tim}'),
  ('rpjmd-penyempurnaan','perencanaan','II','2.1',502,'Penyempurnaan Rancangan RPJMD','Rancangan RPJMD yang telah disempurnakan','daerah','BAPPEDA',null,'BAPPEDA',
    0,'periode',null,null,null,'Paling lambat 2 minggu setelah hasil konsultasi Gubernur diterima. Tim Pengendali mengisi tanggalnya setelah hasil diterima','{rpjmd-rancangan-awal}'),
  ('rpjmd-musrenbang','perencanaan','II','2.1',503,'Musrenbang RPJMD','Berita Acara Musrenbang dan Rancangan Akhir RPJMD','daerah','BAPPEDA',null,'BAPPEDA',
    0,'periode','pelantikan',80,'hari','','{rpjmd-penyempurnaan}'),
  ('rpjmd-rancangan-akhir','perencanaan','II','2.1',504,'Penyempurnaan Rancangan Akhir RPJMD','Rancangan Akhir RPJMD final','daerah','BAPPEDA',null,'BAPPEDA',
    0,'periode',null,null,null,'Setelah Musrenbang RPJMD selesai','{rpjmd-musrenbang}'),
  ('rpjmd-reviu','perencanaan','II','2.1',505,'Reviu RPJMD oleh APIP','Hasil Reviu APIP; Rancangan RPJMD siap ke DPRD','daerah','BAPPEDA',null,'APIP',
    0,'periode','rpjmd-musrenbang',30,'hari','Bappeda mengajukan Rancangan Akhir; Inspektorat mereviu, lalu rancangan diajukan ke DPRD','{rpjmd-rancangan-akhir}'),
  ('rpjmd-perda','perencanaan','II','2.1',506,'Penetapan RPJMD sebagai Perda','Perda RPJMD','daerah','BAPPEDA',null,'BUPATI',
    0,'periode','pelantikan',6,'bulan','Setelah persetujuan DPRD dan evaluasi Gubernur. Menjadi acuan Renstra PD, RKPD, dan Renja PD','{rpjmd-reviu}'),
  ('renstra-tim','perencanaan','II','2.2',510,'Persiapan Penyusunan Renstra PD','SK Tim Penyusun Renstra PD dan Agenda Kerja','opd','KEPALA_OPD',null,'KEPALA_OPD',
    0,'periode','pelantikan',15,'hari','Pembentukan tim, orientasi, agenda kerja, dan penyiapan data','{}'),
  ('renstra-rancangan-awal','perencanaan','II','2.2',511,'Penyusunan Rancangan Awal Renstra PD','Dokumen Rancangan Awal Renstra PD','opd','OPD',null,'KEPALA_OPD',
    0,'periode','pelantikan',35,'hari','Disusun bersamaan dengan Rancangan Awal RPJMD','{renstra-tim}'),
  ('renstra-se','perencanaan','II','2.2',512,'SE Bupati Penyusunan Rancangan Renstra PD','SE Bupati tentang penyusunan Rancangan Renstra PD','daerah','BUPATI',null,'BUPATI',
    0,'periode',null,null,null,'Acuan langkah berikutnya: Rancangan Renstra PD paling lambat 30 hari setelah SE diterbitkan','{}'),
  ('renstra-rancangan','perencanaan','II','2.2',513,'Penyusunan Rancangan Renstra PD','Rancangan Renstra PD','opd','OPD',null,'KEPALA_OPD',
    0,'periode','renstra-se',30,'hari','','{renstra-rancangan-awal,renstra-se}'),
  ('renstra-forum','perencanaan','II','2.2',514,'Forum PD / Forum Lintas PD','Hasil kesepakatan Forum PD','opd','KEPALA_OPD',null,'BAPPEDA',
    0,'periode','pelantikan',80,'hari','','{renstra-rancangan}'),
  ('renstra-rancangan-akhir','perencanaan','II','2.2',515,'Penyusunan Rancangan Akhir Renstra PD','Rancangan Akhir Renstra PD','opd','OPD',null,'KEPALA_OPD',
    0,'periode','pelantikan',120,'hari','Sinkronisasi akhir dengan RPJMD','{renstra-forum}'),
  ('renstra-verifikasi','perencanaan','II','2.2',516,'Verifikasi Renstra PD oleh Bappeda','Hasil Verifikasi / Rekomendasi Bappeda','opd','KEPALA_OPD',null,'BAPPEDA',
    0,'periode','pelantikan',150,'hari','Kepala PD mengajukan Rancangan Akhir; Bappeda memverifikasi keselarasan dengan RPJMD atau mengembalikannya dengan rekomendasi perbaikan','{renstra-rancangan-akhir}'),
  ('renstra-reviu','perencanaan','II','2.2',517,'Reviu Renstra PD oleh Inspektorat','Hasil Reviu Renstra PD','opd','KEPALA_OPD',null,'APIP',
    0,'periode','pelantikan',170,'hari','Kepala PD mengajukan Renstra yang telah diverifikasi; Inspektorat mereviu atau mengembalikannya dengan catatan','{renstra-verifikasi}'),
  ('renstra-perbup','perencanaan','II','2.2',518,'Penetapan Renstra PD melalui Perbup','Peraturan Bupati tentang Renstra PD','opd','BAPPEDA',null,'BUPATI',
    0,'periode','rpjmd-perda',1,'bulan','Setelah verifikasi dan reviu selesai','{renstra-reviu,rpjmd-perda}');

-- 6. Data Sektoral (Pedoman 2.9), tahun berjalan. Hanya langkah pertama yang bertanggal.
insert into public.stages (id, phase, dimension, reference, sort, name, output, scope, author, verifier, approver,
  "yearOffset", "dueMonth", "dueDay", "dueNote", prerequisites) values
  ('data-sektoral-rencana','perencanaan','II','2.9',520,'Perencanaan Pengumpulan Data Sektoral','Rencana Pengumpulan Data Sektoral','opd','OPD',null,'KEPALA_OPD',
    0,1,31,'Memuat indikator, variabel, metadata, format, jadwal, dan penanggung jawab','{}'),
  ('data-sektoral-koordinasi','perencanaan','II','2.9',521,'Koordinasi Internal Data Sektoral','Hasil sosialisasi dan instrumen pengumpulan data','opd','OPD',null,'KEPALA_OPD',
    0,null,null,'Setelah perencanaan selesai','{data-sektoral-rencana}'),
  ('data-sektoral-pengumpulan','perencanaan','II','2.9',522,'Pengumpulan Data Sektoral','Data sektoral terkumpul per unit','opd','OPD',null,'KEPALA_OPD',
    0,null,null,'Sesuai jadwal yang ditetapkan dalam rencana pengumpulan','{data-sektoral-koordinasi}'),
  ('data-sektoral-verifikasi','perencanaan','II','2.9',523,'Verifikasi & Validasi Data Sektoral','Laporan Verifikasi Data','opd','OPD',null,'KEPALA_OPD',
    0,null,null,'Setelah pengumpulan data','{data-sektoral-pengumpulan}'),
  ('data-sektoral-rekonsiliasi','perencanaan','II','2.9',524,'Rekonsiliasi Data Sektoral','Data sektoral yang konsisten antar bidang','opd','OPD',null,'KEPALA_OPD',
    0,null,null,'Setelah verifikasi selesai','{data-sektoral-verifikasi}'),
  ('data-sektoral-finalisasi','perencanaan','II','2.9',525,'Finalisasi & Penetapan Data Sektoral','Dataset Sektoral Final Resmi','opd','OPD',null,'KEPALA_OPD',
    0,null,null,'Setelah rekonsiliasi selesai; ditetapkan pimpinan PD','{data-sektoral-rekonsiliasi}'),
  ('data-sektoral-pelaporan','perencanaan','II','2.9',526,'Pelaporan Data ke Bappeda & Kominfo','Data sektoral dipublikasikan pada portal daerah','opd','OPD',null,'BAPPEDA',
    0,null,null,'Setelah penetapan data; Bappeda menerima data untuk dipublikasikan bersama Dinas Kominfo','{data-sektoral-finalisasi}');

-- 7. SSH Perubahan (3.2) dan APBD Perubahan (3.4), tahun berjalan. Seperti SSH dan RKA reguler, evaluasi
--    usulan SSH menyatu dengan survei, dan reviu Inspektorat menjadi verifikasi RKA Perubahan.
--    Dua tanggal pedoman saling bertentangan; yang dipakai adalah yang menjaga urutan langkah, dan
--    keduanya dicantumkan pada keterangan. Tim Pengendali dapat mengubahnya di Kalender KSKK.
insert into public.stages (id, phase, dimension, reference, sort, name, output, scope, author, verifier, approver,
  "yearOffset", "dueMonth", "dueDay", "dueNote", prerequisites) values
  ('usulan-ssh-perubahan','penganggaran','III','3.2',540,'Usulan SSH Perubahan','Daftar Usulan SSH Perubahan dari PD','opd','OPD',null,'KEPALA_OPD',
    0,6,1,'Barang/jasa yang harganya berubah atau belum ada pada SSH sebelumnya','{}'),
  ('survei-ssh-perubahan','penganggaran','III','3.2',541,'Verifikasi Usulan & Survei SSH Perubahan','Laporan Survei Harga Pasar SSH Perubahan','daerah','BPKAD',null,'BPKAD',
    0,7,30,'Usulan diverifikasi setelah diterima; survei lapangan untuk item yang tidak ada di e-katalog','{}'),
  ('perbup-ssh-perubahan','penganggaran','III','3.2',542,'Penetapan Perbup SSH Perubahan','Perbup SSH Perubahan','daerah','BPKAD',null,'BUPATI',
    0,9,1,'Draf Perbup ≤ 10 Agu · input ke SIPD ≤ 15 Sep','{survei-ssh-perubahan}'),
  ('apbdp-evaluasi','penganggaran','III','3.4',550,'Evaluasi Realisasi APBD & Identifikasi Perubahan','Laporan Evaluasi Realisasi APBD PD','opd','OPD',null,'KEPALA_OPD',
    0,6,30,'Akhir Triwulan II','{}'),
  ('apbdp-usulan-dpa','penganggaran','III','3.4',551,'Usulan DPA Perubahan ke TAPD','Dokumen Usulan DPA Perubahan PD','opd','OPD',null,'KEPALA_OPD',
    0,7,1,'Dilengkapi program/kegiatan beserta urgensinya','{apbdp-evaluasi}'),
  ('apbdp-kupa-ppas','penganggaran','III','3.4',552,'Penyusunan KUPA & PPAS Perubahan','KUPA dan PPAS Perubahan','daerah','BPKAD',null,'BPKAD',
    0,7,20,'TAPD mengevaluasi dan mengonsolidasikan usulan seluruh PD','{apbdp-usulan-dpa}'),
  ('apbdp-kesepakatan','penganggaran','III','3.4',553,'Kesepakatan KUPA-PPAS Perubahan dengan DPRD','Kesepakatan KUPA-PPAS Perubahan','daerah','BPKAD',null,'BUPATI',
    0,7,25,'Narasi pedoman: 25 Juli; tabel pedoman: 1 Juli, lebih awal dari penyusunannya (20 Juli)','{apbdp-kupa-ppas}'),
  ('apbdp-rka','penganggaran','III','3.4',554,'RKA Perubahan Perangkat Daerah','RKA Perubahan PD hasil reviu Inspektorat','opd','OPD','APIP','BPKAD',
    0,9,1,'Disusun PD ≤ 15 Agu · divalidasi TAPD ≤ 1 Sep. Pedoman mencantumkan reviu Inspektorat ≤ 1 Agu, lebih awal dari batas penyusunannya','{apbdp-kesepakatan}'),
  ('apbdp-perda','penganggaran','III','3.4',555,'Penetapan Perda Perubahan APBD','Perda Perubahan APBD','daerah','BPKAD',null,'BUPATI',
    0,9,20,'Ranperda ≤ 5 Sep · pembahasan DPRD ≤ 10 Sep · kesepakatan bersama ≤ 20 Sep','{apbdp-rka}');

revoke all on function private.guard_stage_cycle() from public, anon;
