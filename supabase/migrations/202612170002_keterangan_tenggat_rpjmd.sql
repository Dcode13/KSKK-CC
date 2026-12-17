-- Keterangan tenggat Penyempurnaan RPJMD masih menyebut Tim Pengendali, yang tidak dipakai lagi.
-- Tanggal tenggatnya kini diisi Administrator di Kalender KSKK (hak ubah pengaturan hanya milik Admin KSKK).
update public.stages
  set "dueNote" = replace("dueNote", 'Tim Pengendali mengisi tanggalnya', 'Administrator mengisi tanggalnya')
  where id = 'rpjmd-penyempurnaan' and "dueNote" like '%Tim Pengendali mengisi tanggalnya%';
