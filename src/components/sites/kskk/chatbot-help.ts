import { classify, isUnfamiliar, nearestTopics, readQuestion, terms, type Topic } from "@/lib/kskk/chatbot-model";
import { guidePath } from "@/lib/kskk/journey";
import { dimensions, handledAt, monevHref, partOfStage, recordedIn, type MonevStep } from "@/lib/kskk/monev-catalog";
import catalog from "@/lib/kskk/monev-steps.json";
import { reviewerFor } from "@/lib/kskk/reviewers";
import { canDraft, draftsHref, pdfOnly, planningDocumentsHref, responsibilities, roleLabel, stageRoleLabels, todayWita } from "@/lib/kskk/workflow";
import { draftApprovers, type InstrumentStage, type InstrumentStep, type Role, type Stage } from "@/lib/supabase/types";
import { groupDescriptions, groupQuestions, groupWords, instrumentAnswer, instrumentGroups, instrumentVocabulary, planningGroups } from "./chatbot-instrument";
import { aboutPage, menuGuide, pageAnswer, renstraHref, reportHref, sectorHref, villageHref } from "./chatbot-pages";
import { dataAnswer, dataQuestion, unitVocabulary, type Fact, type Live } from "./chatbot-data";
import { stageAnswer, type StageContext } from "./chatbot-stages";
import { itemPages, moduleLabels, recapHref, uploadsHref, type MenuSection, type Page } from "./menu";

export type HelpContext = {
  role: Role;
  menu: readonly MenuSection[];
  href: string;
  steps: readonly InstrumentStep[];
  pending: number;
  planning?: boolean;
  /** Butir menu yang baru diklik atau yang menaungi halaman ini. */
  menuKey?: string;
  previousMenu?: string;
  previousPage?: string;
  previousGroup?: string;
  previousStep?: string;
  stages?: readonly Stage[];
  instrumentStages?: readonly InstrumentStage[];
  year?: string;
  /** Data akun untuk menjawab jumlah, status, dan daftar. Tanpa ini bot hanya memberi panduan. */
  live?: Live;
  /** Tahap P1–P6 atau L1–L6 yang sedang dibuka di halaman Tahapan Kegiatan. */
  phase?: string;
  previousCode?: string;
};
export type Reply = {
  topic?: Topic;
  correction?: string;
  purpose?: string;
  planningGroup?: string;
  planningStep?: string;
  menu?: string;
  page?: string;
  /** Tahap atau titik pantau yang dibahas, misalnya “P3” atau “L1.2”. */
  code?: string;
  text: string;
  /** Angka ringkas dari data yang sedang dimuat. */
  facts?: Fact[];
  steps: string[];
  links: Page[];
  suggestions: string[];
};

const renstraGroup = "/monev/perencanaan-data/renstra-pd";
const renjaGroup = "/monev/perencanaan-data/renja-pd";
const documentPages: Record<string, string> = { rpjmd: renstraHref, renstra: renstraHref, renja: planningDocumentsHref, sektoral: sectorHref };
const stepsByGroup: Record<string, MonevStep[]> = catalog;
export const planningKey = "dimensi-01";

export function planningGuide({ menu, role, href }: HelpContext) {
  const item = menu.flatMap((section) => section.items).find((item) => item.key === planningKey);
  if (!item) return;
  const pages = itemPages(item);
  const visible = (href: string) => pages.some((page) => page.href === href);
  const groups = planningGroups.filter((group) => visible(group.href));
  const reviewer = reviewerFor(role);
  const suggestions = ["Apa saja submenu di sini?"];
  if (reviewer) {
    suggestions.push("Cara memeriksa unggahan PD", "Bagaimana memberi nilai?");
  } else {
    if (visible(planningDocumentsHref)) suggestions.push("Cara unggah Renja PD");
    if (visible(renstraHref) && visible(renstraGroup)) suggestions.push("Cara unggah Renstra PD");
    if (visible(sectorHref)) suggestions.push("Cara mengisi Data Sektoral");
  }
  const open = groups.find((group) => group.href === href);
  if (open) {
    return {
      title: item.label + " · " + open.short, heading: "Ada pertanyaan tentang " + open.short + "?",
      text: groupDescriptions[open.id] + " Tanyakan penanggung jawab, tenggat, bukti, target, atau urutannya.",
      groups, pages, suggestions: groupQuestions(open),
    };
  }
  const first = groups[0];
  if (first && suggestions.length < 4) suggestions.push("Apa bukti untuk " + first.short + "?");
  return {
    title: item.label,
    heading: "Ada pertanyaan tentang " + item.label + "?",
    text: reviewer
      ? "Saya bisa membantu memeriksa bukti, melihat tenggat, dan memberi nilai untuk dimensi ini."
      : "Tanyakan RPJMD, Renstra, RKPD, Renja, Pokir, Musdes, atau Data Sektoral: siapa penanggung jawabnya, kapan tenggatnya, apa buktinya, dan apa langkah berikutnya.",
    groups, pages, suggestions,
  };
}
const formats = "Berkas umum boleh berupa PDF, JPG/JPEG, PNG, DOCX atau XLSX. Ukurannya maksimal 10 MB per berkas dan tidak boleh kosong.";
const renstraFormat = "Untuk Renstra PD, pilih PDF, JPG/JPEG, PNG, DOCX atau XLSX. Pastikan berkas berisi dokumen dan ukurannya maksimal 10 MB.";
const renstraPeriod = "Jika periode belum tersedia, minta administrator mengisi tanggal pelantikan KDH di Pengaturan.";
const renjaFormat = "Dokumen alur Renja wajib PDF maksimal 10 MB. Di Word atau Excel, pilih File → Simpan Sebagai → PDF.";
const reportFormat = "Untuk salinan laporan KSKK PD, siapkan PDF atau gambar bertanda tangan Kepala PD, maksimal 10 MB.";
const uploadSteps = [
  "Pada tahap yang terbuka, tekan Unggah dokumen.",
  "Tekan Pilih berkas atau seret berkas ke kotak unggah. Periksa namanya, lalu tekan Unggah dokumen.",
  "Tunggu hingga tersimpan. Periksa draf, lalu ajukan atau tetapkan sesuai peran.",
];
const recordSteps = [
  "Pilih Catat realisasi. Jika diminta, pilih PD, periode atau objek. Isi waktu pelaksanaan dan uraian dokumen.",
  "Pilih berkas bukti lalu tekan Simpan catatan. Bukti wajib ada sebelum verifikasi.",
];
const monevSteps = [
  "Buka dimensi dan kelompok di Instrumen Monev. Klik nama langkah untuk melihat bukti, tenggat, dan target.",
  "Jika ada tombol Unggah dokumen, tekan tombol itu, pilih berkas, lalu konfirmasi dengan Unggah dokumen.",
  "Jika ada Catat realisasi, isi waktu pelaksanaan dan uraian, pilih berkas bukti lalu tekan Simpan catatan.",
  "Jika tertulis Buka halaman atau Buka tahapan, ikuti tautan itu ke dokumen sumber.",
];
const reviewerSteps = [
  "Pilih Unggahan PD. Saring perangkat daerah, tahun unggah atau status, lalu klik nama PD.",
  "Gunakan Buka atau Unduh untuk memeriksa berkas. Untuk catatan yang menunggu keputusan, buka Kotak Masuk.",
  "Periksa tanggal dan bukti. Pilih Verifikasi atau Kembalikan dengan catatan perbaikan.",
];

