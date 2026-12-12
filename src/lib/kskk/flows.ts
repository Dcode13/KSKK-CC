// Alur pedoman di luar Renja PD yang memiliki halaman kerja sendiri pada menu Perencanaan & Penganggaran.
// Nama, output, tenggat, dan peran tahapan berasal dari tabel `stages`; di sini hanya kolom tabel pedoman
// yang tidak disimpan di database (Uraian Kegiatan dan Penanggung Jawab) serta nama dokumen yang diunggah.

export type FlowStep = {
  id: string;
  activity: string;
  pic: string;
  /** Nama dokumen yang diunggah, untuk judul bawaan dan kotak unggah. */
  document: string;
};
export type Flow = {
  title: string;
  short: string;
  reference: string;
  steps: readonly FlowStep[];
};
export type FlowPage = {
  /** Nilai ?section= pada /perencanaan. */
  id: string;
  label: string;
  title: string;
  description: string;
  flows: readonly Flow[];
  helper: string;
};

export const flowPages: readonly FlowPage[] = [
  {
    id: "rpjmd-renstra",
    label: "Dokumen RPJMD & Renstra",
    title: "RPJMD & Renstra PD",
    description:
      "Dokumen lima tahunan yang disusun sekali per masa jabatan kepala daerah. Tenggatnya dihitung dari tanggal pelantikan KDH.",
    flows: [
      {
        title: "Rencana Pembangunan Jangka Menengah Daerah (RPJMD)",
        short: "RPJMD",
        reference: "2.1",
        steps: [
          {
            id: "rpjmd-tim",
            activity:
              "Bupati membentuk tim penyusun yang dikoordinir Bappeda, melibatkan perwakilan OPD dan Tim Penyusun Visi Misi KDH",
            pic: "Bupati / Bappeda",
            document: "SK Tim Penyusun RPJMD",
          },
          {
            id: "rpjmd-rancangan-awal",
            activity:
              "Memuat tujuan, sasaran, strategi, arah kebijakan, program, kerangka pendanaan, indikator kinerja daerah, sinkronisasi dengan nasional dan provinsi",
            pic: "Bappeda",
            document: "Rancangan Awal RPJMD",
          },
          {
            id: "rpjmd-penyempurnaan",
            activity:
              "Berdasarkan hasil evaluasi Gubernur, penyelarasan dan penyempurnaan Rancangan RPJMD",
            pic: "Bappeda / Tim Penyusun",
            document: "Rancangan RPJMD",
          },
          {
            id: "rpjmd-musrenbang",
            activity:
              "Memperoleh masukan dari pemangku kepentingan atas rancangan RPJMD",
            pic: "Bappeda / Tim Penyusun",
            document: "Berita Acara Musrenbang RPJMD",
          },
          {
            id: "rpjmd-rancangan-akhir",
            activity:
              "Finalisasi substansi dokumen, indikator, target kinerja, program prioritas, dan pendanaan",
            pic: "Tim Penyusun RPJMD",
            document: "Rancangan Akhir RPJMD",
          },
          {
            id: "rpjmd-reviu",
            activity:
              "Memastikan kesesuaian dengan peraturan, RPJPD, dan aspirasi masyarakat. Selanjutnya diajukan ke DPRD",
            pic: "Inspektorat Daerah",
            document: "Rancangan Akhir RPJMD untuk reviu APIP",
          },
          {
            id: "rpjmd-perda",
            activity:
              "Setelah persetujuan DPRD dan evaluasi Gubernur, RPJMD ditetapkan dan menjadi pedoman seluruh OPD",
            pic: "Bupati / DPRD",
            document: "Perda RPJMD",
          },
        ],
      },
      {
        title: "Rencana Strategis Perangkat Daerah (Renstra PD)",
        short: "Renstra PD",
        reference: "2.2",
        steps: [
          {
            id: "renstra-tim",
            activity:
              "Pembentukan tim penyusun, orientasi penyusunan Renstra, penyusunan agenda kerja, penyiapan data dan informasi",
            pic: "Kepala PD / Bappeda",
            document: "SK Tim Penyusun Renstra",
          },
          {
            id: "renstra-rancangan-awal",
            activity:
              "Berpedoman pada tugas fungsi PD, Rancangan Awal RPJMD, RPJPD, dan evaluasi Renstra sebelumnya",
            pic: "Tim Penyusun Renstra PD",
            document: "Rancangan Awal Renstra",
          },
          {
            id: "renstra-se",
            activity:
              "Bupati menerbitkan SE kepada seluruh PD tentang penyusunan Rancangan Renstra PD",
            pic: "Bupati",
            document: "SE Bupati Penyusunan Rancangan Renstra PD",
          },
          {
            id: "renstra-rancangan",
            activity: "Mengacu pada SE KDH tentang penyusunan rancangan Renstra",
            pic: "Kepala PD / Tim Penyusun",
            document: "Rancangan Renstra",
          },
          {
            id: "renstra-forum",
            activity:
              "Pembahasan rancangan Renstra untuk sinkronisasi program antar PD dan penyelarasan dengan prioritas pembangunan",
            pic: "Bappeda / Kepala PD",
            document: "Hasil Kesepakatan Forum PD Renstra",
          },
          {
            id: "renstra-rancangan-akhir",
            activity:
              "Finalisasi sasaran, indikator, program, kegiatan, target pendanaan, sinkronisasi akhir dengan RPJMD",
            pic: "Tim Penyusun Renstra PD",
            document: "Rancangan Akhir Renstra",
          },
          {
            id: "renstra-verifikasi",
            activity:
              "Memastikan keselarasan dengan RPJMD. Bappeda memberikan rekomendasi perbaikan jika perlu",
            pic: "Bappeda",
            document: "Rancangan Akhir Renstra untuk verifikasi Bappeda",
          },
          {
            id: "renstra-reviu",
            activity:
              "Penguatan fungsi APIP dalam mendampingi perencanaan strategis",
            pic: "Inspektorat Daerah",
            document: "Rancangan Akhir Renstra untuk reviu Inspektorat",
          },
          {
            id: "renstra-perbup",
            activity:
              "Setelah verifikasi dan reviu selesai, Bupati menetapkan Renstra PD",
            pic: "Bupati",
            document: "Peraturan Bupati tentang Renstra",
          },
        ],
      },
    ],
    helper:
      "Tenggat relatif dihitung otomatis dari tanggal pelantikan KDH atau tanggal penetapan dokumen acuannya. SE Bupati dicantumkan sebagai langkah tersendiri karena batas waktu Rancangan Renstra PD dihitung dari tanggal terbitnya.",
  },
  {
    id: "apbd-perubahan",
    label: "APBD Perubahan",
    title: "APBD Perubahan",
    description:
      "SSH Perubahan, KUPA, PPAS Perubahan, RKA Perubahan, dan Perda Perubahan APBD pada tahun anggaran berjalan.",
    flows: [
      {
        title: "SSH Perubahan",
        short: "SSH Perubahan",
        reference: "3.2",
        steps: [
          {
            id: "usulan-ssh-perubahan",
            activity:
              "PD mengidentifikasi barang/jasa yang mengalami kenaikan/penurunan harga atau yang belum ada pada SSH sebelumnya",
            pic: "Kepala PD",
            document: "Daftar Usulan SSH Perubahan",
          },
          {
            id: "survei-ssh-perubahan",
            activity:
              "Tim Penyusun SSH memverifikasi kebenaran dan kelayakan harga usulan, lalu menyurvei item yang tidak ada di e-katalog",
            pic: "Tim Penyusun SSH",
            document: "Laporan Survei Harga Pasar SSH Perubahan",
          },
          {
            id: "perbup-ssh-perubahan",
            activity: "Peraturan Bupati tentang SSH Perubahan ditetapkan",
            pic: "Bupati",
            document: "Perbup SSH Perubahan",
          },
        ],
      },
      {
        title: "APBD Perubahan — KUPA, PPAS Perubahan, RKA Perubahan",
        short: "APBD Perubahan",
        reference: "3.4",
        steps: [
          {
            id: "apbdp-evaluasi",
            activity:
              "Setiap PD mengevaluasi program yang tidak tercapai, anggaran tidak terserap, kebutuhan mendesak baru, dan alokasi dana baru dari pusat",
            pic: "Kepala PD",
            document: "Laporan Evaluasi Realisasi APBD",
          },
          {
            id: "apbdp-usulan-dpa",
            activity:
              "PD mengusulkan DPA Perubahan ke TAPD dilengkapi program/kegiatan beserta urgensinya",
            pic: "Kepala PD",
            document: "Usulan DPA Perubahan",
          },
          {
            id: "apbdp-kupa-ppas",
            activity:
              "TAPD mengevaluasi dan menyetujui usulan PD, lalu mengonsolidasikannya menjadi KUPA dan PPAS Perubahan",
            pic: "TAPD",
            document: "KUPA dan PPAS Perubahan",
          },
          {
            id: "apbdp-kesepakatan",
            activity:
              "KUPA dan PPAS Perubahan disampaikan ke DPRD untuk dibahas dan disepakati",
            pic: "Bupati / TAPD / DPRD",
            document: "Kesepakatan KUPA-PPAS Perubahan",
          },
          {
            id: "apbdp-rka",
            activity:
              "Setiap OPD menyusun RKA Perubahan beserta alasan perubahan; Inspektorat mereviu substansi dan kesesuaiannya dengan aturan dan prioritas daerah",
            pic: "Kepala PD / Inspektorat",
            document: "RKA Perubahan",
          },
          {
            id: "apbdp-perda",
            activity:
              "RKA Perubahan yang disepakati dikonsolidasikan dalam Ranperda Perubahan APBD untuk disepakati bersama DPRD",
            pic: "Bupati / DPRD",
            document: "Perda Perubahan APBD",
          },
        ],
      },
    ],
    helper:
      "KUPA terbuka setelah seluruh PD menetapkan usulannya, dan Perda Perubahan setelah RKA Perubahan seluruh PD disahkan. Bila ada PD tanpa perubahan, Tim Pengendali dapat membuka tahapan dengan alasan tercatat.",
  },
  {
    id: "data-sektoral",
    label: "Data Sektoral",
    title: "Data Sektoral",
    description:
      "Pengumpulan data sektoral perangkat daerah: rencana dan metadata, pengumpulan, verifikasi, rekonsiliasi, sampai dataset final diserahkan ke Bappeda dan Kominfo.",
    flows: [
      {
        title: "Pengumpulan Data Sektoral",
        short: "Data Sektoral",
        reference: "2.9",
        steps: [
          {
            id: "data-sektoral-rencana",
            activity:
              "Identifikasi kebutuhan data sektoral, penetapan indikator, variabel, metadata, format, jadwal, dan penanggung jawab",
            pic: "Kepala PD",
            document: "Rencana Pengumpulan Data Sektoral",
          },
          {
            id: "data-sektoral-koordinasi",
            activity:
              "Sosialisasi definisi operasional data, mekanisme pengumpulan, dan instrumen (format/aplikasi/kuesioner) ke pengelola data unit PD",
            pic: "Kepala PD / Pengelola Data",
            document: "Instrumen Pengumpulan Data Sektoral",
          },
          {
            id: "data-sektoral-pengumpulan",
            activity:
              "Unit penghasil data melakukan survei dan pengisian data sesuai format, lengkap, sesuai indikator, dan didukung dokumen sumber",
            pic: "Pengelola Data PD",
            document: "Data Sektoral Terkumpul",
          },
          {
            id: "data-sektoral-verifikasi",
            activity:
              "Tim pengelola memeriksa kelengkapan, konsistensi, kesesuaian metadata, kewajaran, dan akurasi data",
            pic: "Tim Pengelola Data Sektoral",
            document: "Laporan Verifikasi Data Sektoral",
          },
          {
            id: "data-sektoral-rekonsiliasi",
            activity:
              "PD melakukan rekonsiliasi antar bidang/bagian guna mencegah duplikasi dan inkonsistensi",
            pic: "Kepala PD / Tim Pengelola",
            document: "Hasil Rekonsiliasi Data Sektoral",
          },
          {
            id: "data-sektoral-finalisasi",
            activity:
              "Penyusunan dataset final, ditetapkan sebagai data sektoral resmi oleh pimpinan PD",
            pic: "Kepala PD",
            document: "Dataset Sektoral Final",
          },
          {
            id: "data-sektoral-pelaporan",
            activity:
              "Data diserahkan ke Bappeda dan Dinas Kominfo untuk dipublikasikan melalui sistem informasi/portal data daerah",
            pic: "Kepala PD / Bappeda / Kominfo",
            document: "Data Sektoral untuk publikasi",
          },
        ],
      },
    ],
    helper:
      "Rencana pengumpulan memuat metadata setiap data (indikator, variabel, format, jadwal, penanggung jawab). Dataset dapat diunggah dalam bentuk Excel. Langkah tanpa tanggal dimulai setelah langkah sebelumnya ditetapkan.",
  },
];

