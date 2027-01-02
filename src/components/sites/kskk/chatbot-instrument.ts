// Jawaban khusus kelompok Instrumen Monev: siapa, kapan, bukti, target, urutan, rujukan, dan istilah.
// Semua isi berasal dari pedoman dan data tahapan yang sudah dimuat aplikasi. Yang belum tercatat ditulis apa adanya.
import { terms } from "@/lib/kskk/chatbot-model";
import { flowPages } from "@/lib/kskk/flows";
import { dimensions, monevHref, partOfStage, recordedIn, type MonevStep } from "@/lib/kskk/monev-catalog";
import catalog from "@/lib/kskk/monev-steps.json";
import { hasStageRole, renjaSteps, stageRoleLabels } from "@/lib/kskk/workflow";
import type { InstrumentStage, InstrumentStep, Profile, Role, Stage, StageRole } from "@/lib/supabase/types";

const stepsByGroup: Record<string, MonevStep[]> = catalog;
export const groupDescriptions: Record<string, string> = {
  "D01.01": "RPJMD (Rencana Pembangunan Jangka Menengah Daerah) memuat rencana pembangunan daerah untuk satu periode kepala daerah.",
  "D01.02": "Renstra PD adalah rencana strategis perangkat daerah untuk satu periode kepala daerah.",
  "D01.03": "RKPD adalah rencana kerja pemerintah daerah untuk satu tahun. Kelompok ini juga memuat perubahan RKPD.",
  "D01.04": "Renja PD adalah rencana kerja tahunan perangkat daerah yang mengacu pada Renstra PD.",
  "D01.05": "Kelompok ini memuat pokok pikiran DPRD, Musdes, dan pengesahan RKPDes.",
  "D01.06": "Data Sektoral mencakup perencanaan, pengumpulan, verifikasi, rekonsiliasi, dan pelaporan data PD.",
  "D02.01": "SSH (Standar Satuan Harga) menjadi acuan harga dalam penganggaran. Kelompok ini memuat usulan PD, survei harga, sampai Perbup SSH dan inputnya ke SIPD.",
  "D02.02": "Kelompok ini memuat perubahan SSH: kebutuhan PD, survei lapangan, Perbup, dan input ke SIPD.",
  "D02.03": "Kelompok ini memuat penyusunan KUA dan PPAS, RKA PD, persetujuan dan evaluasi rancangan APBD, serta input penjabaran APBD ke SIPD.",
  "D02.04": "Kelompok ini memuat evaluasi realisasi, usulan DPA Perubahan, KUPA dan PPAS Perubahan, serta RKA Perubahan dan reviunya.",
  "D02.05": "APBDes adalah Anggaran Pendapatan dan Belanja Desa. Kelompok ini memuat rancangan, evaluasi camat, dan penetapannya.",
  "D03.01": "Kelompok ini memuat penetapan pelaksana kegiatan dan pengelola keuangan serta penandatanganan pakta integritas.",
  "D03.02": "Kelompok ini memuat identifikasi kebutuhan dan KAK, pengumuman RUP di SiRUP, serta dokumen pendukung pemilihan penyedia.",
  "D03.03": "Kelompok ini memuat pelaksanaan pemilihan penyedia barang dan jasa.",
  "D03.04": "Kelompok ini memuat penandatanganan kontrak, rapat persiapan, penyerahan lokasi, pengendalian waktu dan mutu, serta laporan pekerjaan.",
  "D03.05": "Kelompok ini memuat monitoring dan evaluasi pekerjaan, peringatan dini, serta serah terima pekerjaan (PHO dan FHO).",
  "D03.06": "Kelompok ini memuat pendataan dan verifikasi calon penerima, SK penerima, serta penandatanganan NPHD dan penyaluran bantuan atau hibah.",
  "D04.01": "Kelompok ini memuat publikasi standar pelayanan, identitas petugas, biaya layanan, survei kepuasan, dan data kinerja pelayanan.",
  "D04.02": "Kelompok ini memuat penyederhanaan persyaratan, biaya resmi dan sanksi petugas, pengendalian gratifikasi, serta sosialisasinya.",
  "D04.03": "Kelompok ini memuat standar dan perjanjian kinerja pegawai, pencatatan petugas per berkas, survei kepuasan, serta penanganan pengaduan.",
  "D05.01": "Kelompok ini memuat analisis jabatan dan beban kerja, area prioritas manajemen ASN, serta SOP dan sistem manajemen kinerja ASN.",
  "D05.02": "Kelompok ini memuat SKP, pengembangan kompetensi, pemetaan talenta, penghargaan dan sanksi, serta audit kebijakan merit.",
  "D06.01": "BMD adalah Barang Milik Daerah. Kelompok ini memuat perencanaan, pencatatan, pemanfaatan, inventarisasi, penilaian, dan penghapusannya.",
  "D07.01": "Kelompok ini memuat identifikasi potensi sumber PAD, penyusunan target, dan verifikasinya oleh TAPD.",
  "D07.02": "Intensifikasi PAD mengoptimalkan sumber yang sudah ada melalui SOP pajak dan retribusi, layanan digital, sosialisasi, dan peningkatan kapasitas aparatur.",
  "D07.03": "Ekstensifikasi PAD mencari sumber baru melalui pemetaan potensi, pemanfaatan aset daerah, dan penyesuaian regulasi.",
  "D07.04": "Kelompok ini memuat pemutakhiran data wajib pajak dan retribusi, pemeriksaan rutin, serta tim pengawas internal pemungutan PAD.",
  "D08.01": "Kelompok ini memuat reviu RUP dan dokumen pengadaan, pemeriksaan kompetensi pelaksana, audit khusus, serta pendampingan serah terima oleh APIP.",
  "D08.02": "SPIP adalah Sistem Pengendalian Intern Pemerintah. Kelompok ini memuat pembentukan satgas, penilaian risiko, pengendalian, pemantauan, dan pelaporannya.",
  "D08.03": "LHP adalah Laporan Hasil Pemeriksaan. Kelompok ini memuat rencana aksi, penyetoran kerugian, penyelesaian administrasi, dan pelaporan tindak lanjutnya.",
  "D09.01": "Kelompok ini memuat penyampaian laporan KSKK oleh PD, evaluasi periodik, serta penetapan penghargaan dan sanksi.",
  "D09.02": "LKPJ adalah Laporan Keterangan Pertanggungjawaban kepala daerah yang disampaikan ke DPRD.",
  "D09.03": "LKPD adalah Laporan Keuangan Pemerintah Daerah, mulai dari tutup buku PD sampai Perda.",
  "D09.04": "LAKIP adalah Laporan Akuntabilitas Kinerja Instansi Pemerintah.",
  "D09.05": "LPPD adalah Laporan Penyelenggaraan Pemerintahan Daerah.",
  "D09.06": "Kelompok ini memuat laporan realisasi APBDes, pembahasan dan penetapan Perdes, serta penyampaiannya ke Bupati melalui camat.",
};
export const instrumentGroups = dimensions.flatMap((dimension) => dimension.groups.map((group) => ({
  ...group,
  dimension: dimension.no,
  href: monevHref(dimension, group),
  keyword: dimension.no !== "01" ? group.id : group.slug === "data-sektoral" ? "sektoral" : group.slug.split("-")[0],
  short: dimension.no === "01" ? group.title.split(" & ")[0] : group.title,
})));
export type InstrumentGroup = (typeof instrumentGroups)[number];
export const planningGroups = instrumentGroups.filter((group) => group.dimension === "01");
const groupById = (id?: string) => instrumentGroups.find((g) => g.id === id);

