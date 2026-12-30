-- Memisahkan tugas memeriksa dari akun Kepala PD.
-- Jalankan setelah akun pemeriksa dimensinya aktif dan versi aplikasi ini terpasang.
-- Dimensi yang belum memiliki akun pemeriksa sendiri tetap pada akun Kepala PD. Tidak ada akun yang dihapus.
begin;
update public.profiles p
set "reviewDimensions" = array(
  select d from unnest(p."reviewDimensions") d
  where not exists(select from public.profiles r where r.active and r.role::text = 'Pemeriksa ' || d)
  order by d)
where p."reviewDimensions" <> '{}';

-- Hasil: satu akun per dimensi, dan tidak ada baris Kepala OPD bila semuanya sudah terpisah.
select u.email, p.name, p.role, p."reviewDimensions"
from public.profiles p join auth.users u on u.id = p.id
where p.role::text like 'Pemeriksa D0%' or p."reviewDimensions" <> '{}'
order by p.role::text, p.name;
commit;
