-- Buat akun di Supabase Auth dahulu. Isi email Kepala PD dan Operator PD
-- pada kolom kedua dan ketiga. Kolom kosong dilewati. Daftar tanpa email
-- hanya menampilkan penugasan aktif. Tidak ada kata sandi dalam skrip ini.
do $$
declare
  r record;
  p public.profiles;
begin
  for r in
    select a.id, v.peran, lower(trim(v.email)) as email
    from (values
      ('setda',        '', ''),
      ('setwan',       '', ''),
      ('inspektorat',  '', ''),
      ('pendidikan',   '', ''),
      ('kesehatan',    '', ''),
      ('pupr',         '', ''),
      ('satpolpp',     '', ''),
      ('sosial',       '', ''),
      ('dukcapil',     '', ''),
      ('arsip',        '', ''),
      ('poraparekraf', '', ''),
      ('perhubungan',  '', ''),
      ('pertanian',    '', ''),
      ('transnaker',   '', ''),
      ('perindagkop',  '', ''),
      ('kominfo',      '', ''),
      ('dpmptsp',      '', ''),
      ('bappeda',      '', ''),
      ('bpkad',        '', ''),
      ('bkpsdm',       '', ''),
      ('kesbangpol',   '', ''),
      ('bpbd',         '', '')
    ) a(id, kepala, operator)
    cross join lateral (values ('Kepala OPD'::public.kskk_role, a.kepala),
                               ('Operator OPD'::public.kskk_role, a.operator)) v(peran, email)
    where trim(v.email) <> ''
  loop
    select * into p from public.profiles
    where id = (select id from auth.users where lower(email) = r.email) for update;
    if not found then
      raise exception 'Profil untuk % belum ada. Periksa akun di Supabase Auth.', r.email;
    end if;
    if p.active and (p.role, p."opdId") is distinct from (r.peran, r.id) then
      raise exception 'Akun % sudah aktif sebagai % di %. Penugasan dibatalkan.',
        r.email, p.role, coalesce(p."opdId", 'tingkat kabupaten');
    end if;
    update public.profiles set role = r.peran, "opdId" = r.id, active = true
    where id = p.id and not active;
  end loop;
end $$;

select o."sotkNo", o.name, o.type,
  count(*) filter (where p.role = 'Kepala OPD') as kepala,
  count(*) filter (where p.role = 'Operator OPD') as operator
from public.opd o left join public.profiles p on p."opdId" = o.id and p.active
group by o.id order by o."sotkNo";