const glossary: Record<string, string> = {
  musrenbang: "Musrenbang (Musyawarah Perencanaan Pembangunan) adalah forum untuk membahas rancangan RPJMD atau RKPD bersama pemangku kepentingan.",
  musdes: "Musdes (Musyawarah Desa) pada menu ini membahas perencanaan pembangunan desa sebelum RKPDes disahkan.",
  rkpdes: "RKPDes adalah Rencana Kerja Pemerintah Desa untuk satu tahun.",
  pokir: "Pokir adalah pokok-pokok pikiran DPRD yang menjadi masukan dalam penyusunan RKPD.",
  sipd: "SIPD adalah Sistem Informasi Pemerintahan Daerah. Di menu ini SIPD dipakai untuk input RKPD dan Pokir DPRD.",
  tapd: "TAPD adalah Tim Anggaran Pemerintah Daerah.",
  apip: "APIP adalah Aparat Pengawasan Intern Pemerintah. Di daerah, peran ini dijalankan Inspektorat.",
  ssh: "SSH adalah Standar Satuan Harga.",
  kua: "KUA adalah Kebijakan Umum Anggaran.",
  ppas: "PPAS adalah Prioritas dan Plafon Anggaran Sementara.",
  rka: "RKA adalah Rencana Kerja dan Anggaran.",
  dpa: "DPA adalah Dokumen Pelaksanaan Anggaran.",
  apbd: "APBD adalah Anggaran Pendapatan dan Belanja Daerah.",
  apbdes: "APBDes adalah Anggaran Pendapatan dan Belanja Desa.",
  rup: "RUP adalah Rencana Umum Pengadaan yang diumumkan melalui SiRUP.",
  kak: "KAK adalah Kerangka Acuan Kerja.",
  hps: "HPS adalah Harga Perkiraan Sendiri.",
  pho: "PHO adalah serah terima pertama pekerjaan.",
  fho: "FHO adalah serah terima akhir pekerjaan.",
  nphd: "NPHD adalah Naskah Perjanjian Hibah Daerah.",
  skm: "SKM adalah Survei Kepuasan Masyarakat.",
  sla: "SLA adalah batas waktu layanan yang disepakati.",
  skp: "SKP adalah Sasaran Kinerja Pegawai.",
  iku: "IKU adalah Indikator Kinerja Utama.",
  bmd: "BMD adalah Barang Milik Daerah.",
  pad: "PAD adalah Pendapatan Asli Daerah.",
  spip: "SPIP adalah Sistem Pengendalian Intern Pemerintah.",
  lhp: "LHP adalah Laporan Hasil Pemeriksaan.",
  tgr: "TGR adalah Tuntutan Ganti Rugi.",
  ews: "EWS adalah peringatan dini atas keterlambatan dan deviasi.",
  kdh: "KDH adalah kepala daerah. Tenggat RPJMD dan Renstra PD dihitung dari tanggal pelantikannya.",
};
export const groupWords: Record<string, string> = {
  rpjmd: "D01.01", renstra: "D01.02", rkpd: "D01.03", renja: "D01.04",
  pokir: "D01.05", musdes: "D01.05", rkpdes: "D01.05", desa: "D01.05", sektoral: "D01.06",
};
// Sebutan lain untuk kelompok di dimensi 02–09. Judul lengkap kelompok selalu dikenali.
const aliases: Record<string, string> = {
  ...groupWords,
  ssh: "D02.01", kua: "D02.03", ppas: "D02.03", "kua ppas": "D02.03", rka: "D02.03", apbd: "D02.03", kupa: "D02.04", "perubahan apbd": "D02.04",
  "rka perubahan": "D02.04", "dpa perubahan": "D02.04", "pakta integritas": "D03.01", "administrasi kegiatan": "D03.01", rup: "D03.02", kak: "D03.02",
  tender: "D03.03", kontrak: "D03.04", "serah terima": "D03.05", pho: "D03.05", fho: "D03.05", hibah: "D03.06", nphd: "D03.06",
  transparansi: "D04.01", pungli: "D04.02", gratifikasi: "D04.02", "akuntabilitas pelayanan": "D04.03", "analisis jabatan": "D05.01", anjab: "D05.01",
  merit: "D05.02", bmd: "D06.01", "barang milik daerah": "D06.01", "target pad": "D07.01", intensifikasi: "D07.02", ekstensifikasi: "D07.03",
  "pengawasan pad": "D07.04", "apip dalam pbj": "D08.01", spip: "D08.02", lhp: "D08.03", "evaluasi kskk": "D09.01",
};
export const plain = (text: string) => " " + text.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim() + " ";
const titles = instrumentGroups.map((g) => ({ id: g.id, phrase: plain(g.title) })).sort((a, b) => b.phrase.length - a.phrase.length);
const phrases = Object.entries(aliases).map(([phrase, id]) => ({ id, phrase: " " + phrase + " " })).sort((a, b) => b.phrase.length - a.phrase.length);

