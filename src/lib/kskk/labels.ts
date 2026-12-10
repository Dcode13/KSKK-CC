// Label tampilan untuk kode yang disimpan di database. Kode (mis. "On Track", "Critical",
// "Evidence tidak lengkap") tetap dipakai mesin EWS, constraint, dan kelas CSS; pengguna
// melihat padanannya dalam bahasa Indonesia.

const statusLabels: Record<string, string> = {
  "On Track": "Sesuai Rencana",
  Warning: "Peringatan",
  "At Risk": "Berisiko",
  Critical: "Kritis",
  Overdue: "Terlambat",
  Open: "Terbuka",
};
/** Status kegiatan, peringatan, temuan LHP, dan data submenu. Nilai lain ditampilkan apa adanya. */
export const statusLabel = (status: string) => statusLabels[status] ?? status;

const warningTypeLabels: Record<string, string> = {
  "Deadline kritis": "Tenggat kritis",
  "Deadline milestone": "Tenggat tonggak capaian",
  "Evidence tidak lengkap": "Bukti dukung tidak lengkap",
};
/** Jenis peringatan dini; jenis bawaan mesin EWS menjadi kunci pencarian sehingga tidak diubah di database. */
export const warningTypeLabel = (type: string) => warningTypeLabels[type] ?? type;

const noticeLabels: Record<string, string> = {
  CRITICAL: "KRITIS",
  WARNING: "PERINGATAN",
};
/** Judul notifikasi; judul juga menjadi kelas CSS sehingga kodenya tidak diubah. */
export const noticeLabel = (title: string) => noticeLabels[title] ?? title;
