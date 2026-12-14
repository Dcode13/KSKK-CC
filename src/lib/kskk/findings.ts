// Jenis temuan LHP dan tenggat tindak lanjutnya.
import { addToDate } from "./workflow";

/** Batas tindak lanjut pada halaman APIP: rencana aksi dihitung hari kerja, lainnya hari kalender. */
export const findingRules: Record<string, { days: number; unit: "hari kerja" | "hari kalender" }> = {
  Administratif: { days: 30, unit: "hari kalender" },
  TGR: { days: 60, unit: "hari kalender" },
  "Rencana Aksi": { days: 10, unit: "hari kerja" },
};
/** Hari kerja Senin–Jumat; hari libur nasional belum diketahui aplikasi sehingga tenggatnya tetap dapat diubah. */
export function findingDeadline(type: string, received: string) {
  const { days, unit } = findingRules[type];
  if (unit === "hari kalender") return addToDate(received, days, "hari");
  let day = received;
  for (let left = days; left > 0; ) {
    day = addToDate(day, 1, "hari");
    if (![0, 6].includes(new Date(day + "T00:00:00Z").getUTCDay())) left--;
  }
  return day;
}