// Judul lengkap dikeluarkan dari pertanyaan agar kata di dalamnya, misalnya “Target” atau “Evaluasi”, tidak dibaca sebagai maksud.
function findGroups(question: string) {
  const found = new Set<string>();
  let rest = plain(question);
  for (const { id, phrase } of titles) {
    if (!rest.includes(phrase)) continue;
    found.add(id);
    rest = rest.replaceAll(phrase, " ");
  }
  const whole = found.size > 0;
  let scan = rest;
  for (const { id, phrase } of phrases) {
    if (!scan.includes(phrase)) continue;
    found.add(id);
    scan = scan.replaceAll(phrase, " ");
  }
  return { named: [...found].sort().flatMap((id) => groupById(id) ?? []), rest, whole };
}

/** Pertanyaan memuat judul lengkap satu kelompok instrumen. */
export const namesGroup = (question: string) => findGroups(question).whole;
/** Kelompok instrumen yang disebut, lewat judul atau singkatannya. */
export const groupsNamed = (question: string) => findGroups(question).named;

// Bentuk kata kerja disamakan dengan nama langkah di instrumen.
const stems: Record<string, string> = {
  ...Object.fromEntries("menetapkan ditetapkan menyetujui disetujui tandatangan menandatangani ttd teken".split(" ").map((w) => [w, "penetapan"])),
  ...Object.fromEntries("mengesahkan disahkan sah".split(" ").map((w) => [w, "pengesahan"])),
  ...Object.fromEntries("menyusun nyusun disusun penyusun membuat buat bikin".split(" ").map((w) => [w, "penyusunan"])),
  ...Object.fromEntries("mereviu direviu review mereview direview".split(" ").map((w) => [w, "reviu"])),
  ...Object.fromEntries("memverifikasi diverifikasi periksa".split(" ").map((w) => [w, "verifikasi"])),
  mengumpulkan: "pengumpulan", dikumpulkan: "pengumpulan", melaporkan: "pelaporan", laporan: "pelaporan",
  membentuk: "pembentukan", dibentuk: "pembentukan", menginput: "input", diinput: "input", mengunci: "penguncian", dikunci: "penguncian",
  mensosialisasikan: "sosialisasi", konsultasi: "forum",
};
const keywords = (text: string) => terms(text).map((word) => stems[word] ?? word);

