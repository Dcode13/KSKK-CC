// Kerangka Instrumen Monev KSKK: 9 dimensi sebagai menu dan 36 kelompok sebagai submenu. Isi 173 langkahnya
// di monev-steps.json. Berkas ini tanpa impor aplikasi karena dipakai juga oleh halaman server.

export type MonevStep = {
  /** ID untuk relasi data. Nomor asli tidak unik: 19 ganda, satu nomor kosong, penomoran ulang di APIP. */
  id: string;
  /** Baris pada lembar Excel dimensinya. */
  row: number;
  no: string;
  name: string;
  variable: string;
  evidence: string;
  /** Kosong bila sel sumbernya kosong; ditampilkan sebagai "Perlu konfirmasi". */
  deadline: string;
  target: string;
};
export type MonevGroup = {
  id: string;
  slug: string;
  title: string;
  /** Halaman yang sudah ada dengan data terkait. */
  related: readonly string[];
  /** Bagian dalam satu kelompok, masing-masing dengan langkah pertamanya. */
  parts?: readonly { title: string; from: string }[];
  /** Tahapan pedoman di luar instrumen yang menunjang kelompok ini. */
  supporting?: readonly string[];
};
export type MonevDimension = {
  no: string;
  slug: string;
  title: string;
  groups: readonly MonevGroup[];
};

