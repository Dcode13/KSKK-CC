import type { MonevGroup } from "./monev-catalog";

/** Kode dimensi juga menjadi kode pemeriksa pada master langkah. */
export const reviewers = [
  { code: "D01", role: "Pemeriksa D01", office: "Kepala Bapperida", title: "Perencanaan dan Data" },
  { code: "D02", role: "Pemeriksa D02", office: "Kepala Badan Keuangan", title: "Penganggaran" },
  { code: "D03", role: "Pemeriksa D03", office: "Kabag PBJ", title: "Pengadaan Barang dan Jasa" },
  { code: "D04", role: "Pemeriksa D04", office: "Asisten Pemerintahan dan Kesra", title: "Pelayanan Publik" },
  { code: "D05", role: "Pemeriksa D05", office: "Kepala BKPSDM", title: "Manajemen ASN" },
  { code: "D06", role: "Pemeriksa D06", office: "Kepala Badan Keuangan", title: "Pengelolaan Barang Milik Daerah" },
  { code: "D07", role: "Pemeriksa D07", office: "Asisten Administrasi dan Umum", title: "Optimalisasi Pendapatan Asli Daerah" },
  { code: "D08", role: "Pemeriksa D08", office: "Inspektur Daerah", title: "Optimalisasi APIP pada Pencegahan" },
  { code: "D09", role: "Pemeriksa D09", office: "Kepala Bapperida", title: "Pelaporan" },
] as const;

export type Reviewer = (typeof reviewers)[number];
export const reviewerFor = (role?: string) => reviewers.find((r) => r.role === role);

export function supportingStages(group: MonevGroup, reviewer?: Reviewer) {
  const ids = group.supporting ?? [];
  // Inventarisasi mendukung LKPD, tetapi private.reviews_stage membatasi lampirannya ke pemeriksa BMD.
  return reviewer && reviewer.code !== "D06" ? ids.filter((id) => id !== "inventarisasi-aset") : ids;
}
