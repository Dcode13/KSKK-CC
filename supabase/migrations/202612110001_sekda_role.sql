-- Role Sekretaris Daerah. Nilai enum baru harus tersimpan sebelum dipakai migrasi berikutnya.
alter type public.kskk_role add value if not exists 'Sekretaris Daerah';
