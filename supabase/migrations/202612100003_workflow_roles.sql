-- Peran fungsional dari PRD Workflow (Bab 3). Nilai enum baru harus di-commit
-- sebelum fungsi dan policy di migrasi berikutnya dapat merujuknya.
alter type public.kskk_role add value if not exists 'Bappeda';
alter type public.kskk_role add value if not exists 'BPKAD/TAPD';