const aspectWords =
  "siapa penanggung jawab pelaksana kapan selesai terakhir tenggat target syarat kriteria dasar hukum aturan acuan beda bedanya perbedaan hubungan setelah sesudah sebelum berikutnya selanjutnya pertama urutan proses arti pengertian kepanjangan bagian tanda tangan langkah langkahnya buktinya tenggatnya targetnya dasarnya lama bukti persyaratan output hasilnya tahapan tahap alur";
// Kosakata tambahan untuk pemeriksaan ejaan saat menu ini dibahas.
const commonVocabulary = [aspectWords, ...Object.keys(glossary), ...Object.keys(aliases), ...instrumentGroups.map((g) => g.title)];
export const instrumentVocabulary = (dimension?: string) => !dimension ? commonVocabulary : [
  ...commonVocabulary, ...Object.keys(stems),
  ...instrumentGroups.filter((g) => g.dimension === dimension).flatMap((g) => stepsByGroup[g.id].flatMap((s) => [s.name, s.evidence])),
];

type Aspect = "who" | "deadline" | "evidence" | "target" | "basis" | "stages" | "next" | "previous" | "define" | "detail";
const patterns: [Aspect, RegExp][] = [
  ["next", /\b(setelah|sesudah|berikutnya|selanjutnya)\b/],
  ["previous", /\b(sebelum|sebelumnya|prasyarat|prasyaratnya)\b/],
  ["who", /\b(siapa|siapanya|penanggung jawab\w*|pelaksana\w*|pic)\b/],
  ["deadline", /\b(kapan|tenggat\w*|batas waktu\w*|batas|deadline\w*|jadwal\w*|tanggal|berapa lama|selesai)\b/],
  ["basis", /\b(dasar\w*|hukum\w*|aturan\w*|acuan\w*|landasan)\b/],
  ["target", /\b(target\w*|syarat\w*|kriteria\w*)\b/],
  ["evidence", /\b(bukti\w*|persyaratan|dokumen apa|berkas apa|output\w*|hasilnya)\b/],
  ["stages", /\b(tahapan\w*|tahap|langkah\w*|urutan\w*|alur\w*|proses\w*)\b|\b(bagaimana|gimana|cara)\b.*\b(menyusun|penyusunan|nyusun)\b/],
  ["define", /\b(apa itu|pengertian|arti|artinya|maksud|jelaskan|kepanjangan\w*)\b/],
];
const labels: Record<Aspect, string> = {
  who: "Penanggung jawab", deadline: "Tenggat", evidence: "Bukti", target: "Target", basis: "Rujukan",
  stages: "Tahapan", next: "Langkah berikutnya", previous: "Langkah sebelumnya", define: "Penjelasan", detail: "Rincian",
};
const missing = "Perlu konfirmasi";
const basisNote = "Aplikasi mencatat halaman pedoman KSKK sebagai rujukan. Nomor peraturannya belum tercatat.";