export const flowHref = (page: string) => `/perencanaan?section=${page}`;
/** Pemantauan Musdes, RKPDes, dan APBDes per desa. */
export const villagesSection = "desa";
export const villagesLabel = "Musdes & APBDes";
export type VillageStep = Omit<FlowStep, "document"> & { short: string };
/** Pedoman 2.8 (dua langkah pertama) dan 3.5; langkah dicatat per desa, bukan sebagai dokumen tahapan. */
export const villageSteps: readonly VillageStep[] = [
  {
    id: "musdes",
    short: "Musdes",
    activity:
      "Musdes dihadiri seluruh unsur masyarakat untuk menggali dan menyepakati prioritas program yang didanai Dana Desa. Peserta dibagi kelompok kerja per bidang",
    pic: "Kepala Desa / BPD",
  },
  {
    id: "rkpdes",
    short: "RKPDes",
    activity:
      "Hasil Musdes dijadikan dasar penyusunan RKPDes. Disahkan setelah Berita Acara ditandatangani Kepala Desa dan Ketua BPD",
    pic: "Kepala Desa / BPD",
  },
  {
    id: "apbdes-rancangan",
    short: "Rancangan APBDes",
    activity:
      "Kepala Desa menunjuk PTPKD (dipimpin Sekdes) untuk menyusun rancangan APBDes yang memuat pendapatan dan belanja desa sesuai RKPDes",
    pic: "Kepala Desa / PTPKD",
  },
  {
    id: "apbdes-bpd",
    short: "Pembahasan BPD",
    activity:
      "Rancangan APBDes disampaikan ke BPD untuk dibahas dalam Musyawarah BPD sebagai pengawas dan representasi masyarakat",
    pic: "Kepala Desa / BPD",
  },
  {
    id: "apbdes-evaluasi",
    short: "Evaluasi Camat",
    activity:
      "Rancangan Perdes APBDes yang disepakati dievaluasi Bupati melalui mekanisme yang didelegasikan ke Camat",
    pic: "Camat (delegasi Bupati)",
  },
  {
    id: "apbdes-perdes",
    short: "Perdes APBDes",
    activity:
      "Berdasarkan hasil evaluasi, Kepala Desa menetapkan Rancangan Perdes menjadi Perdes APBDes",
    pic: "Kepala Desa",
  },
  {
    id: "apbdes-perkades",
    short: "Perkades Penjabaran",
    activity:
      "Kepala Desa menetapkan Perkades tentang penjabaran APBDes termasuk komitmen alokasi Dana Desa",
    pic: "Kepala Desa",
  },
];
export const villageStep = (stageId: string) =>
  villageSteps.find((step) => step.id === stageId);

const steps = new Map(
  flowPages.flatMap((page) =>
    page.flows.flatMap((flow) =>
      flow.steps.map((step) => [step.id, { page, step }] as const),
    ),
  ),
);
/** Halaman dan langkah pedoman sebuah tahapan; undefined untuk tahapan Renja dan tahapan lain. */
export const flowStep = (stageId: string) => steps.get(stageId);
