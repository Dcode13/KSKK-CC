-- Teks yang ditulis database (riwayat peringatan dan notifikasi mesin EWS) dalam bahasa Indonesia.
-- Kode status ('On Track', 'Warning', 'At Risk', 'Critical', 'Overdue') dan jenis peringatan
-- ('Deadline kritis', 'Evidence tidak lengkap') tidak berubah: keduanya dipakai constraint, pencarian
-- peringatan terbuka, dan aplikasi, yang menampilkan padanannya dalam bahasa Indonesia.
-- Riwayat dan notifikasi yang sudah tersimpan tidak diubah.

create or replace function private.ews_evaluate(p_activity text) returns integer language plpgsql security definer set search_path = '' as $$
declare
  a public.activities; cfg public.settings; w public.warnings; c record;
  today date := (now() at time zone 'Asia/Makassar')::date;
  levels text[] := array['On Track', 'Warning', 'At Risk', 'Critical', 'Overdue'];
  labels text[] := array['Sesuai Rencana', 'Peringatan', 'Berisiko', 'Kritis', 'Terlambat'];
  overall integer := 0; critical integer := 0; days integer; documented boolean;
begin
  select * into a from public.activities where id = p_activity;
  if not found then return 0; end if;
  select * into cfg from public.settings where id = 'global';
  days := a.deadline - today;
  documented := exists(select 1 from public.evidence where "activityId" = a.id);
  for c in select * from (values
    ('Deviasi fisik', private.ews_deviation_level(a.target - a.physical, cfg."ewsThresholds"), a.physical - a.target,
      format('Realisasi fisik %s%% terhadap target %s%%.', a.physical, a.target)),
    ('Deviasi keuangan', private.ews_deviation_level(a."financialTarget" - a.financial, cfg."ewsThresholds"), a.financial - a."financialTarget",
      format('Realisasi keuangan %s%% terhadap target %s%%.', a.financial, a."financialTarget")),
    ('Deadline kritis', case when a.physical >= 100 then 0 when days < 0 then 4 when days <= cfg."criticalDays" then 3 when days <= cfg."warningDays" then 1 else 0 end,
      0::numeric, case when days < 0 then format('Melewati tenggat %s hari, realisasi fisik %s%%.', -days, a.physical)
        else format('Sisa waktu %s hari, realisasi fisik %s%%.', days, a.physical) end),
    ('Evidence tidak lengkap', case when a.physical > 0 and not documented then 1 else 0 end, 0::numeric,
      'Progres telah diisi tanpa bukti dukung.')
  ) as t(type, level, deviation, cause) loop
    overall := greatest(overall, c.level);
    if c.level = 0 then continue; end if;
    select * into w from public.warnings where "activityId" = a.id and type = c.type and not resolved order by created_at desc, id desc limit 1;
    if not found then
      insert into public.warnings(id, "activityId", type, deviation, deadline, status, cause, pic, history)
      values ('EW-' || a.year || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), a.id, c.type, c.deviation, a.deadline,
        levels[c.level + 1], c.cause, a.pic,
        jsonb_build_array(jsonb_build_object('date', today, 'text', 'Dibuat oleh mesin EWS dengan status ' || labels[c.level + 1] || '.')));
      if c.level >= 3 then critical := critical + 1; end if;
    elsif coalesce(array_position(levels, w.status), 1) - 1 < c.level then
      update public.warnings set status = levels[c.level + 1], deviation = c.deviation, deadline = a.deadline, cause = c.cause,
        history = history || jsonb_build_array(jsonb_build_object('date', today, 'text',
          'Status naik dari ' || coalesce(labels[array_position(levels, w.status)], w.status) || ' ke ' || labels[c.level + 1] || '.'))
      where id = w.id;
      if c.level >= 3 then critical := critical + 1; end if;
    elsif w.deviation is distinct from c.deviation or w.deadline is distinct from a.deadline then
      update public.warnings set deviation = c.deviation, deadline = a.deadline where id = w.id;
    end if;
  end loop;
  if a.status is distinct from levels[overall + 1] then
    update public.activities set status = levels[overall + 1] where id = a.id;
  end if;
  return critical;
end $$;

create or replace function private.ews_activity_changed() returns trigger language plpgsql set search_path = '' as $$
declare unit text;
begin
  if current_user = 'authenticated' and private.ews_evaluate(new.id) > 0 then
    select short into unit from public.opd where id = new."opdId";
    perform private.notify('CRITICAL', 'Peringatan Kritis/Terlambat: ' || new.name || ' (' || coalesce(unit, new."opdId") || ').', '/early-warning', new."opdId");
  end if;
  return null;
end $$;

create or replace function private.kskk_ews_daily(force boolean default false) returns integer language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Makassar')::date; total integer := 0; critical integer; r record; activity_id text;
begin
  perform pg_advisory_xact_lock(7316001);
  if not force and exists(select 1 from public.ews_runs where run_date = today) then return 0; end if;
  for r in select a."opdId", o.short, array_agg(a.id order by a.id) as ids from public.activities a join public.opd o on o.id = a."opdId"
      where a.year = (select year from public.settings where id = 'global') group by a."opdId", o.short loop
    critical := 0;
    foreach activity_id in array r.ids loop critical := critical + private.ews_evaluate(activity_id); end loop;
    total := total + cardinality(r.ids);
    if critical > 0 then
      perform private.notify('CRITICAL', format('Evaluasi peringatan dini harian: %s peringatan Kritis/Terlambat baru atau naik tingkat di %s.', critical, r.short), '/early-warning', r."opdId");
    end if;
  end loop;
  insert into public.ews_runs(run_date, activities) values (today, total)
    on conflict (run_date) do update set ran_at = now(), activities = excluded.activities;
  return total;
end $$;

-- Nama dan keluaran tahapan yang masih memakai istilah bahasa Inggris.
update public.stages
   set name = 'ROK & Tonggak Capaian',
       output = 'Rencana Operasional Kegiatan dan tonggak capaian diturunkan dari Renja PD'
 where id = 'rok';

update public.stages
   set output = 'RKA PD hasil reviu Inspektorat dan pembahasan TAPD'
 where id = 'rka-pd';