export const dimensions: readonly MonevDimension[] = [
  {
    no: "01",
    slug: "perencanaan-data",
    title: "Perencanaan dan Data",
    groups: [
      {
        id: "D01.01",
        slug: "rpjmd",
        title: "RPJMD",
        related: ["/perencanaan?section=rpjmd-renstra", "/perencanaan?section=rpjmd-rkpd"],
        supporting: ["rpjmd-rancangan-akhir"],
      },
      {
        id: "D01.02",
        slug: "renstra-pd",
        title: "Renstra PD",
        related: ["/perencanaan?section=rpjmd-renstra", "/perencanaan?section=renstra-renja"],
        supporting: ["renstra-se", "renstra-rancangan"],
      },
      {
        id: "D01.03",
        slug: "rkpd",
        title: "RKPD & RKPD Perubahan",
        related: ["/perencanaan?section=rpjmd-rkpd", "/kalender"],
        parts: [
          { title: "RKPD", from: "D01.03.01" },
          { title: "RKPD Perubahan", from: "D01.03.08" },
        ],
        supporting: ["sop-rkpd-renja", "rancangan-akhir-renja-pd"],
      },
      {
        id: "D01.04",
        slug: "renja-pd",
        title: "Renja PD & Perubahan",
        related: [
          "/perencanaan?section=dokumen-perencanaan",
          "/perencanaan?section=renstra-renja",
          "/alur-kerja",
        ],
        parts: [
          { title: "Renja PD", from: "D01.04.01" },
          { title: "Renja PD Perubahan", from: "D01.04.05" },
        ],
        supporting: ["sop-rkpd-renja", "rancangan-akhir-renja-pd"],
      },
      {
        id: "D01.05",
        slug: "pokir-dana-desa",
        title: "Pokir DPRD & Dana Desa",
        related: ["/perencanaan?section=desa", "/kalender"],
        parts: [
          { title: "Pokir DPRD", from: "D01.05.01" },
          { title: "Dana Desa", from: "D01.05.04" },
        ],
      },
      {
        id: "D01.06",
        slug: "data-sektoral",
        title: "Data Sektoral",
        related: ["/perencanaan?section=data-sektoral"],
        supporting: ["data-sektoral-koordinasi"],
      },
    ],
  },
  {
    no: "02",
    slug: "penganggaran",
    title: "Penganggaran",
    groups: [
      {
        id: "D02.01",
        slug: "ssh-reguler",
        title: "SSH Reguler",
        related: ["/perencanaan?section=ssh", "/alur-kerja?timeline=penganggaran"],
      },
      {
        id: "D02.02",
        slug: "ssh-perubahan",
        title: "SSH Perubahan",
        related: ["/perencanaan?section=apbd-perubahan", "/perencanaan?section=ssh", "/kalender"],
      },
      {
        id: "D02.03",
        slug: "kua-ppas-apbd",
        title: "KUA-PPAS & APBD",
        related: ["/perencanaan?section=kua-ppas", "/perencanaan?section=rka-dpa"],
        supporting: ["dpa-pd"],
      },
      {
        id: "D02.04",
        slug: "apbd-perubahan",
        title: "APBD Perubahan",
        related: ["/perencanaan?section=apbd-perubahan"],
        supporting: ["apbdp-kupa-ppas", "apbdp-perda"],
      },
      {
        id: "D02.05",
        slug: "apbdes",
        title: "APBDes",
        related: ["/perencanaan?section=desa"],
        supporting: ["apbdes-bpd"],
      },
    ],
  },
  {
    no: "03",
    slug: "pbj",
    title: "Pengadaan Barang dan Jasa",
    groups: [
      {
        id: "D03.01",
        slug: "administrasi",
        title: "Persiapan Administrasi Kegiatan",
        related: ["/pengadaan"],
      },
      {
        id: "D03.02",
        slug: "persiapan",
        title: "Persiapan Pengadaan",
        related: ["/pengadaan?section=kak-hps", "/pengadaan?section=rup"],
      },
      {
        id: "D03.03",
        slug: "pemilihan-penyedia",
        title: "Pemilihan Penyedia",
        related: ["/pengadaan?section=tender"],
      },
      {
        id: "D03.04",
        slug: "kontrak",
        title: "Penerbitan Kontrak & Pelaksanaan Pekerjaan",
        related: [
          "/pengadaan?section=kontrak",
          "/pengadaan?section=mobilisasi",
          "/pengadaan?section=monitoring-pbj",
        ],
      },
      {
        id: "D03.05",
        slug: "monitoring-serah-terima",
        title: "Monitoring, Evaluasi & Serah Terima",
        related: ["/pengadaan?section=monitoring-pbj", "/monitoring?section=tindakan-korektif"],
      },
      {
        id: "D03.06",
        slug: "bantuan-hibah",
        title: "Bantuan/Hibah",
        related: ["/pengadaan"],
      },
    ],
  },
  {
    no: "04",
    slug: "pelayanan-publik",
    title: "Pelayanan Publik",
    groups: [
      {
        id: "D04.01",
        slug: "transparansi",
        title: "Transparansi Pelayanan Publik",
        related: ["/monitoring?section=standar-pelayanan", "/monitoring?section=skm"],
      },
      {
        id: "D04.02",
        slug: "anti-pungli",
        title: "Penyederhanaan & Anti-Pungli",
        related: ["/monitoring?section=standar-pelayanan"],
      },
      {
        id: "D04.03",
        slug: "akuntabilitas",
        title: "Akuntabilitas Pelayanan",
        related: [
          "/monitoring?section=aduan",
          "/monitoring?section=sla",
          "/monitoring?section=skm",
        ],
      },
    ],
  },
  {
    no: "05",
    slug: "manajemen-asn",
    title: "Manajemen ASN",
    groups: [
      {
        id: "D05.01",
        slug: "analisis-jabatan",
        title: "Reformasi & Analisis Jabatan",
        related: ["/opd?section=skp", "/opd?section=iku-pegawai"],
      },
      {
        id: "D05.02",
        slug: "sistem-merit",
        title: "Implementasi Manajemen ASN Berbasis Merit",
        related: ["/opd?section=skp", "/opd?section=kompetensi", "/opd?section=talent-pool"],
      },
    ],
  },
  {
    no: "06",
    slug: "bmd",
    title: "Pengelolaan BMD",
    groups: [
      {
        id: "D06.01",
        slug: "siklus-aset",
        title: "Pengelolaan Barang Milik Daerah",
        related: [
          "/opd?section=inventaris-aset",
          "/opd?section=kondisi-aset",
          "/opd?section=pemanfaatan-aset",
        ],
        supporting: ["inventarisasi-aset"],
      },
    ],
  },
  {
    no: "07",
    slug: "pad",
    title: "Optimalisasi PAD",
    groups: [
      {
        id: "D07.01",
        slug: "target",
        title: "Identifikasi & Target PAD",
        related: ["/monitoring?section=target-pad"],
      },
      {
        id: "D07.02",
        slug: "intensifikasi",
        title: "Intensifikasi PAD",
        related: ["/monitoring?section=realisasi-pad", "/monitoring?section=monitoring-pad"],
      },
      {
        id: "D07.03",
        slug: "ekstensifikasi",
        title: "Ekstensifikasi PAD",
        related: ["/monitoring?section=monitoring-pad", "/opd?section=pemanfaatan-aset"],
      },
      {
        id: "D07.04",
        slug: "pengawasan",
        title: "Pengawasan PAD",
        related: ["/monitoring?section=monitoring-pad"],
      },
    ],
  },
  {
    no: "08",
    slug: "apip",
    title: "APIP & Pencegahan",
    groups: [
      {
        id: "D08.01",
        slug: "reviu-pbj",
        title: "Penguatan APIP dalam PBJ",
        related: ["/apip", "/pengadaan"],
      },
      {
        id: "D08.02",
        slug: "spip",
        title: "Ketaatan dalam Pelaksanaan SPIP",
        related: ["/apip?section=monitoring-spip"],
      },
      {
        id: "D08.03",
        slug: "tindak-lanjut-lhp",
        title: "Tindak Lanjut Temuan LHP BPK/APIP",
        related: [
          "/apip?section=temuan-lhp",
          "/apip?section=rencana-aksi",
          "/apip?section=tgr",
          "/apip?section=tindak-lanjut",
        ],
      },
    ],
  },
  {
    no: "09",
    slug: "pelaporan",
    title: "Pelaporan",
    groups: [
      {
        id: "D09.01",
        slug: "evaluasi-kskk",
        title: "Pelaporan & Evaluasi KSKK",
        related: ["/evaluasi", "/laporan?section=kinerja"],
      },
      {
        id: "D09.02",
        slug: "lkpj",
        title: "LKPJ",
        related: ["/kalender", "/laporan"],
      },
      {
        id: "D09.03",
        slug: "lkpd",
        title: "LKPD",
        related: ["/kalender", "/monitoring?section=realisasi-anggaran"],
        supporting: ["inventarisasi-aset"],
      },
      {
        id: "D09.04",
        slug: "lakip",
        title: "LAKIP",
        related: ["/kalender", "/laporan?section=kinerja"],
      },
      {
        id: "D09.05",
        slug: "lppd",
        title: "LPPD",
        related: ["/kalender", "/laporan?section=kinerja"],
      },
      {
        id: "D09.06",
        slug: "pertanggungjawaban-apbdes",
        title: "Pertanggungjawaban APBDes",
        related: ["/perencanaan?section=desa", "/laporan"],
      },
    ],
  },
];

