// Rekomendasi pertanyaan dan panduan untuk setiap menu dan submenu. Daftar halaman, keterangan, dan kolom tabel dibaca
// dari menu akun serta data halamannya, sehingga menu baru langsung punya rekomendasi.
import { flowHref, villagesSection } from "@/lib/kskk/flows";
import { reviewerFor } from "@/lib/kskk/reviewers";
import { planningDocumentsHref, readsOnly } from "@/lib/kskk/workflow";
import type { Role } from "@/lib/supabase/types";
import { groupDescriptions, groupQuestions, instrumentGroups, plain } from "./chatbot-instrument";
import { dataQuestion, hasData, pageData, type Fact, type Live } from "./chatbot-data";
import { stagePages, stageQuestions, type StageContext } from "./chatbot-stages";
import { itemPages, recapHref, uploadsHref, type MenuItem, type MenuSection, type Page } from "./menu";
import rawTables from "./section-data.json";
import sections from "./sections.json";

const tables: Record<string, { headers: string[] }> = rawTables;
const descriptions: Record<string, { description: string }> = sections;
export const reportHref = "/evaluasi?tab=laporan";
export const villageHref = flowHref(villagesSection);
export const renstraHref = flowHref("rpjmd-renstra");
export const sectorHref = flowHref("data-sektoral");
const budgetHref = flowHref("apbd-perubahan");

