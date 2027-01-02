// Jawaban Tahapan Kegiatan: tahap P1–P6 dan L1–L6 beserta titik pantaunya. Isinya dibaca dari siklus APBD,
// sehingga perubahan tanggal, bukti, atau pemeriksa langsung ikut terbaca.
import { apbdChecks, apbdHref, apbdInstrumentHref, apbdPhases, type ApbdCheck } from "@/lib/kskk/apbd";
import { terms } from "@/lib/kskk/chatbot-model";
import { findGroup } from "@/lib/kskk/monev-catalog";
import { reviewerFor } from "@/lib/kskk/reviewers";
import type { Role } from "@/lib/supabase/types";
import { checkDay, deliveryOf, monthOf, months, visibleChecks, type Fact, type Live } from "./chatbot-data";
import { namesGroup, plain } from "./chatbot-instrument";
import type { Page } from "./menu";

type Phase = (typeof apbdPhases)[number];
export const stagePages = ["/tahapan-perencanaan", "/tahapan-pelaksanaan"];
const pageOf = (code: string) => stagePages[code.startsWith("P") ? 0 : 1];
const pageName = (code: string) => code.startsWith("P") ? "Tahapan Perencanaan" : "Tahapan Pelaksanaan";

export type StageContext = {
  role: Role;
  has: (href: string) => boolean;
  today: string;
  /** Tahap atau titik yang sedang dibuka atau baru dibahas. */
  previousCode?: string;
  live?: Live;
};
export type StageReply = {
  purpose: string; text: string; facts?: Fact[]; steps?: string[]; links: Page[]; suggestions: string[]; code?: string; page?: string;
};

const fullDate = ({ date }: Pick<ApbdCheck, "date">) => date.replace(/\p{L}+$/u, (m) => months[monthOf(m)]) + " 2027";
const activities = (check: ApbdCheck) => check.activities.join(", ");
const examiners = (check: ApbdCheck) => check.reviewers.map((r) => r.office + " (" + r.title + ")").join(" atau ");

type Aspect = "next" | "previous" | "status" | "who" | "when" | "how" | "evidence" | "target" | "detail";
const aspectWords: [Aspect, string[]][] = ([
  ["next", "setelah sesudah berikutnya selanjutnya"],
  ["previous", "sebelum sebelumnya"],
  ["status", "sudah udah belum blm berapa status statusnya ringkasan terkirim progres"],
  ["who", "siapa siapanya penanggung pelaksana pelaksananya pengawas pengawasnya validator validatornya pemeriksa pemeriksanya pic"],
  ["when", "kapan jadwal jadwalnya tanggal tanggalnya tenggat tenggatnya batas deadline bulan"],
  ["how", "cara caranya bagaimana gimana isi mengisi kirim mengirim mengirimnya unggah mengunggah upload periksa memeriksa"],
  ["evidence", "bukti buktinya berkas berkasnya lampiran dokumen dokumennya syarat syaratnya mov"],
  ["target", "target targetnya indikator indikatornya sasaran sasarannya capaian capaiannya"],
] as const).map(([aspect, words]) => [aspect, words.split(" ")]);
// Kata yang tidak menunjuk dokumen lain, sehingga pertanyaannya masih tentang tahap yang baru dibahas.
const followWords = new Set([...aspectWords.flatMap(([, words]) => words),
  ..."jawab jawabnya waktu waktunya dikirim tahap titik pantau tersebut pd mana".split(" ")].flatMap(terms));
const aspectOf = (text: string) => aspectWords.find(([, words]) => words.some((word) => text.includes(" " + word + " ")))?.[0];

const cards: Record<Exclude<Aspect, "detail" | "previous">, (code: string, context: StageContext) => string | undefined> = {
  evidence: (code) => "Apa bukti " + code + "?",
  who: (code) => "Siapa pemeriksa " + code + "?",
  when: (code) => "Kapan " + code + "?",
  how: (code, { role }) => ["Kepala OPD", "Operator OPD", "Admin KSKK"].includes(role) ? "Cara mengirim bukti " + code : reviewerFor(role) ? "Cara memeriksa bukti " + code : undefined,
  status: (code, { live, role }) => !live || role === "Tim Penyusun Renja" ? undefined
    : ["Kepala OPD", "Operator OPD"].includes(role) ? "Status pengiriman " + code : "PD mana yang belum mengirim " + code + "?",
  next: (code) => "Setelah " + code + " apa?",
  target: (code) => "Apa target " + code + "?",
};
const chips = (code: string, context: StageContext, skip?: Aspect) =>
  (["status", "how", "evidence", "who", "when", "next"] as const).filter((a) => a !== skip).flatMap((a) => cards[a](code, context) ?? []).slice(0, 5);