export const monevHref = (dimension: MonevDimension, group: MonevGroup) =>
  `/monev/${dimension.slug}/${group.slug}`;
/** Dimensi dan kelompok dari ID kelompoknya (D01.01) atau dari bagian alamatnya. */
export function findGroup(match: string | { dimensi: string; kelompok: string }) {
  for (const dimension of dimensions)
    for (const group of dimension.groups)
      if (
        typeof match === "string"
          ? group.id === match
          : dimension.slug === match.dimensi && group.slug === match.kelompok
      )
        return { dimension, group };
  return null;
}

/**
 * Langkah yang dokumennya sudah dicatat pada tahapan pedoman (tabel `stages`). Submenu instrumen, kalender,
 * dan halaman lamanya membuka dokumen yang sama.
 */
export const recordedIn: Readonly<Record<string, readonly string[]>> = {
  "D01.01.01": ["rpjmd-tim"],
  "D01.01.02": ["rpjmd-rancangan-awal"],
  "D01.01.03": ["rpjmd-penyempurnaan"],
  "D01.01.04": ["rpjmd-musrenbang"],
  "D01.01.05": ["rpjmd-reviu"],
  "D01.01.06": ["rpjmd-perda"],
  "D01.02.01": ["renstra-tim"],
  "D01.02.02": ["renstra-rancangan-awal"],
  "D01.02.03": ["renstra-forum"],
  "D01.02.04": ["renstra-rancangan-akhir"],
  "D01.02.05": ["renstra-verifikasi"],
  "D01.02.06": ["renstra-reviu"],
  "D01.02.07": ["renstra-perbup"],
  "D01.03.01": ["sk-tim-rkpd"],
  "D01.03.03": ["rancangan-rkpd"],
  "D01.03.05": ["musrenbang-rkpd"],
  "D01.03.06": ["perbup-rkpd"],
  "D01.04.01": ["se-renja"],
  "D01.04.02": ["sk-tim-renja-pd"],
  "D01.04.03": ["rancangan-renja-pd"],
  "D01.04.04": ["renja-pd"],
  "D01.05.03": ["pokir-dprd"],
  "D01.05.04": ["musdes"],
  "D01.05.05": ["rkpdes"],
  "D01.06.01": ["data-sektoral-rencana"],
  "D01.06.02": ["data-sektoral-pengumpulan"],
  "D01.06.03": ["data-sektoral-verifikasi", "data-sektoral-rekonsiliasi"],
  "D01.06.04": ["data-sektoral-finalisasi", "data-sektoral-pelaporan"],
  "D02.01.01": ["sk-tim-ssh"],
  "D02.01.02": ["usulan-ssh"],
  "D02.01.03": ["survei-ssh"],
  "D02.01.05": ["perbup-ssh"],
  "D02.02.01": ["usulan-ssh-perubahan"],
  "D02.02.02": ["survei-ssh-perubahan"],
  "D02.02.03": ["perbup-ssh-perubahan"],
  "D02.03.02": ["kua-ppas"],
  "D02.03.03": ["rka-pd"],
  "D02.03.04": ["perda-apbd"],
  "D02.04.01": ["apbdp-evaluasi"],
  "D02.04.02": ["apbdp-usulan-dpa"],
  "D02.04.03": ["apbdp-kesepakatan"],
  "D02.04.04": ["apbdp-rka"],
  "D02.05.01": ["apbdes-rancangan"],
  "D02.05.02": ["apbdes-evaluasi"],
  "D02.05.03": ["apbdes-perdes", "apbdes-perkades"],
  "D03.01.01": ["sk-pengelola"],
  "D03.02.02": ["rup"],
  "D03.02.03": ["dokumen-pemilihan"],
  "D09.02.03": ["lkpj"],
  "D09.03.01": ["tutup-buku"],
  "D09.03.02": ["rekonsiliasi"],
  "D09.03.03": ["lk-opd"],
  "D09.03.04": ["lkpd"],
  "D09.03.06": ["perda-pertanggungjawaban"],
  "D09.04.01": ["data-kinerja-pd"],
  "D09.04.04": ["lakip"],
  "D09.05.01": ["data-kinerja-pd", "lppd-pd"],
  "D09.05.03": ["lppd"],
};