type Destination = Page & { path: string };
// Gunakan halaman, tab, dan pintasan yang sama dengan navigasi akun aktif.
function destinations({ role, menu }: HelpContext) {
  const pages = new Map<string, Destination>();
  for (const section of menu) {
    for (const item of section.items) {
      for (const page of itemPages(item)) {
        const path = [...new Set([section.label, item.label, page.label])].join(" → ");
        pages.set(page.href, { ...page, path });
      }
    }
  }
  function shortcut(href: string, label: string) {
    if (!pages.has(href)) pages.set(href, { href, label, path: label });
  }
  if (reviewerFor(role)) {
    shortcut("/kotak-masuk", "Menunggu pemeriksaan");
    shortcut(uploadsHref, "Unggahan PD");
    shortcut(recapHref, "Penilaian dimensi");
  }
  // Halaman operasional berbeda dari tab data pendukung di menu administrator.
  if (role === "Admin KSKK") {
    for (const key of ["monitoring", "perencanaan", "laporan", "pengadaan", "apip", "early-warning"]) {
      shortcut("/" + key, moduleLabels[key]);
    }
  }
  return pages;
}

function describe(page: Destination, role: Role) {
  const description = page.href.startsWith("/monev/")
    ? "Klik nama langkah untuk melihat bukti, batas waktu dan target. Kolom Unggah dokumen menunjukkan tindakan yang tersedia."
    : aboutPage(page.href, role);
  return [page.path, description].filter(Boolean).join("\n");
}

function findStep(question: string, pages: Map<string, Destination>, steps: readonly InstrumentStep[]) {
  const code = question.match(/\bD\d{2}\.\d{2}\.\d{2}\b/i)?.[0].toUpperCase();
  const byId = new Map(steps.map((step) => [step.id, step]));
  for (const dimension of dimensions) {
    for (const group of dimension.groups) {
      const href = monevHref(dimension, group);
      if (!pages.has(href)) continue;
      for (const row of stepsByGroup[group.id]) {
        const master = byId.get(row.id);
        if (master && !master.active) continue;
        const step = master ?? row;
        if (code ? step.id === code : step.name.length > 8 && question.toLowerCase().includes(step.name.toLowerCase())) {
          return { step, master, href, group };
        }
      }
    }
  }
}

function pageTopic(href: string): Topic | undefined {
  if (href === planningDocumentsHref || href === renjaGroup) return "renja";
  if (href === renstraGroup) return "renstra";
  if (href === villageHref) return "village";
  if (href === reportHref) return "report";
  if (href === "/monitoring") return "evidence";
  if (href === "/apip") return "audit";
  if (href.startsWith("/monev/")) return "monev";
}

// Topik yang belum menentukan jenis berkas ketika pengguna menyebut unggah.
const vagueTopics: Topic[] = ["upload", "evidence", "procurement", "welcome", "about", "dashboard"];
// Pertanyaan yang boleh dijawab walau tanpa kata kunci halaman, sesuai data yang dapat dibaca akun.
const dataWords = "berapa jumlah ringkasan status sudah belum mengirim dikirim terkirim terlambat menunggu tertinggi terendah terbaik peringkat terdekat bermasalah kritis sekarang perkembangan persetujuan keputusan";
const fileTopics = new Set<Topic>(["renja", "renstra", "monev", "village", "audit", "evidence", "report"]);

// Tujuan ditampilkan sebelum jawaban agar pengguna bisa memeriksa pemahaman bot.
const subjects: Partial<Record<Topic, string>> = {
  renja: "Renja PD", renstra: "Renstra PD", monev: "Instrumen Monev", village: "dokumen desa",
  audit: "tindak lanjut LHP", evidence: "bukti dukung kegiatan", report: "Laporan KSKK PD",
};
const purposes: Partial<Record<Topic, string>> = {
  about: "mengenal KSKK", menu: "melihat menu yang tersedia", role: "mengetahui tugas akun Anda",
  duties: "membedakan tugas Kepala PD dan Operator", inbox: "melihat pekerjaan yang menunggu",
  calendar: "melihat jadwal dan tenggat", guide: "memahami alur kerja KSKK", dashboard: "melihat ringkasan kinerja",
  data: "mengisi atau memperbarui data", upload: "mengunggah dokumen", formats: "mengetahui format berkas",
  failure: "mengatasi unggahan yang gagal", revision: "memperbaiki dokumen", download: "membuka atau mengunduh berkas",
  submit: "melanjutkan setelah mengunggah", locked: "membuka tahapan yang terkunci", uploads: "melihat unggahan PD",
  review: "memeriksa dokumen", scores: "melihat atau mengisi penilaian", progress: "memperbarui progres kegiatan",
  rok: "menyusun ROK dan tonggak capaian", warning: "menangani peringatan dini", procurement: "memantau pengadaan",
  export: "mengunduh atau mencetak laporan", profile: "mengatur profil akun", login: "masuk ke aplikasi",
  password: "mengatur ulang kata sandi", filter: "memilih perangkat daerah",
  approval: "meminta atau memberi persetujuan dokumen", stages: "memahami Tahapan Kegiatan", chart: "membaca grafik pengiriman PD",
  theme: "mengganti mode terang dan malam", notice: "melihat notifikasi", present: "memakai mode presentasi", search: "mencari data",
  refresh: "memuat data terbaru",
};
// Pertanyaan baku untuk ditawarkan saat bot belum yakin.
const questions: Partial<Record<Topic, string>> = {
  menu: "Menu apa saja?", role: "Apa tugas saya?", inbox: "Tugas saya hari ini apa?", calendar: "Cek tenggat dokumen",
  upload: "Cara unggah dokumen", formats: "Format berkas unggah", failure: "Gagal unggah berkas", revision: "Cara revisi dokumen",
  download: "Cara unduh berkas", submit: "Langkah setelah unggah", locked: "Mengapa tahapan terkunci?",
  renstra: "Unggah Renstra PD", renja: "Unggah Renja PD", evidence: "Unggah bukti kegiatan", monev: "Cara mengisi Instrumen Monev",
  report: "Kirim laporan KSKK PD", review: "Cara verifikasi bukti", scores: "Rekap nilai", progress: "Perbarui progres kegiatan",
  rok: "Cara tambah ROK", warning: "Peringatan dini", audit: "Tindak lanjut LHP", procurement: "Tambah paket pengadaan",
  export: "Unduh laporan", password: "Lupa kata sandi", profile: "Menu profil",
  approval: "Cara membuat draf persetujuan", stages: "Titik pantau terdekat", theme: "Cara mengaktifkan mode malam", notice: "Lihat notifikasi",
  present: "Mode presentasi", refresh: "Muat ulang data",
};

