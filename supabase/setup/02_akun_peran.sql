-- Menetapkan role akun Bupati, Sekretaris Daerah, Bappeda, dan BPKAD/TAPD.
-- Sebelum menjalankan:
--   1. Buat akunnya di Authentication → Users → Add user → Create new user (email terkonfirmasi).
--   2. Isi email di bawah. Biarkan '' untuk akun yang belum dibuat; baris itu dilewati.
-- Akun Bupati harus ber-role 'Pimpinan Daerah' (tampil sebagai "Bupati"): hanya role ini yang
-- menetapkan SE, Renja PD, Perbup, LKPD, dan Keputusan Bupati tentang penghargaan/sanksi.
-- Bila satu email tidak ditemukan, tidak ada akun yang diubah.

do $$
declare
  akun constant jsonb := jsonb_build_object(
    'Pimpinan Daerah', 'bupati@instansi.go.id',
    'Sekretaris Daerah', '',
    'Bappeda',         '',
    'BPKAD/TAPD',      ''
  );
  r record;
  n integer;
begin
  for r in select key as role, trim(value) as email from jsonb_each_text(akun) where trim(value) <> '' loop
    update public.profiles
       set role = r.role::public.kskk_role, "opdId" = null, active = true
     where id = (select id from auth.users where lower(email) = lower(r.email));
    get diagnostics n = row_count;
    if n = 0 then
      raise exception 'Akun % belum ada di Authentication → Users. Tidak ada akun yang diubah.', r.email;
    end if;
  end loop;
end $$;

-- Hasil: akun pimpinan dan perangkat daerah lintas OPD yang aktif.
select u.email, p.name, p.role, p.active
from public.profiles p
join auth.users u on u.id = p.id
where p.role in ('Pimpinan Daerah', 'Sekretaris Daerah', 'Bappeda', 'BPKAD/TAPD')
order by p.role, u.email;