/** Langkah yang baru tercatat sebagai bagian dari tahapan lain, belum dengan bukti dan tanggal sendiri. */
export const partOfStage: Readonly<Record<string, string>> = {
  "D01.03.07": "perbup-rkpd",
  "D01.05.01": "pokir-dprd",
  "D01.05.02": "pokir-dprd",
  "D02.01.04": "perbup-ssh",
  "D02.01.06": "perbup-ssh",
  "D02.02.04": "perbup-ssh-perubahan",
  "D02.03.01": "kua-ppas",
  "D02.04.05": "apbdp-rka",
  "D03.01.02": "sk-pengelola",
  "D03.02.01": "dokumen-pemilihan",
  "D08.01.01": "rup",
  "D08.01.03": "dokumen-pemilihan",
  "D09.02.01": "lkpj",
  "D09.02.02": "lkpj",
  "D09.03.05": "perda-pertanggungjawaban",
  "D09.04.02": "lakip",
  "D09.04.03": "lakip",
  "D09.05.02": "lppd",
};

/** Langkah yang dikerjakan di halaman modulnya sendiri. */
export const handledAt: Readonly<Record<string, string>> = {
  "D08.03.01": "/apip",
  "D08.03.02": "/apip",
  "D08.03.03": "/apip",
  "D08.03.04": "/apip",
  "D09.01.01": "/evaluasi?tab=laporan",
  "D09.01.02": "/evaluasi?tab=peringkat",
  "D09.01.03": "/evaluasi?tab=keputusan",
};

/**
 * Penanggung jawab langkah modul untuk isian tahapan (cermin private.instrument_links.author). Rencana aksi LHP dan
 * Laporan KSKK PD dikerjakan PD; evaluasi periodik dan usulan penghargaan serta sanksi dikerjakan Administrator,
 * pengganti Tim Pengendali KSKK.
 */
export const handledBy: Readonly<Record<string, "OPD" | "TIM">> = {
  "D08.03.01": "OPD",
  "D08.03.02": "OPD",
  "D08.03.03": "OPD",
  "D08.03.04": "OPD",
  "D09.01.01": "OPD",
  "D09.01.02": "TIM",
  "D09.01.03": "TIM",
};