function displayCorrection(question: string) {
  const text = question.replace(/\bcara (upload|unggah)\b/gi, "cara mengunggah")
    .replace(/\bdimana\b/gi, "di mana")
    .replace(/\b(renstra|renja|monev|word|excel)\b/gi, (s) => s[0].toUpperCase() + s.slice(1).toLowerCase())
    .replace(/\b(pd|opd|kskk|pdf|pbj|lhp|apip|rpjmd|rkpd|dpa|rka|mb)\b/gi, (s) => s.toUpperCase());
  const mark = /^(bagaimana|gimana|apa|di mana|kenapa|berapa)\b/i.test(text) && !/[?!.]$/.test(text) ? "?" : "";
  return text.charAt(0).toUpperCase() + text.slice(1) + mark;
}

export function answer(original: string, context: HelpContext, previous?: Topic): Reply {
  const { menu, role, href, pending } = context;
  const reviewer = reviewerFor(role);
  const pages = destinations(context);
  // Dimensi yang sedang dibuka, atau yang baru dibahas lewat rekomendasi menu.
  const areaKey = context.planning ? planningKey : [context.menuKey, menuGuide(context)?.item.key, context.previousMenu].find((key) => key?.startsWith("dimensi-"));
  const area = areaKey?.slice(-2) ?? instrumentGroups.find((g) => g.id === context.previousGroup)?.dimension;
  const reading = readQuestion(original, [
    ...[...pages.values()].map((page) => page.path), ...instrumentVocabulary(area),
    ...(context.live ? [dataWords, ...unitVocabulary(context.live)] : []),
  ]);
  const question = reading.text;
  const words = terms(question);
  const has = (...values: string[]) => values.some((word) => words.includes(word));
  const query = words.filter((word) => word !== "menu");
  let topic = classify(query.length ? query : words);
  let planningGroup: string | undefined;
  let purpose: string | undefined;
  if (has("menu", "fitur") && query.every((t) => ["kskk", "aplikasi", "daftar", "tersedia", "disini", "sini", "fitur", "akses", "diakses", "tau", "tahu"].includes(t))) topic = "menu";
  if (has("tugas") && /hari ini/i.test(question)) topic = "inbox";
  if (topic === "about" && has("nilai", "skor", "peringkat")) topic = "scores";
  const reply = (text: string, targets: string[] = [], steps: string[] = [], suggestions: string[] = []): Reply => {
    const links = [...new Set(targets)].flatMap((target) => {
      if (target === guidePath) return [{ href: guidePath, label: "Pedoman teknis (PDF)" }];
      const page = pages.get(target);
      return page ? [{ href: page.href, label: page.label }] : [];
    });
    const correction = question !== original && (topic || targets.some((t) => pages.has(t)))
      ? displayCorrection(question) : undefined;
    const goal = purpose ?? (topic && (subjects[topic]
      ? (reviewer ? "memahami " : has("unggah", "lampirkan", "input") ? "mengunggah " : has("kirim") ? "mengirim " : "memahami ") + subjects[topic] : purposes[topic]));
    return { topic, correction, purpose: goal, planningGroup, text, steps, links, suggestions };
  };
  const unavailable = () => reply(
    "Saya tidak menemukan halaman itu di menu " + roleLabel(role) + ". Coba nama menu lain atau periksa penugasan akun dengan administrator.",
    [], [], ["Menu apa saja?", "Apa tugas saya?"],
  );
  const fixed = question !== original ? displayCorrection(question) : undefined;
  const stageContext: StageContext = {
    role, has: (path) => pages.has(path), today: context.live?.today ?? todayWita(), live: context.live, previousCode: context.previousCode ?? context.phase,
  };
  const stageReply = (general: boolean): Reply | undefined => {
    const found = stageAnswer(original, question, stageContext, general);
    return found && { ...found, steps: found.steps ?? [], topic: undefined, correction: fixed };
  };
  const coded = stageReply(false);
  if (coded) return coded;
  const guide = context.planning ? planningGuide(context) : undefined;
  const named = pageAnswer(question, { live: context.live, menu, role, href, menuKey: context.previousMenu ?? (context.planning ? planningKey : context.menuKey), previousPage: context.previousPage });
  if (named) {
    topic = named.page ? pageTopic(named.page) : undefined;
    planningGroup = instrumentGroups.find((g) => g.href === named.page)?.id;
    purpose = named.purpose;
    const { text, steps, suggestions, facts } = named;
    return { ...reply(text, [], steps, suggestions), facts, links: named.links, menu: named.menu, page: named.page, correction: fixed };
  }
  const data = context.live && dataAnswer(question, context.live, { has: (path) => pages.has(path), label: (path) => pages.get(path)?.label });
  if (data) return { ...data, steps: data.steps ?? [], suggestions: data.suggestions ?? [], topic: undefined, correction: fixed };
  const staged = stageReply(true);
  if (staged) return staged;
  const visibleGroups = instrumentGroups.filter((g) => g.dimension === area && pages.has(g.href));
  const specific = instrumentAnswer(question, visibleGroups, {
    ...context, dimension: area,
    previousGroup: context.previousGroup ?? instrumentGroups.find((g) => g.href === href)?.id
      ?? (guide ? planningGroups.find((g) => g.keyword === previous)?.id : undefined)
      ?? (href === planningDocumentsHref ? "D01.04" : href === sectorHref ? "D01.06" : undefined),
  });
  if (specific) {
    const { group } = specific;
    const readable = !group || pages.has(group.href);
    topic = group && readable ? pageTopic(group.href) ?? "monev" : undefined;
    purpose = specific.purpose;
    planningGroup = group?.id;
    const response = reply(specific.text + (readable ? "" : "\nHalaman " + group.title + " tidak ada di menu akun Anda. Keterangan ini hanya untuk informasi."),
      group ? [group.href, ...(documentPages[group.keyword] ? [documentPages[group.keyword]] : [])] : [], specific.steps, specific.suggestions);
    return { ...response, correction: fixed, planningStep: specific.step,
      menu: group && readable ? "dimensi-" + group.dimension : undefined };
  }
  const match = findStep(question, pages, context.steps);
  if (match) {
    const { step, master, href: target, group } = match;
    purpose = (has("unggah", "lampirkan") && !reviewer ? "mengunggah bukti langkah " : "melihat rincian langkah ") + step.id;
    planningGroup = group.id;
    const stages = recordedIn[step.id];
    const requiresPdf = stages?.some((id) => pdfOnly({ id }));
    topic = requiresPdf ? "renja" : target === renstraGroup ? "renstra" : "monev";
    const action = master
      ? stageRoleLabels[master.author] + " mencatat dan " + stageRoleLabels[master.approver] + " memeriksa."
      : handledAt[step.id] ? "Pilih Buka halaman untuk melihat dokumen sumber."
      : partOfStage[step.id] ? "Pilih Buka tahapan untuk melihat dokumen sumber."
      : requiresPdf ? "Siapkan PDF maksimal 10 MB." : stages ? "Gunakan kolom Unggah dokumen pada baris langkah ini." : "";
    const instructions = !reviewer && has("unggah", "lampirkan")
      ? master ? recordSteps : stages ? uploadSteps : []
      : [];
    return reply(
      [group.title + " · " + step.id, step.name, "Bukti · " + (step.evidence || "Perlu konfirmasi"),
        "Batas waktu · " + (step.deadline || "Perlu konfirmasi"), "Target · " + (step.target || "Perlu konfirmasi"), action]
        .filter(Boolean).join("\n"),
      [target, handledAt[step.id]], instructions, [reviewer ? "Cara verifikasi bukti" : requiresPdf ? "Unggah Renja" : "Cara unggah bukti Monev"],
    );
  }
  if (/\bD\d{2}\.\d{2}\.\d{2}\b/i.test(question)) return unavailable();

  // Jangan menebak jika satu-satunya petunjuk berasal dari ejaan yang diperbaiki
  // sementara kata lain tidak dikenal, misalnya “harga beras” menjadi “harga berkas”.
  const guessed = reading.fixed.flatMap(terms);
  const strange = reading.unknown.flatMap(terms);
  const offer = (hint: Topic[]) => {
    const suggestions = hint.filter((t) => (t !== "evidence" || pages.has("/monitoring")) && (t !== "report" || pages.has(reportHref)))
      .flatMap((t) => questions[t] ?? []);
    topic = undefined;
    return { ...reply("Saya belum yakin dengan maksud pertanyaan ini. Apakah salah satu di bawah ini yang Anda cari? Jika bukan, tulis nama menu atau dokumennya.",
      [], [], suggestions), correction: undefined, purpose: undefined };
  };
  if (guessed.length && strange.length && words.every((word) => guessed.includes(word) || strange.includes(word))) {
    const hints = [...new Set([...(topic ? [topic] : []), ...nearestTopics(guessed)])].filter((t) => questions[t]).slice(0, 3);
    if (hints.length) return offer(hints);
  }

  const dimension = question.match(/\b(?:dimensi\s*|d)0?([1-9])\b/i);
  const dimensionMenu = dimension && menu.flatMap((s) => s.items).find((i) => i.key === "dimensi-0" + dimension[1]);
  if (dimension && !dimensionMenu) return unavailable();
  const current = /\b(menu|halaman) ini\b/i.test(question) && (!guide || guide.pages.some((p) => p.href === href))
    ? pages.get(href) : undefined;
  const matches = (name: string) => {
    const tokens = terms(name);
    if (tokens.length === 1 && ["pd", "kegiatan", "program"].includes(tokens[0])) return query.length === 1 && query[0] === tokens[0];
    return tokens.length && tokens.every((t) => query.includes(t));
  };
  const candidates = [...pages.values()].filter((p) => matches(p.label))
    .sort((a, b) => b.label.length - a.label.length);
  const found = current ?? candidates.at(0);
  const group = dimensionMenu || menu.flatMap((s) => s.items).find((i) => matches(i.label));
  const instruments = [...pages.keys()].filter((path) => path.startsWith("/monev/"));
  const subjectGroup = has("pbj", "pengadaan") ? "/monev/pbj/" : has("renja") ? renjaGroup
    : has("rka", "dpa", "kua", "ppas", "rapbd") ? "/monev/penganggaran/kua-ppas" : undefined;
  const abbreviation = instruments.find((path) => pages.get(path)?.label.split(/[^A-Za-z]+/)
    .some((part) => part !== "KSKK" && /^[A-Z]{3,}$/.test(part) && has(part.toLowerCase())));
  const instrument = found?.href.startsWith("/monev/") ? found.href
    : subjectGroup ? instruments.find((path) => path.startsWith(subjectGroup))
    : dimensionMenu ? itemPages(dimensionMenu)[0]?.href
    : abbreviation ?? (instruments.includes(href) ? href : undefined);
  const isUpload = has("unggah", "lampirkan") || topic === "upload" || topic === "evidence";
  const isMenu = has("menu") || /\b(di ?mana|letak|halaman|fungsi)\b/i.test(question);
  if (isUpload && (has("ren", "rens") || (has("renja") && has("renstra")))) {
    topic = undefined;
    return reply("Dokumen mana yang ingin Anda unggah? Renja PD dan Renstra PD memiliki tahapan berbeda.",
      [], [], ["Unggah Renja PD", "Unggah Renstra PD"]);
  }
  // “Cara unggah kontrak” setelah membahas Renstra menyebut dokumen baru, bukan lanjutan Renstra.
  const newObject = isUpload && words.some(isUnfamiliar);
  if (guide) {
    const village = has("musdes", "rkpdes", "desa");
    const named = planningGroups.find((g) => has(g.keyword))
      ?? (village && !pages.has(villageHref) ? planningGroups.find((g) => g.id === groupWords.musdes) : undefined);
    const selected = named ?? (newObject ? undefined : guide.groups.find((g) => g.id === context.previousGroup || g.keyword === previous)
      ?? guide.groups.find((g) => g.href === href || (href === planningDocumentsHref && g.keyword === "renja")
        || (href === sectorHref && g.keyword === "sektoral")));
    if (named && !pages.has(named.href) && !has("renstra", "renja")) {
      if (!isUpload) return unavailable();
      const subject = village ? "dokumen desa" : named.short;
      purpose = "mengunggah " + subject;
      return reply("Akun " + roleLabel(role) + " tidak mengunggah " + subject + ". Lihat penanggung jawabnya, atau hubungi administrator jika penugasan akun Anda keliru.",
        [], [], ["Siapa penanggung jawab " + (village ? "Musdes" : named.short) + "?", "Tahapan " + named.short]);
    }
    if (has("renstra") && has("renja") && !isMenu) {
      return reply(groupDescriptions["D01.02"] + " " + groupDescriptions["D01.04"],
        [renstraHref, planningDocumentsHref, renstraGroup, renjaGroup]);
    }
    planningGroup = selected?.id;
    const overview = !named && (!found || current) && (topic === "menu" || has("mulai", "perencanaan")
      || /(?:menu|halaman) ini|di sini|dari mana/i.test(question));
    if (overview && !isUpload) {
      topic = "menu";
      planningGroup = undefined;
      return reply(guide.title + " memuat tahapan, bukti, dan tenggat dokumen perencanaan. Pilih salah satu halaman yang tersedia untuk akun Anda.",
        guide.pages.map((p) => p.href), [], guide.suggestions.slice(1));
    }
    if (!named && isUpload && !reviewer && !has("gagal", "ditolak", "tidak", "ukuran", "format", "kegiatan", "laporan", "lhp", "desa", "musdes", "rkpdes", "pengadaan")
      && !selected && (!found || current)) {
      return reply("Dokumen perencanaan apa yang ingin Anda unggah? Pilih salah satu atau tulis nama dokumennya.",
        [], [], guide.groups.map((g) => "Unggah " + g.short));
    }
    if (selected && (named || isUpload) && (!isMenu || isUpload)) {
      purpose = (isUpload && !reviewer ? "mengunggah " : isUpload ? "memeriksa " : "memahami ") + selected.short;
    }
    if (selected && (named || isUpload) && (!isMenu || isUpload) && !has("gagal", "format", "ukuran", "terkunci", "tidak", "kegiatan", "laporan", "lhp")) {
      const text = groupDescriptions[selected.id];
      if (reviewer && isUpload)
        return reply("Anda memeriksa bukti " + selected.short + ". Penyusun yang mengunggah berkasnya.", [selected.href, uploadsHref], reviewerSteps);
      if (named && !isUpload && /\b(apa itu|pengertian|jelaskan)\b/i.test(question)) {
        return reply(text, [named.href], [], ["Tahapan " + named.short, "Bukti " + named.short]);
      }
      if (selected.keyword === "sektoral" || selected.keyword === "rpjmd") {
        const sector = selected.keyword === "sektoral";
        const target = sector ? sectorHref : renstraHref;
        topic = "monev";
        if (!reviewer && pages.has(target) && (isUpload || has("isi", "input", "buat"))) {
          return reply(text, [target, selected.href], [
            sector ? "Buka Dokumen Data Sektoral. Pilih tahun dan PD, lalu siapkan indikator, variabel, format, jadwal, dan penanggung jawab."
              : "Buka Dokumen RPJMD & Renstra. Pilih periode KDH dan tahap RPJMD yang menjadi tugas Anda.",
            ...uploadSteps,
          ]);
        }
        return reply(text, [selected.href, target], [], ["Tahapan " + selected.short, "Bukti " + selected.short]);
      }
      if (selected.keyword === "rkpd" || selected.keyword === "pokir") {
        topic = "monev";
        return reply(text + " Buka " + selected.title + " untuk melihat bukti dan batas waktu.",
          [selected.href], isUpload ? monevSteps : [], ["Tahapan " + selected.short, "Tenggat " + selected.short]);
      }
    }
  }
  if (found && isMenu && !has("unggah", "lampirkan", "gagal", "tambah", "kirim")) {
    topic = pageTopic(found.href);
    purpose = "menemukan halaman " + found.label;
    const sameName = candidates.filter((page) => page.label === found.label);
    if (sameName.length > 1) {
      return { ...reply("Ada beberapa halaman bernama " + found.label + ". Pilih jalur menu yang sesuai."),
        links: sameName.map((page) => ({ label: page.path, href: page.href })) };
    }
    return reply(describe(found, role), [found.href], [], ["Menu apa saja?"]);
  }
  if (group && (dimension || !found) && !isUpload && !has("gagal", "tidak")) {
    const items = itemPages(group);
    return reply(group.label + "\n" + items.map((p) => p.label).join(" · "), items.slice(0, 4).map((p) => p.href));
  }

  // Detail seperti “berapa MB?” tetap mengikuti jenis berkas yang baru dibahas.
  let subject = newObject && !current ? undefined : !current && previous && fileTopics.has(previous) ? previous
    : !guide || guide.pages.some((p) => p.href === href) ? pageTopic(href) : undefined;
  if (has("renja")) subject = "renja";
  else if (has("renstra")) subject = "renstra";
  else if (has("laporan")) subject = "report";
  else if (has("monev", "instrumen")) subject = "monev";
  else if (has("lhp", "apip")) subject = "audit";
  else if (has("kegiatan")) subject = "evidence";
  if (newObject && !current && !subject && !group && !abbreviation && !subjectGroup && !found?.href.startsWith("/monev/")
    && (!topic || vagueTopics.includes(topic)) && !/\b(kenapa|mengapa)\b/i.test(question) && !has("gagal", "tidak", "format", "ukuran")) {
    if (!found) return offer(["upload", "evidence", "report"]);
    purpose = "mengunggah berkas di halaman " + found.label;
    return reply(describe(found, role), [found.href], [], ["Format berkas unggah"]);
  }
  const fileRule = subject === "renja" ? renjaFormat : subject === "renstra" ? renstraFormat : subject === "report" ? reportFormat : formats;
  if (isUpload && has("renstra") && !has("monev", "instrumen")) topic = "renstra";
  if (has("terkunci", "prasyarat")) topic = "locked";
  if (has("format", "ukuran", "mb", "jenis", "wajib", "word", "docx", "xlsx", "excel") && has("berkas", "unggah", "pdf", "dokumen", "mb", "renja", "renstra")) topic = "formats";
  if (isUpload && (has("gagal", "ditolak", "error") || (has("tidak", "belum") && /\b(bisa|dapat|muncul)\b/i.test(question)))) topic = "failure";
  // “Kenapa … unggah” biasanya menanyakan kendala, walau kata “gagal” tidak terbaca.
  if (isUpload && /\b(kenapa|mengapa)\b/i.test(question) && !has("wajib", "terkunci") && !/\b(harus|perlu)\b/i.test(question)) topic = "failure";
  if (has("hapus", "revisi") && (!topic || topic === "upload" || fileTopics.has(topic))) topic = "revision";
  if (has("verifikasi", "kembalikan") && (reviewer || topic === "uploads")) topic = "review";
  if (isUpload && (!topic || vagueTopics.includes(topic))) {
    if (current && pageTopic(href)) topic = pageTopic(href);
    else if (subject === "audit" && has("lhp", "apip") && !reviewer) topic = "audit";
    else if ((subjectGroup && !has("renja")) || abbreviation || found?.href.startsWith("/monev/") || dimensionMenu) topic = "monev";
    else if (subject && (topic === "upload" || has("monev", "instrumen", "lhp", "renja", "laporan"))) topic = subject;
    else if (topic !== "evidence") topic = "upload";
  }
  if (reviewer && ["upload", "evidence", "uploads", "review", "monev"].includes(topic ?? "")) {
    purpose = "memeriksa unggahan PD";
    return reply("Sebagai " + roleLabel(role) + ", Anda memeriksa unggahan pada dimensi ini. Berkas diperbaiki oleh penyusun.",
      [uploadsHref, "/kotak-masuk", recapHref], reviewerSteps);
  }

  switch (topic) {
    case "welcome":
      return reply("Halo! Saya bisa membantu mencari menu, menjelaskan alur kerja, dan memandu unggah berkas di KSKK.", [], [],
        ["Menu apa saja?", "Apa tugas saya?", reviewer ? "Cara verifikasi bukti" : "Cara unggah dokumen"]);
    case "about":
      return reply("KSKK adalah Kebijakan Strategis Kecepatan dan Ketepatan. Command Center membantu memantau tahapan kerja, bukti, tenggat, dan kinerja perangkat daerah.", ["/alur-kerja", guidePath]);
    case "menu":
      return reply("Menu " + roleLabel(role) + "\n" + menu.map((s) =>
        s.label + " — " + s.items.map((item) => item.label).join(", ")).join("\n") +
        "\nKetik nama halaman di Cari menu. Di ponsel, tekan Menu terlebih dahulu.",
        reviewer ? [uploadsHref, "/kotak-masuk", recapHref] : ["/kotak-masuk", "/alur-kerja", "/kalender"],
        [], menu.flatMap((s) => s.items.map((item) => "Menu " + item.label)));
    case "role":
      return reply(roleLabel(role) + "\n" + responsibilities[role], ["/kotak-masuk", uploadsHref]);
    case "duties":
      return reply("Operator menyiapkan Rancangan Awal Renja PD, mengisi progres dan mengunggah bukti. Kepala PD menetapkan SK Tim dan Rancangan Awal, mengunggah Rancangan Akhir serta mengirim Laporan KSKK PD.", [planningDocumentsHref, reportHref]);
    case "inbox":
      return reply("Kotak Masuk memuat tugas yang menunggu tindakan Anda. Saat ini ada " + pending +
        " tindakan sesuai filter aktif. Buka salah satu baris untuk melihat dokumen dan tindakan yang tersedia.", ["/kotak-masuk"]);
    case "calendar":
      return reviewer ? reply("Buka kelompok instrumen dan periksa kolom Batas waktu. Klik nama langkah untuk melihat rincian.", [instrument ?? instruments[0]])
        : reply("Di Kalender KSKK, pilih tahun kerja dan PD bila tersedia. Buka tahapan untuk melihat tenggat, status dan penanggung jawab.", ["/kalender"]);
    case "guide":
      return reply("Alur KSKK mencakup perencanaan, penganggaran, pelaksanaan, Monev, evaluasi, dan pelaporan. Pedoman teknis menjelaskan urutan dan penanggung jawab tiap tahap.", ["/alur-kerja", guidePath]);
    case "dashboard":
      if (reviewer || role === "Pimpinan Daerah")
        return reply(aboutPage("/dashboard", role)! + " Pilih Tinjau untuk membuka dokumen.", ["/dashboard", "/kotak-masuk"]);
      return pages.has("/dashboard") ? reply("Dasbor merangkum tindakan yang menunggu dan kinerja sesuai peran Anda. Klik kartu angka untuk melihat rinciannya.", ["/dashboard", "/kotak-masuk"]) : unavailable();
    case "data":
      return reply("Pilih menu sesuai jenis data dan cek PD serta periode. Pada tabel yang menyediakan Tambah / Perbarui, isi kolom wajib lalu simpan. Untuk Instrumen Monev, gunakan tombol pada baris langkah.", [], [], ["Menu apa saja?", ...(instruments.length ? ["Cara mengisi Instrumen Monev"] : [])]);
    case "formats":
      purpose = purposes.formats + (subject ? " " + subjects[subject] : "");
      topic = subject;
      return reply(fileRule === formats ? formats + " Dokumen alur Renja wajib PDF." : fileRule);
    case "failure":
      purpose = purposes.failure + (subject ? " untuk " + subjects[subject] : "");
      topic = subject;
      return reply("Periksa berkas dan hak unggah Anda.", [], [
        fileRule, "Jika tombol tidak muncul, cek PD, peran penyusun, status dokumen dan prasyarat tahapan.",
        ...(subject === "renstra" ? [renstraPeriod] : []),
        "Periksa koneksi. Jika draf atau catatan sudah tersimpan, buka kembali dan unggah berkas dari sana agar tidak membuat duplikat.",
      ]);
    case "revision":
      return reply("Buka kembali dokumen dan baca catatan perbaikan. Dokumen yang sudah ditetapkan terkunci.", ["/kotak-masuk"], [
        "Jika masih memilih berkas, tekan Ganti berkas. Jika sudah tersimpan, pastikan salinan pengganti siap sebelum menghapus berkas lama.",
        "Unggah versi yang benar. Ajukan kembali dokumen revisi atau tekan Laporkan kembali untuk catatan Monev yang dikembalikan.",
      ]);
    case "download":
    case "uploads":
      return reply("Buka dokumen atau catatan asal. Di daftar berkas, tekan Buka untuk melihat atau Unduh untuk menyimpan salinan. Berkas hanya terlihat sesuai akses akun.", ["/kotak-masuk"]);
    case "submit":
      return reply(subject === "monev" ? "Setelah Simpan catatan, pastikan bukti muncul. Pemeriksa dapat memverifikasi setelah bukti tersedia."
        : "Setelah unggah, pastikan nama berkas muncul. Pada draf, tekan tombol pengajuan atau penetapan sesuai peran lalu konfirmasi. Jika sudah diajukan, tunggu pemeriksaan.", ["/kotak-masuk"]);
    case "locked":
      if (subject === "renstra") return reply("Buka langkah Renstra PD yang terkunci dan periksa prasyaratnya. Pastikan tahap sebelumnya sudah ditetapkan. " + renstraPeriod, [renstraHref, renstraGroup]);
      return reply("Klik langkah yang terkunci untuk melihat prasyaratnya. Pastikan langkah sebelumnya sudah ditetapkan, tahun kerja benar dan PD sesuai. Jika prasyarat sudah lengkap, minta administrator memeriksa penugasan dan jadwal.", ["/kalender", "/kotak-masuk"]);
    case "renstra":
      if (reviewer) return reviewer.code === "D01"
        ? reply("Anda memeriksa bukti Renstra PD di dimensi Perencanaan dan Data. Penyusun PD yang mengunggah berkasnya.", [renstraGroup, uploadsHref], reviewerSteps)
        : unavailable();
      if (!pages.has(renstraHref)) return unavailable();
      return reply("Buka Perencanaan dan Data → Dokumen RPJMD & Renstra.", [renstraHref, renstraGroup], [
        "Periksa periode KDH dan perangkat daerah. Di bagian Renstra PD, pilih tahap yang menjadi tugas Anda.",
        "Tekan Unggah dokumen, lalu Pilih berkas. Ukuran maksimal 10 MB.",
        "Periksa nama berkas, tekan Unggah dokumen, lalu periksa draf sebelum mengajukan atau menetapkan.",
      ], ["Format berkas Renstra", "Renstra gagal diunggah"]);
    case "renja":
      if (reviewer) return reviewer.code === "D01" ? reply("Periksa bukti Renja pada dimensi Perencanaan dan Data. " + renjaFormat, [uploadsHref, instrument ?? instruments[0]]) : unavailable();
      if (!pages.has(planningDocumentsHref)) return unavailable();
      return reply("Perencanaan dan Data → Dokumen Perencanaan. Siapkan PDF maksimal 10 MB.", [planningDocumentsHref, "/kotak-masuk"], [
        role === "Operator OPD" || role === "Tim Penyusun Renja"
          ? "Pilih Rancangan Awal Renja PD setelah Kepala PD menetapkan SK Tim Penyusun."
          : "Cek tahun dan PD, lalu pilih langkah yang menjadi tugas Anda.",
        ...uploadSteps,
      ], ["Mengapa tahapan terkunci?", "Bagaimana jika gagal unggah?"]);
    case "upload":
      return reply("Untuk dokumen tahapan, buka tugas di Kotak Masuk atau cari tahapannya di Kalender KSKK. " + formats + " Alur Renja wajib PDF.",
        ["/kotak-masuk", "/kalender"], uploadSteps, [
          ...(pages.has(planningDocumentsHref) ? ["Unggah Renja"] : []), ...(pages.has("/monitoring") ? ["Unggah bukti kegiatan"] : []), ...(instruments.length ? ["Unggah bukti Monev"] : [])]);
    case "evidence":
      if (!pages.has("/monitoring")) return unavailable();
      return reply("Untuk bukti dukung kegiatan, buka Pemantauan Kegiatan.", ["/monitoring"], [
        "Cari kegiatan, tekan Detail lalu buka tab Bukti Dukung.",
        "Tekan Pilih berkas atau seret berkas ke kotak Unggah Bukti Dukung. " + formats,
        "Tunggu hingga nama berkas muncul. Tekan Buka untuk memeriksa atau Tambah berkas lain untuk melengkapi.",
      ], [...(instruments.length ? ["Unggah bukti Monev"] : []), "Gagal unggah"]);
    case "monev":
      if (!instruments.length || (subjectGroup && !instrument)) return unavailable();
      return reply("Instrumen Monev memuat langkah kerja dan bukti yang diperlukan. Ikuti tombol yang muncul di kolom Unggah dokumen.",
        instrument ? [instrument] : [], monevSteps, ["Format berkas", "Cara revisi"]);
    case "report":
      if (!pages.has(reportHref)) return unavailable();
      return reply("Buka Evaluasi & Penghargaan → Laporan KSKK PD. Operator menyiapkan draf dan Kepala PD mengirim laporan.", [reportHref], [
        "Pilih periode. Klik Susun laporan atau Buka pada draf yang sudah ada.",
        "Isi catatan dan tekan Simpan catatan. Pada Salinan digital laporan, pilih berkas. " + reportFormat,
        "Setelah diperiksa, Kepala PD menekan Kirim ke Pemeriksa Pelaporan.",
      ]);
    case "review":
      return reply("Buka Kotak Masuk dan pilih dokumen yang menunggu Anda. Periksa berkas serta tanggalnya. Sesuai kewenangan, verifikasi, tetapkan atau kembalikan dengan catatan perbaikan.", ["/kotak-masuk"]);
    case "scores":
      if (!pages.has(recapHref)) return unavailable();
      return reply("Pilih tahun kerja dan unit pada rekap, lalu buka dimensi untuk melihat nilai kecepatan dan ketepatan. Belum Dinilai berbeda dari nilai nol. " +
        (reviewer || role === "Admin KSKK" ? "Periksa bukti, isi nilai dan catatan yang diminta, lalu tekan Simpan penilaian." : "Penilaian dilakukan oleh pemeriksa dimensi atau administrator."), [recapHref]);
    case "progress":
      if (!pages.has("/monitoring")) return unavailable();
      return reply("Buka Pemantauan Kegiatan → Detail → Perbarui Progres. Isi persentase realisasi fisik dan keuangan, tambahkan catatan, lalu tekan Simpan Progres.", ["/monitoring"], [], ["Cara unggah bukti kegiatan"]);
    case "rok":
      if (!pages.has("/perencanaan")) return unavailable();
      return reply("Buka ROK & Tonggak Capaian. Tekan Tambah ROK setelah Renja PD ditetapkan. Untuk menambah tonggak, buka Detail → Tonggak Capaian → Tambah tonggak. Total bobot maksimal 100%.", ["/perencanaan", planningDocumentsHref]);
    case "warning":
      if (!pages.has("/early-warning")) return unavailable();
      return reply("Peringatan Dini (EWS) menunjukkan risiko keterlambatan dan deviasi. Buka Detail pada peringatan, lengkapi tindakan korektif lalu simpan. Administrator memeriksa dan menutup peringatan.", ["/early-warning"]);
    case "audit":
      if (!pages.has("/apip")) return unavailable();
      return reply("Di APIP & LHP, cari temuan dan pilih Detail. Periksa rekomendasi, unggah bukti dukung lalu isi tindak lanjut dan status sesuai kewenangan. Inspektorat atau administrator menyatakan temuan selesai.", ["/apip"]);
    case "village":
      if (!pages.has(villageHref)) return unavailable();
      return reply("Di Musdes & APBDes, klik kotak pada baris desa dan langkahnya. PD pembina mengisi tanggal dan nomor dokumen, memilih berkas, lalu menekan Simpan laporan. Kepala PD memverifikasi setelah bukti lengkap.", [villageHref]);
    case "procurement":
      if (!pages.has("/pengadaan")) return unavailable();
      return reply("Buka Pengadaan / PBJ untuk memantau paket sampai serah terima. Tekan Tambah paket, pilih ROK terkait, lengkapi data paket lalu simpan.", ["/pengadaan"]);
    case "export":
      return reviewer ? reply("Buka Penilaian dimensi, pilih unit dan tahun, lalu gunakan unduhan CSV untuk dimensi Anda.", [recapHref])
        : pages.has("/laporan") ? reply("Di Laporan, pilih tahun dan filter yang diperlukan. Pilih Pratinjau untuk memeriksa hasil, lalu Ekspor Excel (CSV) atau Cetak untuk PDF.", ["/laporan"]) : unavailable();
    case "profile":
      return reply("Tekan avatar kanan atas untuk membuka menu akun. " +
        (reviewer ? "" : "Gunakan Profil & Pengaturan untuk mengubah nama. ") + "Pilih Keluar untuk mengakhiri sesi. Ganti akun demo hanya ada di lingkungan demo.");
    case "login":
      return reply("Di halaman masuk, isi email dan kata sandi, lalu tekan Masuk. Jika Login cepat tersedia, pilih akun tes dari daftar dan tekan Masuk. Jangan bagikan kata sandi di chat.");
    case "password":
      return reply("Hubungi administrator KSKK untuk bantuan pengaturan ulang kata sandi. Jangan menuliskan kata sandi di percakapan ini.");
    case "approval": {
      if (!pages.has(draftsHref)) return unavailable();
      if (/\b(siapa|pejabat|urutan)\b/i.test(question)) return reply(
        "Draf dapat dimintakan persetujuan kepada " + draftApprovers.map((code) => stageRoleLabels[code]).join(", ") + ". Kepala PD hanya untuk draf dari Operator PD. Jika pejabatnya lebih dari satu, persetujuan berjalan berurutan sampai yang tertinggi.",
        [draftsHref], [], [...(canDraft({ id: "", name: "", role, opdId: null, active: true }) ? ["Cara membuat draf persetujuan"] : []), ...(context.live ? [dataQuestion(pages.get(draftsHref)!.label)] : [])]);
      if (has("dikembalikan", "kembali", "revisi", "ditolak")) return reply("Draf yang dikembalikan dapat diperbaiki dan diajukan lagi oleh pengusulnya.", [draftsHref], [
        "Buka Draf Persetujuan Dokumen dan saring status Dikembalikan.", "Tekan Buka, lalu baca catatan pengembalian.", "Perbaiki isian atau ganti berkasnya, lalu tekan Ajukan persetujuan. Urutan persetujuan dimulai lagi.",
      ], ["Siapa yang menyetujui draf?"]);
      const decides = ["Pimpinan Daerah", "Sekretaris Daerah", "Kepala OPD", "Bappeda", "BPKAD/TAPD", "Inspektorat/APIP"].includes(role);
      if (role === "Pimpinan Daerah" || (decides && /\b(tinjau|menyetujui|setujui|memutuskan)\b/i.test(question))) return reply("Dokumen yang menunggu keputusan Anda tampil paling atas.", [draftsHref, "/kotak-masuk"], [
        "Tekan Tinjau pada dokumen yang menunggu Anda.", "Buka berkas dan periksa isinya.", "Tekan Setujui, atau tulis alasan lalu tekan Kembalikan.",
      ], [...(context.live ? ["Dokumen menunggu persetujuan saya"] : []), "Siapa yang menyetujui draf?"]);
      return reply("Gunakan Draf Persetujuan Dokumen untuk meminta persetujuan Bupati, Sekda, atau pejabat lain atas dokumen di luar tahapan resmi.", [draftsHref], [
        "Tekan Buat draf, lalu isi judul dan keterangan.", "Pilih pejabat yang menyetujui dan pilih berkasnya. Ukurannya maksimal 10 MB.",
        "Tekan Ajukan persetujuan. Simpan draf jika belum siap diajukan.", "Pantau gilirannya pada kolom alur persetujuan di halaman yang sama.",
      ], ["Siapa yang menyetujui draf?", "Draf dikembalikan"]);
    }
    case "stages":
      return reply("Tahapan Kegiatan memuat siklus APBD: P1–P6 untuk perencanaan dan L1–L6 untuk pelaksanaan.", ["/tahapan-perencanaan", "/tahapan-pelaksanaan"], [], ["Apa saja Tahapan Perencanaan?", "Apa saja Tahapan Pelaksanaan?", "Titik pantau terdekat"]);
    case "chart":
      if (!reviewer && role !== "Pimpinan Daerah") return reply("Grafik pengiriman data dan dokumen per PD ada di dasbor Bupati dan pemeriksa. Di akun Anda, lihat jumlah kiriman tiap tahap di Tahapan Kegiatan.", ["/tahapan-perencanaan", "/tahapan-pelaksanaan"]);
      return reply("Di Dasbor, lingkaran menunjukkan PD yang sudah dan belum mengirim data. Batang Dokumen terkirim per PD menunjukkan berapa dokumen P1–P6 dan L1–L6 yang sudah dikirim tiap PD. Pilih satu batang untuk melihat rinciannya. Draf belum dihitung.",
        ["/dashboard"], [], context.live ? ["PD mana yang belum mengirim?"] : []);
    case "theme":
      return reply("Tekan ikon bulan di kanan atas untuk mengaktifkan mode malam, atau ikon matahari untuk kembali ke mode terang. Pilihan tersimpan di peramban ini.");
    case "notice":
      return reviewer ? reply("Akun pemeriksa memakai Kotak Masuk sebagai pengganti notifikasi. Jumlah di kanan atas menunjukkan bukti yang menunggu Anda.", ["/kotak-masuk"])
        : reply("Tekan ikon lonceng di kanan atas untuk membuka Pusat Notifikasi. Titik pada lonceng berarti ada yang belum dibaca. Tekan Tandai semua dibaca untuk membersihkannya.", ["/kotak-masuk"]);
    case "present":
      return reply("Tekan avatar di kanan atas, lalu pilih Mode presentasi. Menu samping diciutkan agar halaman lebih lapang. Pilih Keluar mode presentasi di menu yang sama untuk mengakhirinya.");
    case "search":
      return reply("Ketik nama halaman di Cari menu pada menu samping." + (reviewer ? "" : " Untuk mencari PD, kegiatan, peringatan, atau paket, tekan Ctrl K atau gunakan Cari data di kanan atas, lalu ketik minimal dua huruf."));
    case "refresh":
      return reply("Data dari akun lain dimuat otomatis. Jika belum berubah, tekan avatar di kanan atas lalu pilih Muat ulang data. Periksa juga koneksi, tahun kerja, dan saringan PD.");
    case "filter":
      return reply(["Kepala OPD", "Operator OPD", "Tim Penyusun Renja"].includes(role)
        ? "Filter PD dikunci ke perangkat daerah akun Anda. Hubungi administrator jika penugasannya keliru."
        : "Pada halaman yang menyediakan filter Perangkat Daerah, pilih nama PD atau Semua PD. Pilihan ini mengikuti akun selama sesi di tab yang sama.");
  }

  if (found) return reply(describe(found, role), [found.href]);
  if (abbreviation) return reply(describe(pages.get(abbreviation)!, role), [abbreviation]);
  if (isMenu) return unavailable();
  if (guide) return reply("Sebutkan nama dokumen atau kode langkah yang ingin dibahas di " + guide.title + ".", [], [], guide.suggestions);
  const hints = nearestTopics(words).filter((t) => questions[t]);
  if (hints.length) return offer(hints);
  return reply("Saya belum mengenali pertanyaan itu. Sebutkan nama menu, dokumen, atau kode langkah KSKK yang ingin dibahas.", [guidePath], [],
    ["Menu apa saja?", reviewer ? "Cara periksa bukti" : "Cara unggah dokumen"]);
}
