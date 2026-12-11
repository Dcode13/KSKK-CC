-- Pembaruan otomatis: perubahan pada tabel yang dibaca aplikasi dikirim lewat Supabase Realtime, sehingga
-- halaman yang sedang terbuka memuat data terbaru tanpa dimuat ulang pengguna.
-- Realtime menerapkan RLS pada INSERT dan UPDATE: setiap akun hanya menerima baris yang boleh dibacanya.
-- Pemberitahuan DELETE hanya memuat kunci baris yang dihapus. Aplikasi tidak memakai isi pesan; pesan
-- hanya menjadi pemicu untuk memuat ulang data melalui RLS biasa.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['activities', 'milestones', 'warnings', 'procurement', 'lhp', 'notifications',
      'notification_reads', 'settings', 'opd', 'section_rows', 'evidence', 'stages', 'stage_documents',
      'stage_unlocks', 'kskk_reports', 'kskk_decisions'] loop
    if not exists (select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