type Item = Pick<MonevStep, "id" | "name" | "evidence" | "deadline" | "target"> & {
  group: InstrumentGroup;
  activity?: string;
  lead?: string;
  parts: InstrumentStage[];
  roles: (StageRole | null)[];
};
export type InstrumentContext = {
  role: Role;
  steps: readonly InstrumentStep[];
  stages?: readonly Stage[];
  instrumentStages?: readonly InstrumentStage[];
  year?: string;
  previousGroup?: string;
  previousStep?: string;
  /** Nomor dimensi yang sedang dibuka atau dibahas. */
  dimension?: string;
};
export type InstrumentReply = {
  group?: InstrumentGroup;
  step?: string;
  purpose: string;
  text: string;
  steps?: string[];
  suggestions: string[];
};

const guideline = new Map([
  ...renjaSteps.map((s) => [s.id, { activity: s.activity, pic: s.pic, name: s.title, output: s.output }] as const),
  ...flowPages.flatMap((page) => page.flows).flatMap((flow) => flow.steps)
    .map((s) => [s.id, { activity: s.activity, pic: s.pic, name: "Penyusunan " + s.document, output: s.document }] as const),
]);
// Tahap pedoman yang tidak punya kode instrumen, beserta langkah sebelumnya.
const uncoded: Record<string, string> = {
  "D01.01.04": "rpjmd-rancangan-akhir", "D01.04.03": "rancangan-akhir-renja-pd", "D01.06.01": "data-sektoral-koordinasi",
};
const office = (text: string) => text.replace(/\bOPD\b/g, "PD").replace(/\bBappeda\b/g, "Bapperida");

const partsCache = new WeakMap<readonly InstrumentStage[], Map<string, InstrumentStage[]>>();
function partsOf(stages: readonly InstrumentStage[]) {
  let parts = partsCache.get(stages);
  if (!parts) {
    parts = new Map();
    for (const stage of stages.slice().sort((a, b) => a.position - b.position)) {
      parts.set(stage.stepId, [...(parts.get(stage.stepId) ?? []), stage]);
    }
    partsCache.set(stages, parts);
  }
  return parts;
}

function itemsOf(group: InstrumentGroup, { steps, stages = [], instrumentStages = [] }: InstrumentContext): Item[] {
  return stepsByGroup[group.id].flatMap((row) => {
    const master = steps.find((s) => s.id === row.id);
    if (master && !master.active) return [];
    const ids = recordedIn[row.id] ?? (partOfStage[row.id] ? [partOfStage[row.id]] : []);
    const recorded = ids.flatMap((id) => stages.find((s) => s.id === id) ?? []);
    const parts = partsOf(instrumentStages).get(row.id) ?? [];
    const official = recordedIn[row.id] ? ids.flatMap((id) => guideline.get(id) ?? []) : [];
    const roles = master ? [master.author, master.approver] : recorded.flatMap((s) => [s.author, s.verifier, s.approver]);
    const labelled = [...new Set(roles.flatMap((r) => r ? stageRoleLabels[r] : []))].join(", ");
    const lead = [...new Set(official.map((s) => s.pic))].join(" / ") || parts.find((s) => s.final)?.responsible || labelled || undefined;
    const { id, name, evidence, deadline, target } = master ?? row;
    const item: Item = { id, name, evidence, deadline, target, group, parts, roles, lead, activity: official.map((s) => s.activity).join(". ") };
    const extra = uncoded[id];
    const source = guideline.get(extra);
    if (!source) return [item];
    const stage = stages.find((s) => s.id === extra);
    return [item, {
      id: "", name: source.name, evidence: source.output, deadline: stage?.dueNote ?? "", target: "", group, parts: [],
      roles: stage ? [stage.author, stage.verifier, stage.approver] : [], lead: source.pic, activity: source.activity,
    }];
  });
}
const title = (item: Item) => (item.id ? item.id + " · " : "") + item.name;