type Guide = { about: string; how: string[]; questions?: string[] };
const guides: Record<string, Guide> = {
  "/tahapan-perencanaan": {
    about: "Siklus perencanaan APBD 2028 yang disusun pada 2027, dari Musrenbang desa sampai penetapan Perda.",
    questions: ["Apa saja Tahapan Perencanaan?", "Titik pantau terdekat", "Beda Tahapan Perencanaan dan Pelaksanaan"],
    how: ["Pilih P1–P6 dan baca indikator serta contoh bukti.",
      "Kepala atau Operator PD mengisi subkegiatan, memilih pemeriksa dan mengirim berkas.",
      "Buka Instrumen Monev pada titik pantau untuk melihat hasil pemeriksaan."],
  },
  "/tahapan-pelaksanaan": {
    about: "Siklus pelaksanaan APBD 2027 dari kesiapan DPA sampai tutup buku dan evaluasi akhir.",
    questions: ["Apa saja Tahapan Pelaksanaan?", "Titik pantau terdekat", "Beda Tahapan Perencanaan dan Pelaksanaan"],
    how: ["Pilih L1–L6 dan lihat tanggal pantau serta bukti yang diperlukan.",
      "Kepala atau Operator PD mengisi capaian, memilih pemeriksa dan mengirim berkas.",
      "Buka Instrumen Monev pada titik pantau untuk melihat hasil pemeriksaan."],
  },
  "/dashboard": {
    about: "Ringkasan tugas yang menunggu dan kinerja sesuai peran Anda.",
    how: ["Mulai dari Tindakan Menunggu Anda. Klik salah satunya untuk membuka dokumennya.", "Klik kartu angka untuk melihat rinciannya.",
      "Tekan Lihat semua pada sebuah kartu untuk membuka halaman lengkapnya."],
    questions: ["Tugas saya hari ini apa?", "Menu apa saja?"],
  },
  "/kotak-masuk": {
    about: "Daftar tugas yang menunggu tindakan Anda, diurutkan dari tenggat terdekat.",
    how: ["Pilih tugas untuk membaca dokumen, berkas, dan catatannya.", "Kerjakan tindakan yang tersedia sesuai peran Anda.",
      "Jika langkah belum bisa dikerjakan, lihat dokumen prasyarat yang tercantum di sana."],
    questions: ["Tugas saya hari ini apa?", "Cara revisi dokumen", "Mengapa tahapan terkunci?"],
  },
  "/persetujuan": {
    about: "Draf dokumen yang dimintakan persetujuan Bupati, Sekda, atau pejabat lain, beserta dokumen tahapan yang mereka tetapkan.",
    how: ["Tekan Buat draf, isi judul, pilih pejabat yang menyetujui, dan pilih berkasnya.",
      "Tekan Ajukan persetujuan. Bila pejabatnya lebih dari satu, draf berjalan berurutan sampai yang tertinggi.",
      "Pejabat menekan Tinjau, memeriksa berkas, lalu memilih Setujui atau Kembalikan dengan catatan."],
    questions: ["Cara membuat draf persetujuan", "Siapa yang menyetujui draf?", "Draf dikembalikan"],
  },
  [uploadsHref]: {
    about: "Berkas yang sudah diunggah setiap PD untuk dimensi yang Anda periksa.",
    how: ["Saring menurut PD, tahun, atau status unggahan.", "Buka nama PD untuk memeriksa berkasnya."],
    questions: ["Cara memeriksa unggahan PD"],
  },
  "/alur-kerja": {
    about: "Urutan pekerjaan, penanggung jawab, dan dokumen dari perencanaan sampai pelaporan.",
    how: ["Pilih satu tahap alur untuk melihat langkah-langkahnya.", "Tekan tautan PDF pada langkah untuk membuka halaman pedomannya.",
      "Tekan Buka dokumen atau Lihat per PD untuk melihat dokumen tahapan yang tersedia."],
    questions: ["Panduan KSKK", "Apa tugas saya?"],
  },
  "/kalender": {
    about: "Jadwal, tenggat, dan status tiap tahapan dalam satu tahun kerja.",
    how: ["Pilih tahun kerja, perangkat daerah, dan fase yang tersedia.", "Buka tahapan untuk melihat tenggat, status, dan penanggung jawabnya."],
    questions: ["Cek tenggat dokumen", "Mengapa tahapan terkunci?"],
  },
  [planningDocumentsHref]: {
    about: "Tempat mengunggah dan memantau dokumen alur Renja PD, dari SE Bupati sampai penetapan.",
    how: ["Cek tahun dan perangkat daerah.", "Pilih langkah yang menjadi tugas Anda. Langkah terkunci terbuka setelah prasyaratnya ditetapkan.",
      "Tekan Unggah dokumen, pilih PDF, lalu ajukan atau tetapkan sesuai peran."],
    questions: ["Cara unggah Renja PD", "Format berkas Renja", "Tahapan Renja PD"],
  },
  [renstraHref]: {
    about: "Dokumen lima tahunan RPJMD dan Renstra PD. Tenggatnya dihitung dari tanggal pelantikan kepala daerah.",
    how: ["Periksa periode KDH dan perangkat daerah.", "Pilih tahap yang menjadi tugas Anda di bagian RPJMD atau Renstra PD.",
      "Tekan Unggah dokumen, pilih berkas, lalu periksa draf sebelum mengajukan atau menetapkan."],
    questions: ["Cara unggah Renstra PD", "Tahapan Renstra PD", "Tahapan RPJMD"],
  },
  [sectorHref]: {
    about: "Dokumen pengumpulan data sektoral PD, dari rencana sampai dataset final.",
    how: ["Pilih tahun dan perangkat daerah.", "Siapkan indikator, variabel, format, jadwal, dan penanggung jawab data.",
      "Unggah dokumen pada tahap yang terbuka. Langkah berikutnya dimulai setelah langkah sebelumnya ditetapkan."],
    questions: ["Tahapan Data Sektoral", "Siapa penanggung jawab Data Sektoral?"],
  },
  [budgetHref]: {
    about: "Dokumen APBD Perubahan. KUPA terbuka setelah seluruh PD menetapkan usulannya.",
    how: ["Pilih tahun dan perangkat daerah.", "Buka tahap yang menjadi tugas Anda, lalu unggah dokumennya.", "Periksa draf sebelum mengajukan atau menetapkan."],
    questions: ["Tahapan APBD Perubahan", "Tenggat APBD Perubahan"],
  },
  [villageHref]: {
    about: "Pemantauan langkah Musdes, RKPDes, dan APBDes setiap desa.",
    how: ["Klik kotak pada baris desa dan langkahnya.", "PD pembina mengisi tanggal dan nomor dokumen, memilih berkas, lalu menekan Simpan laporan.",
      "Kepala PD memverifikasi setelah bukti lengkap."],
    questions: ["Siapa penanggung jawab Musdes?", "Kapan RKPDes?"],
  },
  "/perencanaan": {
    about: "Rencana Operasional Kegiatan beserta target, bobot, dan tonggak capaiannya.",
    how: ["Tekan Tambah ROK setelah Renja PD ditetapkan.", "Buka Detail → Tonggak Capaian → Tambah tonggak. Total bobot maksimal 100%."],
    questions: ["Cara tambah ROK"],
  },
  "/monitoring": {
    about: "Daftar kegiatan beserta progres fisik, keuangan, dan bukti dukungnya.",
    how: ["Cari kegiatan, lalu tekan Detail.", "Pilih Perbarui Progres untuk mengisi realisasi fisik dan keuangan.", "Buka tab Bukti Dukung untuk menambah berkas."],
    questions: ["Perbarui progres kegiatan", "Cara unggah bukti kegiatan"],
  },
  "/pengadaan": {
    about: "Pemantauan paket pengadaan dari persiapan sampai serah terima.",
    how: ["Cari paket yang ingin dipantau.", "Tekan Tambah paket untuk paket baru, pilih ROK terkait, lengkapi data, lalu simpan."],
    questions: ["Tambah paket pengadaan"],
  },
  "/apip": {
    about: "Daftar temuan pemeriksaan beserta rekomendasi dan tindak lanjutnya.",
    how: ["Cari temuan, lalu pilih Detail.", "Periksa rekomendasi, unggah bukti dukung, lalu isi tindak lanjut sesuai kewenangan.",
      "Inspektorat atau administrator menyatakan temuan selesai."],
    questions: ["Tindak lanjut LHP", "Tahapan Tindak Lanjut Temuan LHP BPK/APIP"],
  },
  "/early-warning": {
    about: "Risiko keterlambatan dan deviasi kegiatan yang perlu ditangani.",
    how: ["Buka Detail pada peringatan.", "Lengkapi tindakan korektif, lalu simpan.", "Administrator memeriksa dan menutup peringatan."],
    questions: ["Peringatan dini"],
  },
  "/scorecard": {
    about: "Nilai KSKK setiap perangkat daerah, diurutkan dari yang tertinggi.",
    how: ["Cari nama perangkat daerah.", "Buka rinciannya untuk melihat nilai dan kegiatan PD itu.", "Dari rincian, tekan Monitoring atau Evaluasi untuk memeriksa sumbernya."],
    questions: ["Filter PD"],
  },
  "/laporan": {
    about: "Kumpulan laporan siap unduh: kinerja, realisasi, peringatan dini, PBJ, LHP, kartu skor, dan status tahapan.",
    how: ["Pilih tahun, periode, dan OPD.", "Tekan Pratinjau untuk memeriksa isinya.", "Pilih Ekspor Excel (CSV) atau Ekspor PDF / Cetak."],
    questions: ["Cara unduh laporan"],
  },
  [reportHref]: {
    about: "Laporan KSKK PD per periode. Operator menyiapkan draf, Kepala PD mengirim, dan Pemeriksa Pelaporan mengevaluasi.",
    how: ["Pilih tahun dan periode, lalu tekan Susun laporan atau Buka.", "Isi catatan, tekan Simpan catatan, dan unggah salinan bertanda tangan.",
      "Kepala PD menekan Kirim ke Pemeriksa Pelaporan."],
    questions: ["Kirim laporan KSKK PD"],
  },
  "/evaluasi?tab=peringkat": {
    about: "Peringkat perangkat daerah per periode berdasarkan nilai laporan yang dikirim.",
    how: ["Pilih tahun dan periode.", "Bandingkan nilai PD pada tabel peringkat. Usulan penghargaan atau sanksi dibuat dari sini sesuai kewenangan."],
  },
  "/evaluasi?tab=keputusan": {
    about: "Usulan penghargaan dan sanksi serta keputusan Bupati.",
    how: ["Pilih perangkat daerah jika saringannya tersedia.", "Periksa usulan, alasan, dan statusnya. Bupati menetapkan dengan Keputusan Bupati."],
    questions: ["Siapa penanggung jawab Pelaporan & Evaluasi KSKK?"],
  },
  "/evaluasi?tab=tren": { about: "Perkembangan nilai KSKK antarperiode.", how: ["Pilih tahun.", "Bandingkan nilai tiap periode untuk melihat kenaikan atau penurunan."] },
  [recapHref]: {
    about: "Nilai kecepatan dan ketepatan setiap dimensi instrumen per unit.",
    how: ["Pilih unit. Tahun kerja mengikuti tahun anggaran aktif di Pengaturan.", "Buka dimensi untuk melihat rincian nilainya.", "Tekan ekspor CSV untuk menyimpan rekap."],
    questions: ["Bagaimana memberi nilai?"],
  },
};
// Direktori SOTK hanya dibaca. Isinya mengikuti profil akun.
const directories: Record<string, Guide & { columns: string }> = {
  "/opd?section=master-opd": { about: "Daftar perangkat daerah sesuai SOTK beserta Kepala dan Operatornya.", how: [], columns: "No., Perangkat daerah, Tipe, Kepala PD, Operator PD" },
  "/pengaturan?section=role-hak-akses": { about: "Daftar peran, jumlah akun aktif, dan tanggung jawabnya.", how: [], columns: "Peran, Akun aktif, Tanggung jawab" },
  ...Object.fromEntries(["/opd?section=pengguna", "/pengaturan?section=user-management"].map((href) => [href,
    { about: "Daftar akun beserta peran, perangkat daerah, dan statusnya.", how: [], columns: "Nama profil, Peran, Perangkat daerah, Status" }])),
};