/** Rekomendasi untuk tahap yang sedang dibuka di halaman Tahapan Kegiatan. */
export const stageQuestions = (code: string, context: StageContext) => ["Apa itu " + code + "?", ...chips(code, context, "next"), "Titik pantau terdekat"];

/** Pemeriksa membuka titik pantau dari langkah instrumen dimensinya; peran lain dari halaman Tahapan Kegiatan. */
function linksFor(target: Phase | ApbdCheck, { role, has, live }: StageContext): Page[] {
  const check = "checks" in target ? undefined : target;
  const code = check?.code ?? (target as Phase).id;
  if (has(pageOf(code))) return [{ href: apbdHref(code, live?.unit ?? "").replace(check ? "" : /#.*$/, ""), label: code + " · " + pageName(code) }];
  const reviewer = reviewerFor(role);
  if (!reviewer) return [];
  const own = (check ? [check] : (target as Phase).checks).flatMap((c) => c.steps.filter((s) => s.startsWith(reviewer.code + ".")).map((step) => ({ code: c.code, step })));
  return own.slice(0, 3).map(({ code: point, step }) => ({ href: apbdInstrumentHref(point, step, ""), label: point + " di " + findGroup(step.slice(0, 6))!.group.title }));
}

function howTo(code: string, check: ApbdCheck | undefined, { role }: StageContext) {
  if (reviewerFor(role)) return [
    "Buka Kotak Masuk atau langkah instrumen yang memuat " + code + ".",
    "Tekan Periksa bukti, lalu buka berkas dan cocokkan dengan target titik pantau.",
    "Tekan Verifikasi bukti, atau tulis catatan dan tekan Kembalikan agar PD memperbaikinya.",
  ];
  if (!["Kepala OPD", "Operator OPD", "Admin KSKK"].includes(role)) return;
  return [
    "Buka " + pageName(code) + " dan pilih " + code.split(".")[0] + "." + (role === "Admin KSKK" ? " Pilih satu perangkat daerah lebih dahulu." : ""),
    "Pada titik pantau" + (check ? " " + code : "") + ", tekan Isi subkegiatan. Isi nama, tanggal kegiatan, pemeriksa, serta indikator dan capaian.",
    "Pilih bukti kegiatan" + (check ? ": " + check.evidence : "."),
    "Tekan Kirim bukti. Simpan draf belum dihitung sebagai kiriman.",
    "Jika dikembalikan, baca catatan pemeriksa, tekan Perbaiki, lalu kirim kembali.",
  ];
}

const order = [...apbdPhases.map((p) => p.id)];
const phaseById = new Map(apbdPhases.map((p) => [p.id, p]));

function describe(target: Phase | ApbdCheck, aspect: Aspect, context: StageContext): StageReply {
  const check = "checks" in target ? undefined : target;
  const phase = check?.phase ?? (target as Phase);
  const code = check?.code ?? phase.id;
  const checks: readonly ApbdCheck[] = check ? [check] : (phaseById.get(phase.id)!.checks);
  const name = check ? activities(check) : phase.title;
  const visible = context.has(pageOf(code)) || !!reviewerFor(context.role);
  const base = { links: linksFor(target, context), suggestions: chips(code, context, aspect), code, page: context.has(pageOf(code)) ? pageOf(code) : undefined };
  const title = code + " · " + name;
  const note = visible ? "" : "\nHalaman " + pageName(code) + " tidak ada di menu akun Anda. Keterangan ini hanya untuk informasi.";
  const rows = (value: (c: ApbdCheck) => string) => check ? [] : checks.map((c) => c.code + " — " + value(c));
  const people: Fact[] = [["Pelaksana", phase.executor], ["Pengawas", phase.supervisor], ["Validator", phase.validator]];

  if (aspect === "status" && context.live)
    return { ...base, purpose: "melihat pengiriman " + code, ...deliveryOf(context.live, checks, code, context.live.session.opdId ?? "") };
  if (aspect === "next" || aspect === "previous") {
    const list: (Phase | ApbdCheck)[] = check ? apbdChecks.filter((c) => c.code[0] === code[0]) : order.filter((id) => id[0] === code[0]).map((id) => phaseById.get(id)!);
    const neighbour = list[list.findIndex((x) => ("checks" in x ? x.id : x.code) === code) + (aspect === "next" ? 1 : -1)];
    if (!neighbour) return { ...base, purpose: "melihat urutan tahap", text: title + "\n" + code + " adalah yang " + (aspect === "next" ? "terakhir" : "pertama") + " di " + pageName(code) + "." + note };
    const result = describe(neighbour, "detail", context);
    return { ...result, purpose: "melihat urutan tahap", text: (aspect === "next" ? "Setelah " : "Sebelum ") + code + ":\n" + result.text };
  }
  if (aspect === "how") {
    const steps = howTo(code, check, context);
    return { ...base, purpose: (reviewerFor(context.role) ? "memeriksa bukti " : "mengirim bukti ") + code, steps,
      text: title + (steps ? "" : "\nBukti tahap ini dikirim oleh Kepala atau Operator PD, lalu diperiksa pemeriksa dimensi.") + note };
  }
  if (aspect === "who") return { ...base, purpose: "mengetahui penanggung jawab " + code, text: title + note,
    facts: check ? [...people, ["Pemeriksa bukti", examiners(check)]] : people, steps: rows((c) => "diperiksa " + examiners(c)) };
  if (aspect === "when") return { ...base, purpose: "mengetahui jadwal " + code, text: title + note,
    facts: [["Periode tahap", phase.period + " 2027"], ...(check ? [["Tanggal pantau", fullDate(check)]] as Fact[] : [])], steps: rows((c) => fullDate(c) + ", " + activities(c)) };
  if (aspect === "evidence") return { ...base, purpose: "mengetahui bukti " + code, text: title + (check ? "\nBukti · " + check.evidence : "") + note, steps: rows((c) => c.evidence) };
  if (aspect === "target") return { ...base, purpose: "mengetahui target " + code, text: title + (check ? "\nTarget · " + check.target : "") + note, steps: rows((c) => c.target) };
  return {
    ...base, purpose: "memahami " + (check ? "titik pantau " : "tahap ") + code,
    text: [title, check ? check.target : checks[0].cycle + ". Tahap ini punya " + checks.length + " titik pantau.", check && "Bukti · " + check.evidence, check && "Catatan · " + check.note].filter(Boolean).join("\n") + note,
    facts: check ? [["Tanggal pantau", fullDate(check)], ["Siklus", check.cycle], ["Pemeriksa", examiners(check)]] : [["Periode", phase.period + " 2027"], ...people],
    steps: check ? [] : checks.map((c) => c.code + " · " + fullDate(c) + " — " + activities(c)),
  };
}

function overview(prefix: string, context: StageContext): StageReply {
  const phases = apbdPhases.filter((p) => p.id.startsWith(prefix));
  const href = pageOf(prefix), month = context.today.slice(0, 4) === "2027" ? Number(context.today.slice(5, 7)) : 1;
  const current = phases.find((p) => p.checks.some((c) => Number(checkDay(c).slice(5, 7)) >= month)) ?? phases[0];
  const code = current.id;
  return {
    purpose: "melihat " + pageName(prefix), page: context.has(href) ? href : undefined,
    text: pageName(prefix) + "\n" + (prefix === "P" ? "Siklus perencanaan APBD 2028 yang disusun pada 2027." : "Siklus pelaksanaan APBD 2027, Januari sampai Desember.")
      + " Ada " + phases.length + " tahap dan " + phases.reduce((sum, p) => sum + p.checks.length, 0) + " titik pantau.",
    steps: phases.map((p) => p.id + " · " + p.title + " — " + p.period),
    links: context.has(href) ? [{ href, label: pageName(prefix) }] : [],
    suggestions: ["Apa itu " + code + "?", ...chips(code, context).slice(0, 2), "Titik pantau terdekat", "Beda Tahapan Perencanaan dan Pelaksanaan"],
  };
}

/** Titik pantau berikutnya, atau semua titik pada bulan yang disebut. */
function upcoming(text: string, context: StageContext): StageReply {
  const named = months.findIndex((m) => text.includes(" " + m.toLowerCase() + " "));
  const month = named >= 0 ? "2027-" + String(named + 1).padStart(2, "0") : / bulan (ini|sekarang) /.test(text) ? context.today.slice(0, 7) : "";
  const all = visibleChecks({ role: context.role }).toSorted((a, b) => checkDay(a).localeCompare(checkDay(b)));
  const list = month ? all.filter((c) => checkDay(c).startsWith(month)) : all.filter((c) => checkDay(c) >= context.today).slice(0, 5);
  const label = month ? "pada " + months[Number(month.slice(5)) - 1] + " " + month.slice(0, 4) : "terdekat";
  return {
    purpose: "melihat titik pantau " + label,
    text: !all.length ? "Dimensi yang Anda periksa tidak memantau titik P1–P6 dan L1–L6."
      : list.length ? "Titik pantau " + label + ":" : month ? "Tidak ada titik pantau " + label + "." : "Semua titik pantau 2027 sudah lewat.",
    steps: list.map((c) => c.code + " · " + fullDate(c) + " — " + activities(c)),
    links: stagePages.filter((href) => list.some((c) => pageOf(c.code) === href) && context.has(href)).map((href) => ({ href, label: pageName(href === stagePages[0] ? "P" : "L") })),
    suggestions: [...new Set(list.map((c) => c.code))].slice(0, 3).map((code) => "Apa itu " + code + "?"),
  };
}

const codePattern = /\b([pl])\s?([1-9])(?:\.(\d))?\b/i;
/** `general` ikut menjawab pertanyaan tanpa kode, setelah nama halaman dan data diperiksa lebih dahulu. */
export function stageAnswer(original: string, question: string, context: StageContext, general = false): StageReply | undefined {
  const text = plain(question);
  const match = original.match(codePattern);
  if (!general) {
    if (!match) {
      // “Kapan tenggatnya?” merujuk ke tahap yang baru dibahas.
      const aspect = aspectOf(text);
      const previous = context.previousCode;
      if (!previous || !aspect || (aspect === "status" && !context.live) || !terms(question).every((word) => followWords.has(word)) || / (saya|tugas|semua) /.test(text)) return;
      return describe(apbdChecks.find((c) => c.code === previous) ?? phaseById.get(previous)!, aspect, context);
    }
    const id = match[1].toUpperCase() + match[2];
    const phase = phaseById.get(id);
    const check = phase && match[3] ? phase.checks.find((c) => c.code === id + "." + match[3]) : undefined;
    if (!phase || (match[3] && !check)) return {
      purpose: "mencari tahap " + id, links: [], suggestions: phase ? phase.checks.map((c) => "Apa itu " + c.code + "?") : ["Apa saja Tahapan Perencanaan?", "Apa saja Tahapan Pelaksanaan?"],
      text: phase ? id + " hanya punya titik " + phase.checks.map((c) => c.code).join(", ") + "." : "Tahap " + id + " tidak ada. Tahapan Kegiatan memuat P1–P6 dan L1–L6.",
    };
    return describe(check ?? phase, aspectOf(text) ?? "detail", context);
  }
  // Judul kelompok instrumen seperti “Pelaksanaan Pekerjaan” punya jawabannya sendiri.
  if (namesGroup(question)) return;
  if (/ titik pantau(nya)? /.test(text) || / (tenggat|jadwal|batas waktu) (terdekat|berikutnya|bulan ini) /.test(text)) return upcoming(text, context);
  const named = (word: string) => new RegExp(" (tahapan?|siklus)( kegiatan)?( apbd)? " + word + " ").test(text) || (/ tahapan? /.test(text) && text.includes(" dan " + word + " "));
  const planning = named("perencanaan"), execution = named("pelaksanaan");
  if (/ subkegiatan /.test(text)) {
    const code = context.previousCode ?? "P1";
    const steps = howTo(code, undefined, context);
    return { purpose: reviewerFor(context.role) ? "memeriksa bukti subkegiatan" : "mengirim bukti subkegiatan",
      text: steps ? "Subkegiatan diisi pada titik pantau di Tahapan Perencanaan dan Tahapan Pelaksanaan." : "Subkegiatan diisi dan dikirim oleh Kepala atau Operator PD di Tahapan Kegiatan.",
      steps: steps?.map((s, i) => i || context.previousCode || reviewerFor(context.role) ? s.replace(" yang memuat P1", "") : "Buka Tahapan Perencanaan atau Tahapan Pelaksanaan, lalu pilih tahapnya." + (context.role === "Admin KSKK" ? " Pilih satu perangkat daerah lebih dahulu." : "")),
      links: stagePages.filter(context.has).map((href, i) => ({ href, label: pageName(i ? "L" : "P") })), suggestions: ["Titik pantau terdekat", "Apa saja Tahapan Perencanaan?", "Apa saja Tahapan Pelaksanaan?"] };
  }
  if ((planning && execution) || / (tahapan kegiatan|siklus apbd) /.test(text)) return {
    purpose: "membedakan Tahapan Perencanaan dan Pelaksanaan",
    text: "Tahapan Perencanaan (P1–P6) menyusun APBD 2028 selama 2027, dari Musrenbang desa sampai penetapan Perda.\nTahapan Pelaksanaan (L1–L6) menjalankan APBD 2027, dari kesiapan DPA sampai tutup buku.\nKeduanya dipantau pada tahun yang sama dengan bukti dan pemeriksa yang berbeda.",
    links: stagePages.filter(context.has).map((href, i) => ({ href, label: pageName(i && "L" || "P") })),
    suggestions: ["Apa saja Tahapan Perencanaan?", "Apa saja Tahapan Pelaksanaan?", "Titik pantau terdekat"],
  };
  if (planning || execution) return overview(planning ? "P" : "L", context);
}
