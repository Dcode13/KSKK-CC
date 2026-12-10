-- Tahun kerja: kalender KSKK menampilkan pekerjaan yang bertenggat pada tahun berjalan.
-- Pada tahun kerja pertama, tahapan pelaksanaan TA aktif (ROK, dokumen pemilihan) bergantung pada
-- dokumen yang seharusnya ditetapkan tahun sebelumnya (Renja PD, RUP). Dokumen itu sudah ditetapkan
-- di luar sistem, sehingga tahapan tersebut dibuka dengan alasan tercatat untuk seluruh OPD.
insert into public.stage_unlocks("stageId", year, reason, created_by)
select s.id, st.year,
  'Tahun kerja pertama SI-KSKK: prasyarat TA ' || st.year || ' (' ||
    (select string_agg(p.name, ', ' order by p.sort) from public.stages p
      where p.id = any(s.prerequisites) and p."yearOffset" < 0) ||
    ') ditetapkan di luar sistem.',
  null
from public.stages s
cross join public.settings st
where st.id = 'global'
  and s."yearOffset" = 0
  and exists (select 1 from public.stages p where p.id = any(s.prerequisites) and p."yearOffset" < 0)
  and not exists (
    select 1 from public.stage_unlocks u
    where u."stageId" = s.id and u.year = st.year and u."opdId" is null
  );