// Catatan sistem tidak dianjurkan untuk diisi manual.
const recorded = ["/pengaturan?section=audit-trail", "/pengaturan?section=backup"];

const groupOf = (href: string) => instrumentGroups.find((g) => g.href === href);
const tableOf = (href: string) => (guides[href] ? undefined : directories[href]?.columns ?? tables[href]?.headers.slice(0, 6).join(", "));
function canEdit(role: Role, href: string) {
  if (directories[href]) return false;
  if (readsOnly({ id: "", name: "", role, opdId: null, active: true })) return false;
  if (role === "Inspektorat/APIP" && !href.startsWith("/apip")) return false;
  return !href.startsWith("/pengaturan") || role === "Admin KSKK";
}
const submissionDashboard = (role?: Role) => role === "Pimpinan Daerah" || !!reviewerFor(role);
export function aboutPage(href: string, role?: Role) {
  if (href === "/dashboard" && submissionDashboard(role))
    return reviewerFor(role)
      ? "Grafik kiriman PD, dokumen P1–P6 dan L1–L6 tiap PD, hasil pemeriksaan, dokumen yang menunggu persetujuan Anda, serta dokumen dan bukti yang dikirim setiap PD."
      : "Grafik PD yang sudah dan belum mengirim data, dokumen P1–P6 dan L1–L6 tiap PD, serta dokumen yang menunggu persetujuan Anda.";
  const [module, section] = href.slice(1).split("?section=");
  const group = groupOf(href);
  return (group && groupDescriptions[group.id]) ?? guides[href]?.about ?? directories[href]?.about
    ?? (descriptions[module + ":" + section] ?? descriptions[section])?.description;
}
const itemOf = (menu: readonly MenuSection[], href: string) =>
  menu.flatMap((s) => s.items).find((item) => itemPages(item).some((page) => page.href === href));