// Pilih langkah yang paling banyak memuat kata khusus dari pertanyaan. Kata yang jarang bernilai lebih tinggi.
function matchItems(words: string[], items: Item[]) {
  const texts = items.map((item) => new Set(keywords(item.name + " " + item.evidence)));
  const names = items.map((item) => new Set(keywords(item.name)));
  const counted = (word: string) => texts.filter((text) => text.has(word)).length;
  const shared = new Set(items.map((item) => item.group.id)).size === 1 ? items.length * 0.6 : Infinity;
  const wanted = [...new Set(words)].filter((word) => !(word in aliases && counted(word) > shared)).filter((word) => !(word in groupWords && groupWords[word] !== "D01.05") && !["pd", "data", "dokumen", "daerah"].includes(word));
  const weights = new Map(wanted.map((word) => {
    const count = texts.filter((text) => text.has(word)).length;
    return [word, count ? Math.log(1 + items.length / count) : 0];
  }));
  const scores = items.map((_, i) => wanted.reduce((sum, word) =>
    sum + (texts[i].has(word) ? weights.get(word)! * (names[i].has(word) ? 1 : 0.8) : 0), 0)
    - (names[i].has("perubahan") && !words.includes("perubahan") ? 0.05 : 0));
  const best = Math.max(0, ...scores);
  return best > 0.2 ? items.filter((_, i) => scores[i] > best - 0.01) : [];
}

function deadlineNote(items: Item[], year?: string) {
  const text = items.map((item) => item.deadline).join(" ");
  const notes: string[] = [];
  if (/N-1/.test(text)) notes.push(year
    ? "N-1 adalah satu tahun sebelum tahun dokumen. Untuk dokumen tahun " + year + ", berarti " + (Number(year) - 1) + "."
    : "N-1 adalah satu tahun sebelum tahun dokumen.");
  if (/KDH/.test(text)) notes.push("KDH adalah kepala daerah.");
  return notes.join(" ");
}

function valueOf(item: Item, aspect: Aspect) {
  if (aspect === "who") {
    const final = item.parts.find((s) => s.final)?.responsible;
    const lead = office(item.lead ?? missing);
    return final && office(final) !== lead ? lead + ". Hasil akhir oleh " + office(final) : lead;
  }
  if (aspect === "deadline") return item.deadline || missing;
  if (aspect === "evidence") return item.evidence || missing;
  if (aspect === "target") return item.target || missing;
  if (aspect === "basis") {
    const sources = [...new Set(item.parts.map((s) => s.basis).filter((s) => /pedoman/i.test(s)))];
    return sources.join(", ") || missing;
  }
  return "";
}

const itemChips = ["Siapa penanggung jawabnya?", "Kapan tenggatnya?", "Apa buktinya?", "Langkah berikutnya apa?"];
const chipFor: Partial<Record<Aspect, string>> = { who: itemChips[0], deadline: itemChips[1], evidence: itemChips[2], next: itemChips[3] };

function describeItem(item: Item, aspect: Aspect, context: InstrumentContext, lead = ""): InstrumentReply {
  const suggestions = itemChips.filter((chip) => chip !== chipFor[aspect]);
  const base = { group: item.group, step: item.id || item.name, suggestions };
  const note = deadlineNote([item], context.year);
  const people = item.parts.map((s) => s.name + (s.responsible ? " — " + office(s.responsible) : ""));
  if (["who", "deadline", "evidence", "target", "basis"].includes(aspect)) {
    return {
      ...base, purpose: "mengetahui " + labels[aspect].toLowerCase() + " " + item.name,
      text: [title(item), labels[aspect] + " · " + valueOf(item, aspect), aspect === "deadline" && note,
        aspect === "basis" && basisNote, aspect === "evidence" && item.target && "Target · " + item.target,
        aspect === "who" && people.length && "Pelaksana tiap tahap"].filter(Boolean).join("\n"),
      steps: aspect === "who" ? people : [],
    };
  }
  return {
    ...base, purpose: "memahami langkah " + item.name,
    text: [lead, title(item), item.activity, "Penanggung jawab · " + valueOf(item, "who"), "Bukti · " + valueOf(item, "evidence"),
      "Tenggat · " + valueOf(item, "deadline"), item.target && "Target · " + item.target, note].filter(Boolean).join("\n"),
    steps: aspect === "stages" ? people : [],
  };
}

