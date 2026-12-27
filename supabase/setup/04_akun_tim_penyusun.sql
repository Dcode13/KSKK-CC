-- Menetapkan akun Tim Penyusun Renja untuk masing-masing perangkat daerah.
-- Jalankan setelah migrasi 202612110006 dan 202612110007.
-- Sebelum menjalankan:
--   1. Buat akunnya di Authentication → Users → Add user → Create new user (email terkonfirmasi).
--      Satu PD boleh memiliki lebih dari satu akun tim; akun per anggota membuat riwayat dokumen
--      mencatat siapa yang menyusun dan mengajukan.
--   2. Isi email pada daftar di bawah. PD yang daftarnya kosong dilewati.
-- Akun tim hanya dapat menyusun dan mengajukan Rancangan Awal Renja PD untuk PD-nya, setelah SK Tim
-- Penyusun ditetapkan Kepala PD; penetapannya tetap oleh Kepala PD. Data PD lain tidak terlihat.
-- Skrip menolak email yang belum terdaftar, PD yang tidak ada, dan akun yang sudah aktif dengan role
-- lain (mis. Kepala OPD), sehingga akun pejabat tidak tertimpa. Bila ada yang ditolak, tidak ada akun yang diubah.

do $$
declare
  akun constant jsonb := jsonb_build_object(
    'pupr',        jsonb_build_array(),   -- contoh: jsonb_build_array('renja.pupr@instansi.go.id')
    'pendidikan',  jsonb_build_array(),
    'kesehatan',   jsonb_build_array(),
    'perhubungan', jsonb_build_array(),
    'bappeda',     jsonb_build_array(),
    'bpkad',       jsonb_build_array(),
    'inspektorat', jsonb_build_array(),
    'kominfo',     jsonb_build_array(),
    'setda',         jsonb_build_array(),
    'setwan',        jsonb_build_array(),
    'satpolpp',      jsonb_build_array(),
    'sosial',        jsonb_build_array(),
    'dukcapil',      jsonb_build_array(),
    'arsip',         jsonb_build_array(),
    'poraparekraf',  jsonb_build_array(),
    'pertanian',     jsonb_build_array(),
    'transnaker',    jsonb_build_array(),
    'perindagkop',   jsonb_build_array(),
    'dpmptsp',       jsonb_build_array(),
    'bkpsdm',        jsonb_build_array(),
    'kesbangpol',    jsonb_build_array(),
    'bpbd',          jsonb_build_array()
  );
  r record;
  p public.profiles;
begin
  for r in
    select pd.key as opd, trim(e.value) as email
    from jsonb_each(akun) pd, jsonb_array_elements_text(pd.value) e
    where trim(e.value) <> ''
  loop
    if not exists (select 1 from public.opd where id = r.opd) then
      raise exception 'Perangkat daerah "%" tidak ada di tabel opd. Tidak ada akun yang diubah.', r.opd;
    end if;
    select * into p from public.profiles where id = (select id from auth.users where lower(email) = lower(r.email));
    if p.id is null then
      raise exception 'Akun % belum ada di Authentication → Users. Tidak ada akun yang diubah.', r.email;
    end if;
    if p.active and p.role <> 'Tim Penyusun Renja' then
      raise exception 'Akun % sudah aktif sebagai %. Gunakan akun lain untuk Tim Penyusun. Tidak ada akun yang diubah.', r.email, p.role;
    end if;
    update public.profiles
       set role = 'Tim Penyusun Renja', "opdId" = r.opd, active = true
     where id = p.id;
  end loop;
end $$;

-- Hasil: akun Tim Penyusun Renja per perangkat daerah.
select o.short as perangkat_daerah, u.email, p.name, p.active
from public.profiles p
join auth.users u on u.id = p.id
join public.opd o on o.id = p."opdId"
where p.role = 'Tim Penyusun Renja'
order by o.short, u.email;

-- Menonaktifkan akun anggota yang keluar dari tim (ganti emailnya):
-- update public.profiles set active = false
--  where id = (select id from auth.users where lower(email) = lower('renja.pupr@instansi.go.id'));