/** Rekomendasi pertanyaan untuk satu halaman. Ringkasan data hanya ditawarkan bila isinya sudah dimuat. */
export function pageQuestions(page: Page, role: Role, item?: MenuItem, live?: Live): string[] {
  const questions = guideQuestions(page, role, item);
  return live && hasData(page.href) ? [dataQuestion(page.label), ...questions] : questions;
}
function guideQuestions(page: Page, role: Role, item?: MenuItem): string[] {
  const group = groupOf(page.href);
  const reviewer = reviewerFor(role);
  const siblings = item && itemPages(item).length > 1 ? ["Apa saja submenu " + item.label + "?"] : [];
  if (group) return [...(reviewer ? ["Cara memeriksa unggahan PD", "Bagaimana memberi nilai?"] : []), ...groupQuestions(group), ...siblings];
  const columns = tableOf(page.href);
  if (columns) return ["Apa fungsi " + page.label + "?", "Data apa saja di " + page.label + "?",
    ...(canEdit(role, page.href) && !recorded.includes(page.href) ? ["Cara menambah data " + page.label] : []),
    "Cara mencari data " + page.label, "Cara ekspor data " + page.label, ...siblings];
  return ["Apa fungsi " + page.label + "?", "Cara menggunakan " + page.label, ...(guides[page.href]?.questions ?? []), ...siblings];
}