const groupChips = (group: InstrumentGroup, aspect?: Aspect) =>
  ([["stages", "Tahapan " + group.short], ["who", "Siapa penanggung jawab " + group.short + "?"],
    ["deadline", "Tenggat " + group.short], ["evidence", "Bukti " + group.short]] as const)
    .filter(([key]) => key !== aspect).map(([, chip]) => chip);

/** Pertanyaan pembuka sesuai submenu yang sedang dibuka. */
export const groupQuestions = (group: InstrumentGroup) =>
  ["Apa itu " + group.short + "?", ...groupChips(group)];

export function instrumentAnswer(question: string, groups: InstrumentGroup[], context: InstrumentContext): InstrumentReply | undefined {
  const { dimension } = context;
  const { named, rest, whole: titled } = findGroups(question);
  const text = rest.trim().replace(/\bdi ?mana\b/g, "dimana");
  const words = terms(rest);
  const has = (...values: string[]) => values.some((word) => words.includes(word));
  const byId = groupById;
  const compare = /\b(beda\w*|perbedaan|hubungan\w*|banding\w*)\b/.test(text);
  let aspect = patterns.find(([, pattern]) => pattern.test(text))?.[0];
  const strong = compare || ["who", "deadline", "define"].includes(aspect ?? "");

  const term = Object.keys(glossary).find((key) => words.includes(key));
  if (!dimension && !named.length && !(aspect && (context.previousStep || (aspect === "define" && term)))) return;
  if (!dimension && !aspect && !compare) return;

  // Unggah, format, kendala, dan pencarian menu punya panduan tersendiri.
  if (has("gagal", "ditolak", "error", "format", "ukuran", "mb", "terkunci", "revisi", "hapus", "unduh", "menu", "halaman", "kegiatan", "nilai", "skor", "rok", "catatan")
    && !/\b(tugas|bagian|tanggung jawab|pekerjaan) (saya|kami)\b/.test(text)) return;
  if (/\bdimana\b/.test(text) || /laporan (kskk|pd|bulanan)/.test(text)) return;
  if (!strong && has("unggah", "lampirkan", "isi", "tambah", "kirim", "periksa", "verifikasi", "input")) return;

  if (/\b(tugas|bagian|tanggung jawab|pekerjaan) (saya|kami)\b/.test(text) && !/hari ini/.test(text)) {
    if (!dimension || (dimension !== "01" && !named.length && !/\b(menu ini|di sini|disini)\b/.test(text))) return;
    const actor: Profile = { id: "", name: "", role: context.role, opdId: "*", active: true };
    const mine = (named.length ? named : groups).flatMap((g) => itemsOf(g, context))
      .filter((item) => item.roles.some((r) => r && hasStageRole(actor, r, "*", true)));
    if (!mine.length) return dimension === "01" ? undefined : { purpose: "melihat tugas Anda di menu ini",
      text: "Tidak ada langkah di menu ini yang tercatat untuk disusun, diverifikasi, atau ditetapkan peran Anda.", suggestions: groups.slice(0, 3).map((g) => "Tahapan " + g.short) };
    return {
      group: named[0], purpose: "melihat tugas Anda di menu ini",
      text: "Ada " + mine.length + " langkah yang melibatkan peran Anda, baik menyusun, memverifikasi, maupun menetapkan.",
      steps: mine.map((item) => title(item) + " — " + valueOf(item, "deadline")),
      suggestions: [...new Set(mine.map((item) => item.group))].slice(0, 3).map((g) => "Tahapan " + g.short),
    };
  }

  if (compare && named.length > 1) {
    return {
      purpose: "membandingkan " + named.map((g) => g.short).join(" dan "),
      text: named.map((g) => groupDescriptions[g.id]).join(" "), suggestions: named.map((g) => "Tahapan " + g.short),
    };
  }

  const content = keywords(rest).filter((word) => !aspectWords.split(" ").includes(word));
  // “Berapa lama penyusunan RPJMD” menanyakan seluruh dokumen, bukan langkah bernama penyusunan.
  const whole = named.length && aspect !== "who" && content.every((word) => (dimension === "01" && word in groupWords) || ["penyusunan", "pd", "data"].includes(word));
  const asked = whole ? content.filter((word) => word !== "penyusunan") : content;
  const area = instrumentGroups.filter((g) => g.dimension === dimension);
  const scope = named.length ? named : area;
  const items = scope.flatMap((g) => itemsOf(g, context));
  const code = question.match(/\bD\d{2}\.\d{2}\.\d{2}\b/i)?.[0].toUpperCase();
  let found = code ? area.flatMap((g) => itemsOf(g, context)).filter((item) => item.id === code)
    : titled && !asked.length ? [] : matchItems(asked, items);
  // Lanjutan seperti “siapa penanggung jawabnya?” merujuk ke langkah terakhir yang dibahas.
  if (!found.length && !named.length && context.previousStep && aspect) {
    found = instrumentGroups.flatMap((g) => itemsOf(g, context)).filter((item) => (item.id || item.name) === context.previousStep);
  }

  if (aspect === "define" && term && found.length !== 1) {
    const group = byId(aliases[term]);
    return { group, purpose: "memahami istilah " + term.toUpperCase(), text: glossary[term],
      suggestions: found.length ? ["Kapan " + term + "?", "Siapa penanggung jawab " + term + "?"] : group ? groupChips(group).slice(0, 3) : [] };
  }

  const order = text.match(/\b(?:langkah|tahapan|tahap)(?:nya)? (pertama|awal|terakhir)\b/)?.[1];
  const group = named[0] ?? (new Set(found.map((item) => item.group.id)).size === 1 ? found[0].group : undefined)
    ?? (found.length ? undefined : byId(context.previousGroup));
  if (order && group) {
    const list = itemsOf(group, context);
    const item = order === "terakhir" ? list.at(-1) : list[0];
    if (item) return describeItem(item, "detail", context, "Langkah " + order + " " + group.short + ":");
  }

  if (aspect === "next" || aspect === "previous") {
    if (found.length !== 1) return;
    const list = itemsOf(found[0].group, context);
    const index = list.findIndex((item) => title(item) === title(found[0]));
    const target = list[index + (aspect === "next" ? 1 : -1)];
    if (!target) return { group: found[0].group, step: found[0].id || found[0].name, purpose: "melihat urutan " + found[0].group.short,
      text: found[0].name + " adalah langkah " + (aspect === "next" ? "terakhir" : "pertama") + " di " + found[0].group.title + ".",
      suggestions: groupChips(found[0].group).slice(0, 3) };
    return describeItem(target, aspect, context, (aspect === "next" ? "Setelah " : "Sebelum ") + found[0].name + ":");
  }

  // Di luar Perencanaan dan Data, satu kata tanpa kata tanya terlalu umum untuk menebak langkah.
  if (!aspect && dimension !== "01" && asked.length < 2) return;
  if (found.length === 1) return describeItem(found[0], !aspect || aspect === "define" ? "detail" : aspect, context);
  if (!aspect) {
    if (found.length < 2 || found.length > 4 || !asked.some((word) => !(word in groupWords))) return;
    aspect = "stages";
  }
  if (aspect === "define") return group && named.length
    ? { group, purpose: "memahami " + group.short, text: groupDescriptions[group.id], suggestions: groupChips(group).slice(0, 3) } : undefined;

  const rows = found.length > 1 && found.length <= 5 ? found : group ? itemsOf(group, context) : [];
  const label = labels[aspect];
  if (!rows.length) return {
    group, purpose: "mengetahui " + label.toLowerCase() + " dokumen",
    text: group ? "Belum ada langkah aktif untuk " + group.title + "." : label + " untuk dokumen yang mana?",
    suggestions: group ? [] : groups.map((g) => label + " " + g.short),
  };
  const about = found.length > 1 && rows === found && !group ? "langkah yang cocok" : group!.title;
  const known = rows.filter((item) => aspect === "stages" || item.id || valueOf(item, aspect!) !== missing);
  return {
    group, purpose: "mengetahui " + label.toLowerCase() + " " + (group?.short ?? "langkah terkait"),
    text: [label + " " + about + " (" + known.length + " langkah).", aspect === "deadline" && deadlineNote(known, context.year), aspect === "basis" && basisNote,
      "Sebut nama atau kode langkah untuk melihat rinciannya."].filter(Boolean).join(" "),
    steps: known.map((item) => title(item) + (aspect === "stages" ? "" : " — " + valueOf(item, aspect!))),
    suggestions: group ? groupChips(group, aspect).slice(0, 3) : [],
  };
}
