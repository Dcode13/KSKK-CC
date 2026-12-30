-- Menggabungkan akun pemeriksa yang dobel ke akun Kepala PD pejabat yang sama.
-- Jalankan SETELAH migrasi 202612300002. Skrip ini MENGHAPUS akun di kolom `lama`.
-- Verifikasi, evaluasi, dan jejak audit akun lama dipindahkan ke akun Kepala PD lebih dulu.
-- Bila satu saja akun tidak ditemukan atau masih punya rujukan, seluruh perubahan dibatalkan.
begin;
create temp table gabung on commit drop as
select v.dimensi, l.id as lama, k.id as kepala, v.lama as email_lama, v.kepala as email_kepala
from (values
  ('D01', 'bappedaperencanaan@gmail.com', 'kepala.bappeda@gmail.com'),
  ('D02', 'keuangananggaran@gmail.com',   'kepala.bpkad@gmail.com'),
  ('D05', 'kepalabkpp@gmail.com',         'kepala.bkpsdm@gmail.com'),
  ('D06', 'keuanganbmd@gmail.com',        'kepala.bpkad@gmail.com'),
  ('D08', 'inspekturdaerah@gmail.com',    'kepala.inspektorat@gmail.com'),
  ('D09', 'bappedapelaporan@gmail.com',   'kepala.bappeda@gmail.com')
) as v(dimensi, lama, kepala)
left join auth.users l on lower(l.email) = v.lama
left join auth.users k on lower(k.email) = v.kepala;

do $$
declare c record; n bigint;
begin
  if exists(select from gabung g
    left join public.profiles l on l.id = g.lama and l.role::text = 'Pemeriksa ' || g.dimensi
    left join public.profiles k on k.id = g.kepala and k.role = 'Kepala OPD' and k.active
    where l.id is null or k.id is null) then
    raise exception 'Ada akun yang tidak ditemukan atau rolenya berbeda. Tidak ada yang diubah.';
  end if;

  update public.profiles p set "reviewDimensions" = g.dimensi
  from (select kepala, array_agg(dimensi order by dimensi) as dimensi from gabung group by kepala) g
  where p.id = g.kepala;

  -- Semua kolom yang merujuk auth.users, kecuali profil dan tanda baca notifikasi milik akun lama.
  for c in
    select k.conrelid::regclass as tabel, a.attname as kolom
    from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    where k.contype = 'f' and k.confrelid = 'auth.users'::regclass and k.connamespace = 'public'::regnamespace
      and k.conrelid not in ('public.profiles'::regclass, 'public.notification_reads'::regclass)
  loop
    execute format('update %s t set %I = g.kepala from gabung g where t.%I = g.lama', c.tabel, c.kolom, c.kolom);
    get diagnostics n = row_count;
    if n > 0 then raise notice '%.%: % baris dipindahkan', c.tabel, c.kolom, n; end if;
  end loop;

  delete from auth.users u using gabung g where u.id = g.lama;
  get diagnostics n = row_count;
  if n <> 6 then raise exception 'Akun terhapus % dari 6. Semua dibatalkan.', n; end if;
end $$;

-- Hasil: satu baris per pemeriksa.
select u.email, p.name, p.role, p."reviewDimensions"
from public.profiles p join auth.users u on u.id = p.id
where p.role::text like 'Pemeriksa D0%' or p."reviewDimensions" <> '{}'
order by p.name;
commit;