/** Rekomendasi pertanyaan untuk satu butir menu yang punya submenu. */
export function menuQuestions(item: MenuItem, role: Role, live?: Live): string[] {
  const pages = itemPages(item);
  if (pages.length === 1) return pageQuestions(pages[0], role, undefined, live);
  const groups = pages.flatMap((page) => groupOf(page.href) ?? []);
  const personal = groups.length && !reviewerFor(role) && role !== "Admin KSKK" ? ["Apa tugas saya di menu ini?"] : [];
  const review = groups.length && reviewerFor(role) ? ["Cara memeriksa unggahan PD", "Bagaimana memberi nilai?"] : [];
  return ["Apa saja submenu di sini?", ...review, ...personal,
    ...(groups.length ? groups.slice(0, 3).map((g, i) => ["Tahapan ", "Tenggat ", "Bukti "][i] + g.short)
      : pages.slice(0, 4).map((page) => "Apa fungsi " + page.label + "?"))];
}

export type PageReply = { purpose: string; text: string; facts?: Fact[]; links: Page[]; steps?: string[]; suggestions: string[]; menu?: string; page?: string };

/** Jawaban untuk menu dan submenu yang disebut namanya, atau halaman yang sedang dibuka. */
export function pageAnswer(question: string, { menu, role, href, menuKey, previousPage, live }: {
  menu: readonly MenuSection[]; role: Role; href: string; menuKey?: string; previousPage?: string; live?: Live;
}): PageReply | undefined {
  const text = plain(question);
  if (/ (di mana|dimana|letak) /.test(text)) return;
  const items = menu.flatMap((s) => s.items);
  const here = / (di sini|disini|(menu|halaman|submenu) ini) /.test(text);
  const listing = / submenu /.test(text) || / isi menu /.test(text);
  const longest = <T extends { label: string }>(list: T[]) => {
    const found = list.filter((x) => text.includes(plain(x.label)));
    const size = Math.max(0, ...found.map((x) => x.label.length));
    return found.filter((x) => x.label.length === size);
  };
  const cardOf = (page: Page, item?: MenuItem): PageReply => ({
    purpose: "melihat " + page.label, text: [page.label, aboutPage(page.href, role)].filter(Boolean).join("\n"),
    links: [page], suggestions: pageQuestions(page, role, item, live), menu: item?.key, page: page.href,
  });
  const listOf = (item: MenuItem): PageReply => {
    const pages = itemPages(item);
    if (pages.length === 1) return cardOf(pages[0], item);
    const instrument = pages.some((page) => groupOf(page.href));
    return {
      purpose: "melihat submenu " + item.label,
      text: item.label + (instrument ? " memuat tahapan, bukti, dan tenggat dokumen." : "") + " Ada " + pages.length + " halaman untuk akun Anda. Pilih salah satu untuk melihat rekomendasi pertanyaannya.",
      links: [...pages], suggestions: pages.map((page) => "Submenu " + page.label), menu: item.key,
    };
  };

  // “Menu …” dan “Submenu …” berasal dari tombol rekomendasi, tetapi juga bisa diketik.
  const exact = text.match(/^ (menu|submenu) (.+) $/);
  const current = items.find((item) => item.key === menuKey) ?? itemOf(menu, href);
  // Nama yang sama di dua menu mengikuti menu yang sedang dibahas.
  const prefer = (pages: Page[]) => pages.length < 2 ? pages[0]
    : pages.find((p) => p.href === previousPage) ?? pages.find((p) => p.href === href)
      ?? pages.find((p) => current && itemPages(current).some((q) => q.href === p.href));
  const all = [...new Map(items.flatMap(itemPages).map((page) => [page.href, page])).values()];
  if (exact) {
    const same = (label: string) => plain(label) === " " + exact[2] + " ";
    const item = exact[1] === "menu" ? items.find((x) => same(x.label)) : undefined;
    if (item) return listOf(item);
    const page = prefer(all.filter((p) => same(p.label)));
    if (page && exact[1] === "submenu") return cardOf(page, current && itemPages(current).includes(page) ? current : itemOf(menu, page.href));
  }
  if (listing) {
    const item = longest(items)[0] ?? (here || / (apa saja|isi menu) /.test(text) ? current : undefined);
    if (item) return listOf(item);
  }

  const action = / (cara|bagaimana|gimana) (menggunakan|pakai|memakai|kerja) /.test(text) ? "how"
    : / (fungsi|kegunaan|untuk apa) /.test(text) ? "about"
    : / (data apa|kolom apa|apa saja data|apa saja kolom) /.test(text) ? "columns"
    : / (menambah|tambah|menambahkan|memperbarui|perbarui) data /.test(text) ? "add"
    : / (ekspor|unduh|mengunduh) data /.test(text) ? "export"
    : / (mencari|cari|saring|menyaring) data /.test(text) ? "find"
    : live && / (ringkasan|ringkas|berapa|jumlah|rekap|isi) (data|isi|di|menu|halaman) /.test(text) ? "data" : undefined;
  if (!action) return;
  const matches = longest(all);
  if (!matches.length && here && action === "about" && current && !itemPages(current).some((p) => p.href === href)) return listOf(current);
  if (!matches.length && here && action === "about" && !all.some((p) => p.href === href) && current) return listOf(current);
  // Data dua halaman yang namanya sama tidak boleh tertukar.
  if (action === "data" && matches.length > 1 && !prefer(matches)) return {
    purpose: "memilih halaman " + matches[0].label, suggestions: [],
    text: "Ada " + matches.length + " halaman bernama " + matches[0].label + ". Buka salah satu, lalu tanyakan lagi ringkasan datanya.",
    links: matches.map((p) => ({ href: p.href, label: [itemOf(menu, p.href)?.label, p.label].filter(Boolean).join(" → ") })),
  };
  const page = matches.length ? prefer(matches) : here ? all.find((p) => p.href === (previousPage ?? href)) ?? undefined : undefined;
  if (!page) {
    const item = action === "about" ? longest(items)[0] : undefined;
    return item && !matches.length ? listOf(item) : undefined;
  }
  const owner = current && itemPages(current).some((p) => p.href === page.href) ? current : itemOf(menu, page.href);
  const asked = plain(question);
  const suggestions = pageQuestions(page, role, owner, live).filter((q) => plain(q) !== asked);
  const base = { links: [page], suggestions, menu: owner?.key, page: page.href };
  if (action === "data") {
    const data = pageData(page.href, live!);
    return { ...base, purpose: "melihat ringkasan " + page.label, text: page.label + "\n" + (data?.text ?? "Isi halaman ini baru dimuat saat dibuka. Buka halamannya untuk melihat data terbaru."),
      facts: data?.facts, steps: data?.steps };
  }
  const columns = tableOf(page.href);
  if (action === "about") {
    const about = aboutPage(page.href, role);
    return about ? { ...base, purpose: "mengetahui fungsi " + page.label, text: page.label + "\n" + about } : undefined;
  }
  if (action === "how" && page.href === "/dashboard" && submissionDashboard(role)) {
    return { ...base, purpose: "menggunakan Dasbor", text: aboutPage(page.href, role)!, steps: [
      role === "Pimpinan Daerah" ? "Pilih tahun kerja dan dimensi Monev." : "Pilih tahun kerja untuk dimensi Anda.",
      "Lihat nama PD pada kelompok Sudah mengirim dan Belum mengirim. Satu kiriman sudah dihitung. Draf belum dihitung.",
      "Di Dokumen terkirim per PD, pilih satu PD untuk melihat dokumen P1–P6 dan L1–L6 yang sudah dan belum dikirim.",
      "Di Persetujuan dokumen, tekan Tinjau untuk memeriksa bukti dan memilih tindakan yang tersedia.",
      ...(reviewerFor(role) ? ["Di Dokumen dan bukti per PD, pilih satu PD untuk membuka atau mengunduh berkasnya."] : []),
    ] };
  }
  if (action === "how" && guides[page.href]) {
    return { ...base, purpose: "menggunakan halaman " + page.label, text: "Cara menggunakan " + page.label + ".", steps: guides[page.href].how };
  }
  if (!columns) return;
  const directory = !!directories[page.href];
  if (action === "columns") return {
    ...base, purpose: "melihat isi " + page.label, text: "Kolom di " + page.label + ": " + columns + "."
      + (directory ? "" : " Tekan Detail pada baris untuk melihat uraiannya."),
  };
  if (action === "export") return { ...base, purpose: "mengekspor data " + page.label,
    text: "Buka " + page.label + ", " + (directory ? "cari" : "cari atau saring") + " data yang diperlukan, lalu tekan Ekspor CSV. Berkas berisi baris yang sedang ditampilkan." };
  if (action === "find") return { ...base, purpose: "mencari data " + page.label,
    text: directory ? "Ketik kata kunci di kotak Cari pada halaman " + page.label + "."
      : "Ketik kata kunci di kotak Cari, atau pilih status pada saringan. Jika tersedia, pilih juga perangkat daerah. Tekan Atur Ulang untuk mengosongkan pencarian dan status." };
  if (directory) return { ...base, purpose: "mengetahui cara memperbarui " + page.label,
    text: page.label + " hanya untuk dibaca. Isinya mengikuti profil dan penugasan akun, jadi tidak ada tombol tambah di halaman ini." };
  if (action === "add" && !canEdit(role, page.href)) return { ...base, purpose: "menambah data " + page.label,
    text: "Akun Anda hanya dapat membaca " + page.label + ". Hubungi administrator jika datanya perlu diperbarui." };
  return {
    ...base, purpose: action === "add" ? "menambah data " + page.label : "menggunakan halaman " + page.label,
    text: action === "add" ? "Tambah / Perbarui membuat baris data baru." : "Cara menggunakan " + page.label + ".",
    steps: action === "add"
      ? ["Buka " + page.label + ", lalu tekan Tambah / Perbarui.", "Isi Uraian, OPD / Unit, Nilai / Capaian, Periode / Tenggat, dan Status, lalu simpan.",
        "Untuk mengesahkan data yang sudah ada, tekan Detail lalu Tandai Terverifikasi."]
      : ["Lihat jumlah data, yang terverifikasi, dan yang perlu perhatian di atas tabel.", "Cari atau saring data, lalu tekan Detail untuk melihat uraiannya.",
        ...(canEdit(role, page.href) ? ["Tekan Tambah / Perbarui untuk menambah baris data."] : []), "Tekan Ekspor CSV untuk menyimpan data yang tampil."],
  };
}

export type MenuGuide = { key: string; home?: boolean; title: string; heading: string; text: string; suggestions: string[]; item: MenuItem; page?: Page };

/** Prompt pembuka: halaman yang sedang dibuka, atau menu yang baru diklik. */
export function menuGuide({ menu, role, href, menuKey, live, phase }: {
  menu: readonly MenuSection[]; role: Role; href: string; menuKey?: string; live?: Live; phase?: string;
}): MenuGuide | undefined {
  const item = menu.flatMap((s) => s.items).find((x) => x.key === menuKey) ?? itemOf(menu, href);
  if (!item) return;
  const pages = itemPages(item);
  const page = pages.find((p) => p.href === href) ?? (pages.length === 1 ? pages[0] : undefined);
  const name = page?.label ?? item.label;
  const stage: StageContext | undefined = phase && page && stagePages.includes(page.href) ? { role, has: (path) => path === page.href, today: live?.today ?? "", live } : undefined;
  const brief = page && live && hasData(page.href) ? [dataQuestion(page.label)] : [];
  return {
    key: page?.href ?? item.key, home: page?.href === "/dashboard", item, page,
    title: page && page.label !== item.label ? item.label + " · " + page.label : item.label,
    heading: "Ada pertanyaan tentang " + name + "?",
    text: (page && aboutPage(page.href, role)) ?? "Pilih rekomendasi di bawah ini atau ketik nama submenu yang ingin dibahas.",
    suggestions: page?.href === "/dashboard" && submissionDashboard(role)
      ? [...(live ? ["PD mana yang belum mengirim?", "Dokumen menunggu persetujuan saya"] : []), "Cara menggunakan Dasbor", ...(reviewerFor(role) ? ["Cara memeriksa unggahan PD", "Bagaimana memberi nilai?"] : []), "Menu apa saja?"]
      : stage ? [...brief, ...stageQuestions(phase!, stage), "Cara menggunakan " + page!.label]
      : page?.href === "/dashboard" ? ["Menu apa saja?", "Tugas saya hari ini apa?", "Cara menggunakan Dasbor", "Cara unggah dokumen",
        ...(menu.some((s) => s.items.some((x) => itemPages(x).some((p) => p.href.startsWith("/monev/")))) ? ["Cara mengisi Instrumen Monev"] : [])]
      : page ? pageQuestions(page, role, item, live) : menuQuestions(item, role, live),
  };
}
