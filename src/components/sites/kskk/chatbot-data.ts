// Jawaban dari data yang sudah dimuat akun: ringkasan tiap halaman, pengiriman PD, tugas, draf, peringatan, dan peringkat.
// Angkanya memakai fungsi dan saringan yang sama dengan halamannya. Basis data sudah membatasi baris sesuai peran, jadi
// akun PD hanya dijawab untuk PD-nya dan pemeriksa hanya untuk dimensinya.
import { apbdChecks, apbdPhases, type ApbdCheck } from "@/lib/kskk/apbd";
import { approvalRows, approvalStatuses, type ApprovalRow } from "@/lib/kskk/drafts";
import { flowHref, flowPages, villagesSection } from "@/lib/kskk/flows";
import { statusLabel, warningTypeLabel } from "@/lib/kskk/labels";
import type { MonevStep } from "@/lib/kskk/monev-catalog";
import { indicatorBook, scoreCategory, tally as scoreTally } from "@/lib/kskk/monev-score";
import catalog from "@/lib/kskk/monev-steps.json";
import { reviewerUploads } from "@/lib/kskk/reviewer-uploads";
import { reviewerFor, reviewers, type Reviewer } from "@/lib/kskk/reviewers";
import { groupUnits, pendingApprovals, submissions, tally, unitDocuments } from "@/lib/kskk/submissions";
import {
  canDraft, crossOpd, draftsHref, inbox, periodLabel, periodYear, planningDocumentsHref, previousPeriod, renjaSteps, renjaYear, reportDueDate,
  reportIndicators, slotFor, stageRoleLabels, villageStages, villageTally, waitsFor, weightedValue, workSlots, type Slot,
} from "@/lib/kskk/workflow";
import type { AppState, Organization, Profile } from "@/lib/supabase/types";
import { groupsNamed, instrumentGroups, plain } from "./chatbot-instrument";
import { recapHref, uploadsHref, type Page } from "./menu";
import rawTables from "./section-data.json";

/** Data akun yang sedang dibuka. `unit` adalah PD pada saringan halaman, kosong untuk semua PD. */
export type Live = { state: AppState; session: Profile; unit: string; today: string };
export type Fact = readonly [label: string, value: string | number];
export type DataReply = {
  purpose: string; text: string; facts?: Fact[]; steps?: string[]; links: Page[]; suggestions?: string[]; page?: string;
};
type Summary = { text: string; facts?: Fact[]; steps?: string[] };

const allSteps = Object.values(catalog as Record<string, MonevStep[]>).flat();
const shown = 5;
/** Daftar dokumen satu PD boleh lebih panjang, tetapi tetap muat di panel chat. */
const longest = 8;
const number = (value: number | null | undefined) =>
  value == null ? "—" : Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const percent = (value: number) => number(value) + "%";
export const shortDate = (iso: string) =>
  new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const due = (iso: string | null, today: string) => !iso ? "" : iso < today ? " · lewat tenggat " + shortDate(iso) : " · tenggat " + shortDate(iso);
const more = (total: number, noun: string) => total > shown ? " Berikut " + shown + " " + noun + " pertama." : "";

const ownUnit = ({ session, unit }: Live) => crossOpd(session) ? unit : session.opdId ?? "";
const shortOf = (state: AppState, id: string | null) => id ? state.opd.find((o) => o.id === id)?.short ?? "PD Anda" : "Kabupaten";
/** Saringan PD halaman ikut dipakai, jadi disebut supaya angkanya tidak dibaca sebagai seluruh PD. */
const scopeNote = (live: Live) => {
  const unit = ownUnit(live);
  return unit ? " untuk " + shortOf(live.state, unit) : "";
};
const unitActivities = (live: Live) => {
  const unit = ownUnit(live);
  return live.state.activities.filter((a) => !unit || a.opdId === unit);
};

export const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const monthOf = (text: string) => months.findIndex((m) => m.toLowerCase().startsWith(text.toLowerCase().slice(0, 3)));
/** “10–20 Des” → 2027-12-20: titik dianggap lewat setelah hari terakhirnya. */
export function checkDay({ date }: Pick<ApbdCheck, "date">) {
  const [, day, month] = date.match(/(\d+) (\p{L}+)$/u)!;
  return "2027-" + String(monthOf(month) + 1).padStart(2, "0") + "-" + day.padStart(2, "0");
}

// ── Pengiriman P1–P6 dan L1–L6 ───────────────────────────────────────────────

/** Titik pantau yang terlihat akun ini; pemeriksa hanya titik yang dipantau dimensinya. */
export const visibleChecks = (session: Pick<Profile, "role">, checks: readonly ApbdCheck[] = apbdChecks) => {
  const reviewer = reviewerFor(session.role);
  return checks.filter((check) => !reviewer || check.reviewers.includes(reviewer));
};
const names = (units: readonly { short: string }[]) => units.map((u) => u.short).sort((a, b) => a.localeCompare(b, "id")).join(" · ");
const checkTitle = (check: ApbdCheck) => check.code + " · " + check.activities.join(", ");

/** Siapa yang sudah dan belum mengirim bukti pada titik pantau ini. Draf belum dihitung. */
export function deliveryOf(live: Live, scope: readonly ApbdCheck[], label: string, unitId = ""): Summary {
  const { state, session } = live;
  if (session.role === "Tim Penyusun Renja") return { text: "Pengisian siklus APBD tersedia untuk Kepala dan Operator PD, jadi datanya tidak tampil di akun Anda." };
  if (!state.apbdAvailable) return { text: "Data pengiriman P1–P6 dan L1–L6 belum tersedia di aplikasi." };
  const checks = visibleChecks(session, scope);
  if (!checks.length) return { text: "Dimensi yang Anda periksa tidak memantau " + label + "." };
  const single = unitId || (crossOpd(session) ? "" : session.opdId ?? "");
  if (single) {
    const row = unitDocuments({ opd: state.opd.filter((o) => o.id === single), apbdEntries: state.apbdEntries }, checks)[0];
    if (!row) return { text: "Perangkat daerah itu tidak ada di data akun Anda." };
    const missing = row.documents.filter((d) => !d.entries.length).sort((a, b) => checkDay(a.check).localeCompare(checkDay(b.check)));
    const passed = missing.filter((d) => checkDay(d.check) < live.today).length;
    const entries = row.documents.flatMap((d) => d.entries);
    return {
      text: row.short + " sudah mengirim " + row.sent + " dari " + checks.length + " dokumen " + label + "."
        + (!missing.length ? " Semua dokumennya sudah masuk."
          : (passed ? " " + passed + " dokumen sudah melewati tanggal pantau." : "") + (missing.length > longest ? " Berikut " + longest + " yang paling awal:" : " Yang belum dikirim:")),
      facts: [["Sudah dikirim", row.sent], ["Belum dikirim", missing.length],
        ["Terverifikasi", entries.filter((e) => e.status === "Terverifikasi").length],
        ["Dikembalikan", entries.filter((e) => e.status === "Dikembalikan").length]],
      steps: missing.slice(0, longest).map(({ check }) => checkTitle(check) + " — pantau " + check.date + " 2027" + (checkDay(check) < live.today ? ", sudah lewat" : "")),
    };
  }
  const units = unitDocuments(state, checks).sort((a, b) => a.short.localeCompare(b.short, "id"));
  const sent = units.filter((u) => u.sent), missing = units.filter((u) => !u.sent);
  const phases = [...new Set(checks.map((c) => c.phase))];
  return {
    text: [sent.length + " dari " + units.length + " PD sudah mengirim bukti " + label + ".",
      missing.length > 0 && "Belum mengirim · " + names(missing), sent.length > 0 && "Sudah mengirim · " + names(sent)].filter(Boolean).join("\n"),
    facts: [["Sudah mengirim", sent.length + " PD"], ["Belum mengirim", missing.length + " PD"]],
    steps: checks.length < 2 ? [] : phases.length > 1
      ? phases.map((phase) => phase.id + " · " + phase.title + " — " + unitDocuments(state, checks.filter((c) => c.phase === phase)).filter((u) => u.sent).length + " PD")
      : checks.map((check) => checkTitle(check) + " — " + unitDocuments(state, [check]).filter((u) => u.sent).length + " PD"),
  };
}

/** Grafik Pengiriman data PD: semua sumber data pada tahun kerja aktif. */
function overallDelivery({ state, session }: Live, dimension = reviewerFor(session.role)): Summary {
  const { submitted, missing } = groupUnits(state, submissions(state, state.settings.year, dimension));
  return {
    text: [submitted.length + " dari " + state.opd.length + " PD sudah mengirim data pada tahun kerja " + state.settings.year
      + (dimension ? " untuk dimensi " + dimension.title : "") + ".",
    missing.length > 0 && "Belum mengirim · " + names(missing), submitted.length > 0 && "Sudah mengirim · " + names(submitted),
    "Satu kiriman sudah dihitung. Draf belum dihitung."].filter(Boolean).join("\n"),
    facts: [["Sudah mengirim", submitted.length + " PD"], ["Belum mengirim", missing.length + " PD"]],
  };
}

// ── Ringkasan per halaman ────────────────────────────────────────────────────

function inboxSummary(live: Live): Summary {
  const { state, session, today } = live;
  const items = inbox(state, session, today, live.unit);
  const late = items.filter((i) => i.deadline && i.deadline < today).length;
  return {
    text: items.length ? "Ada " + items.length + " tindakan yang menunggu Anda" + scopeNote(live) + "." + more(items.length, "tindakan")
      : "Tidak ada tindakan yang menunggu Anda" + scopeNote(live) + " saat ini.",
    facts: items.length ? [["Menunggu Anda", items.length], ["Lewat tenggat", late]] : [],
    steps: items.slice(0, shown).map((i) => i.action + ": " + i.title + " (" + i.subtitle + ")" + due(i.deadline, today)),
  };
}

const waitingFor = (row: ApprovalRow) =>
  row.status === "Menunggu persetujuan" && row.route[row.done] ? "menunggu " + stageRoleLabels[row.route[row.done]] : row.status.toLowerCase();
function draftSummary({ state, session }: Live): Summary {
  const rows = approvalRows(state, session);
  const mine = rows.filter((r) => r.mine);
  const open = mine.length ? mine : rows.filter((r) => r.status !== "Disetujui");
  return {
    text: !rows.length ? (state.draftsAvailable ? "Belum ada draf atau dokumen di halaman ini yang terlihat oleh akun Anda." : "Pembuatan draf belum tersedia di aplikasi.")
      : (mine.length ? mine.length + " dokumen menunggu keputusan Anda." : "Tidak ada dokumen yang menunggu keputusan Anda.")
        + (open.length ? (mine.length ? "" : " " + open.length + " masih berjalan.") + more(open.length, "dokumen") : ""),
    facts: rows.length ? approvalStatuses.map((s) => [s, rows.filter((r) => r.status === s).length] as const) : [],
    steps: open.slice(0, shown).map((r) => r.title + " (" + r.unit + ") — " + (r.mine ? "menunggu keputusan Anda" : waitingFor(r))),
  };
}
function approvalSummary({ state, session }: Live): Summary {
  const items = pendingApprovals(state, session);
  return {
    text: items.length ? items.length + " dokumen menunggu persetujuan Anda. Tekan Tinjau di Dasbor untuk memeriksanya." + more(items.length, "dokumen")
      : "Tidak ada dokumen yang menunggu persetujuan Anda saat ini.",
    steps: items.slice(0, shown).map((i) => i.title + " (" + i.unit + ") — " + i.action),
  };
}

function stageSlots(slots: Slot[], live: Live): Summary {
  const { session, today } = live;
  const late = slots.filter((s) => s.late && !["Ditetapkan", "Terkunci"].includes(s.status));
  const next = slots.filter((s) => s.status !== "Ditetapkan" && s.deadline && s.deadline >= today);
  const list = (late.length ? late : next).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  return {
    text: list.length ? (late.length ? "Yang terlambat" : "Tenggat terdekat") + ":" : "Tidak ada dokumen bertenggat yang perlu dikejar.",
    facts: [["Dokumen tahapan", slots.length], ["Ditetapkan", slots.filter((s) => s.status === "Ditetapkan").length],
      ["Menunggu Anda", slots.filter((s) => waitsFor(session, s)).length], ["Terlambat", late.length]],
    steps: list.slice(0, shown).map((s) => s.stage.name + " (" + shortOf(live.state, s.opdId) + ") — " + s.status + due(s.deadline, today)),
  };
}
function calendarSummary(live: Live): Summary {
  const { state, today } = live;
  const unit = ownUnit(live), year = state.settings.year;
  const slots = workSlots(state, year, unit ? [unit] : state.opd.map((o) => o.id), today).filter((s) => !s.stage.workspace);
  const result = stageSlots(slots, live);
  return { ...result, text: "Dokumen tahapan tahun kerja " + year + scopeNote(live) + ". " + result.text };
}
/** Kemajuan tiap tahap dokumen: status satu PD, atau jumlah PD yang sudah mengirim dan ditetapkan. */
function progressSummary(live: Live, ids: readonly string[], planning: boolean, title: string): Summary {
  const { state, today } = live, unit = ownUnit(live);
  const year = planning ? renjaYear(state.settings.year) : periodYear(state.settings);
  const stages = ids.flatMap((id) => state.stages.find((s) => s.id === id && s.scope !== "desa" && !s.workspace) ?? []);
  if (!year) return { text: "Periodenya belum ditentukan. Administrator perlu mengisi tanggal pelantikan KDH di Pengaturan." };
  if (!stages.length) return { text: "Tahapan " + title + " belum tersedia di data akun Anda." };
  const rows = stages.map((stage) => ({
    stage, slots: (stage.scope === "daerah" ? [null] : unit ? [unit] : state.opd.map((o) => o.id)).map((opd) => slotFor(state, stage, year, opd, today)),
  }));
  const sentIn = (slot: Slot) => !!slot.document && slot.document.status !== "Draf";
  const open = rows.find((r) => r.stage.scope !== "daerah" && !r.slots.every(sentIn));
  const head = title + (planning ? " TA " : " periode ") + year + scopeNote(live) + ".";
  const waiting = open?.slots.filter((s) => !sentIn(s)) ?? [];
  return {
    text: unit ? head + (open ? " Tahap yang belum dikirim: " + open.stage.name + "." : " Semua tahap PD sudah dikirim.")
      : [head + (open ? " " + (open.slots.length - waiting.length) + " dari " + open.slots.length + " PD sudah mengirim " + open.stage.name + "." : " Semua PD sudah mengirim."),
        waiting.length > 0 && "Belum mengirim · " + names(state.opd.filter((o) => waiting.some((s) => s.opdId === o.id)))].filter(Boolean).join("\n"),
    steps: rows.map(({ stage, slots }) => stage.name + " — " + (slots.length === 1 ? slots[0].status.toLowerCase() + (slots[0].status === "Ditetapkan" ? "" : due(slots[0].deadline, today))
      : slots.filter(sentIn).length + "/" + slots.length + " PD mengirim, " + slots.filter((s) => s.status === "Ditetapkan").length + " ditetapkan")),
  };
}
/** Halaman dokumen memakai siklus bawaan yang sama dengan planning.tsx. */
function documentsSummary(live: Live, ids: readonly string[], planning: boolean): Summary {
  const { state, today } = live;
  const stages = ids.flatMap((id) => state.stages.find((s) => s.id === id) ?? []);
  const periodic = !planning && stages.some((s) => s.cycle === "periode");
  const year = planning ? renjaYear(state.settings.year) : periodic ? periodYear(state.settings) : state.settings.year;
  if (!year) return { text: "Periodenya belum ditentukan. Administrator perlu mengisi tanggal pelantikan KDH di Pengaturan." };
  const unit = ownUnit(live);
  const slots = stages.flatMap((stage) => (stage.scope === "daerah" ? [null] : unit ? [unit] : state.opd.map((o) => o.id))
    .map((opd) => slotFor(state, stage, year, opd, today)));
  const result = stageSlots(slots, live);
  return { ...result, text: (periodic ? "Periode KDH " : "Tahun anggaran ") + year + scopeNote(live) + ". " + result.text };
}

function villageSummary(live: Live): Summary {
  const { state, session, today } = live;
  const reviewer = reviewerFor(session.role), unit = ownUnit(live), year = renjaYear(state.settings.year);
  const villages = state.villages.filter((v) => !unit || v.opdId === unit);
  const stages = villageStages(state.stages).filter((s) => !reviewer || (reviewer.code === "D02") === s.id.startsWith("apbdes-"));
  if (!villages.length) return { text: "Belum ada desa yang terdaftar" + scopeNote(live) + "." };
  return {
    text: villages.length + " desa dipantau untuk TA " + year + scopeNote(live) + ".",
    steps: stages.map((stage) => {
      const t = villageTally(state, stage, year, villages, today);
      return stage.name + " — " + t.reported + "/" + t.total + " desa sudah melapor, " + t.verified + " terverifikasi" + (t.late ? ", " + t.late + " terlambat" : "");
    }),
  };
}

const severity = ["Overdue", "Critical", "At Risk", "Warning"];
const bySeverity = (a: { status: string; deadline: string }, b: { status: string; deadline: string }) =>
  severity.indexOf(a.status) - severity.indexOf(b.status) || a.deadline.localeCompare(b.deadline);
function activitySummary(live: Live): Summary {
  const activities = unitActivities(live);
  const problems = activities.filter((a) => a.status !== "On Track").sort(bySeverity);
  const budget = activities.reduce((sum, a) => sum + a.budget, 0);
  return {
    text: !activities.length ? "Belum ada kegiatan" + scopeNote(live) + "."
      : activities.length + " kegiatan" + scopeNote(live) + ". " + (problems.length ? problems.length + " di antaranya bermasalah." + more(problems.length, "kegiatan") : "Tidak ada yang bermasalah."),
    facts: activities.length ? [["Berjalan", activities.filter((a) => a.physical < 100).length], ["Selesai", activities.filter((a) => a.physical >= 100).length],
      ["Bermasalah", problems.length], ["Rata-rata fisik", percent(activities.reduce((sum, a) => sum + a.physical, 0) / activities.length)],
      ["Realisasi keuangan", percent(budget ? activities.reduce((sum, a) => sum + a.budget * a.financial, 0) / budget : 0)]] : [],
    steps: problems.slice(0, shown).map((a) => a.name + " (" + shortOf(live.state, a.opdId) + ") — " + statusLabel(a.status) + ", fisik " + percent(a.physical)),
  };
}
function warningSummary(live: Live): Summary {
  const unit = ownUnit(live), activities = new Map(live.state.activities.map((a) => [a.id, a]));
  const active = live.state.warnings.filter((w) => !w.resolved && (!unit || activities.get(w.activityId)?.opdId === unit)).sort(bySeverity);
  return {
    text: active.length ? active.length + " peringatan masih aktif" + scopeNote(live) + "." + more(active.length, "peringatan") : "Tidak ada peringatan aktif" + scopeNote(live) + ".",
    facts: active.length ? severity.map((s) => [statusLabel(s), active.filter((w) => w.status === s).length] as const) : [],
    steps: active.slice(0, shown).map((w) => (activities.get(w.activityId)?.name ?? w.id) + (unit ? "" : " (" + shortOf(live.state, activities.get(w.activityId)?.opdId ?? null) + ")") + " — " + warningTypeLabel(w.type) + ", " + statusLabel(w.status).toLowerCase() + due(w.deadline, live.today)),
  };
}
function findingSummary(live: Live): Summary {
  const unit = ownUnit(live);
  const findings = live.state.lhp.filter((l) => !unit || l.opdId === unit);
  const open = findings.filter((l) => l.status !== "Selesai").sort((a, b) => a.deadline.localeCompare(b.deadline));
  return {
    text: !findings.length ? "Belum ada temuan LHP" + scopeNote(live) + "."
      : open.length + " dari " + findings.length + " temuan LHP belum selesai" + scopeNote(live) + "." + more(open.length, "temuan"),
    facts: findings.length ? [["Terbuka", findings.filter((l) => l.status === "Open").length], ["Dalam proses", findings.filter((l) => l.status === "Dalam Proses").length],
      ["Selesai", findings.filter((l) => l.status === "Selesai").length], ["Terlambat", open.filter((l) => l.deadline < live.today).length]] : [],
    steps: open.slice(0, shown).map((l) => l.finding + " (" + shortOf(live.state, l.opdId) + ") — " + statusLabel(l.status) + due(l.deadline, live.today)),
  };
}
function procurementSummary(live: Live): Summary {
  const unit = ownUnit(live), own = new Set(live.state.activities.filter((a) => a.opdId === unit).map((a) => a.id));
  const packages = live.state.procurement.filter((p) => !unit || own.has(p.activityId));
  const open = packages.filter((p) => p.stage < 7).sort((a, b) => a.deadline.localeCompare(b.deadline));
  return {
    text: packages.length ? packages.length + " paket pengadaan" + scopeNote(live) + ". " + (open.length ? "Tenggat paling awal:" : "Semua sudah serah terima.") : "Belum ada paket pengadaan" + scopeNote(live) + ".",
    facts: packages.length ? [["Belum tender", packages.filter((p) => p.stage < 3).length], ["Proses", packages.filter((p) => p.stage === 3).length],
      ["Kontrak", packages.filter((p) => p.stage >= 4).length], ["Terlambat", open.filter((p) => p.deadline < live.today).length]] : [],
    steps: open.slice(0, shown).map((p) => p.name + " (" + p.method + ")" + due(p.deadline, live.today)),
  };
}

const activePeriod = ({ state, today }: Live) => {
  const year = state.settings.year, last = previousPeriod(today);
  return last > year + "-12" ? year + "-12" : last < year + "-01" ? year + "-01" : last;
};
/** Tanpa periode, mengikuti periode bawaan halaman Laporan. Pertanyaan bebas memakai bulan lalu, sama dengan tagihan Kotak Masuk. */
function reportSummary(live: Live, period = activePeriod(live)): Summary {
  const { state, today } = live;
  const unit = ownUnit(live), limit = reportDueDate(period, state.settings.reportDueDay);
  const rows = state.opd.filter((o) => !unit || o.id === unit).map((opd) => ({ opd, report: state.reports.find((r) => r.opdId === opd.id && r.period === period) }));
  const missing = rows.filter((r) => !r.report || r.report.status === "Draf");
  const title = "Laporan KSKK PD " + periodLabel(period);
  const limitNote = "Batas kirim " + shortDate(limit) + (limit < today ? ", sudah lewat." : ".");
  if (unit && rows.length === 1) return { text: title + " untuk " + rows[0].opd.short + ": " + (rows[0].report?.status ?? "Belum disusun").toLowerCase() + ". " + limitNote };
  return {
    text: [title + ". " + limitNote, missing.length > 0 && "Belum mengirim · " + names(missing.map((r) => r.opd))].filter(Boolean).join("\n"),
    facts: [["Dikirim", rows.length - missing.length], ["Dievaluasi", rows.filter((r) => r.report?.status === "Dievaluasi").length], ["Belum dikirim", missing.length]],
  };
}
type Ranked = { opd: Organization; value: number | null };
function rankingText(rows: Ranked[], live: Live, source: string, lowest = false): Summary {
  const ranked = rows.filter((r) => r.value !== null).sort((a, b) => b.value! - a.value!);
  const unit = ownUnit(live), at = ranked.findIndex((r) => r.opd.id === unit);
  // Akun PD hanya menerima data PD-nya, sehingga peringkatnya tidak dapat dihitung di sini.
  if (unit) return { text: at < 0 ? "Belum ada nilai untuk " + shortOf(live.state, unit) + " pada " + source + "."
    : shortOf(live.state, unit) + " bernilai " + number(ranked[at].value) + " pada " + source + (crossOpd(live.session) ? ", peringkat " + (at + 1) + " dari " + ranked.length + " PD." : ". Nilai PD lain tidak tampil di akun Anda.") };
  if (!ranked.length) return { text: "Belum ada nilai pada " + source + "." };
  const list = lowest ? ranked.toReversed() : ranked;
  return {
    text: Math.min(shown, ranked.length) + " nilai " + (lowest ? "terendah" : "tertinggi") + " pada " + source + ".",
    facts: [["Rata-rata PD dinilai", number(ranked.reduce((sum, r) => sum + r.value!, 0) / ranked.length)], ["PD dinilai", ranked.length]],
    steps: list.slice(0, shown).map((r) => r.opd.short + " — " + number(r.value)),
  };
}
/** Kartu Skor menulis 0 untuk PD tanpa kegiatan. Di sini PD itu disebut terpisah agar tidak terbaca sebagai kinerja terendah. */
function scorecardSummary(live: Live, lowest = false) {
  const { opd, activities, settings } = live.state;
  const active = new Set(activities.filter((a) => a.year === settings.year).map((a) => a.opdId));
  const idle = ownUnit(live) ? 0 : opd.filter((o) => !active.has(o.id)).length;
  const result = rankingText(opd.map((o) => ({ opd: o, value: active.has(o.id) ? weightedValue(o.scores, settings.weights) : null })), live, "Kartu Skor KSKK", lowest);
  return { ...result, text: result.text + (idle ? " " + idle + " PD belum punya kegiatan tahun " + settings.year + ", jadi tidak ikut diurutkan." : "") };
}
/** Selisih fisik dan keuangan per PD, dari nilai yang sama dengan Kartu Skor. */
function gapSummary(live: Live): Summary {
  const { opd, activities, settings } = live.state, unit = ownUnit(live);
  const active = new Set(activities.filter((a) => a.year === settings.year).map((a) => a.opdId));
  const rows = opd.filter((o) => active.has(o.id) && (!unit || o.id === unit)).map((o) => ({ opd: o, gap: o.scores[1] - o.scores[0] })).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  return {
    text: rows.length ? "Selisih realisasi fisik dan keuangan" + scopeNote(live) + " tahun " + settings.year + (rows.length > 1 ? ", dari yang paling besar:" : ":") : "Belum ada kegiatan" + scopeNote(live) + " tahun " + settings.year + ".",
    steps: rows.slice(0, shown).map(({ opd: o, gap }) => o.short + " — " + number(Math.abs(gap)) + " poin (fisik " + percent(o.scores[1]) + ", keuangan " + percent(o.scores[0]) + ")"),
  };
}
function periodRanking(live: Live, lowest = false) {
  const period = activePeriod(live);
  return rankingText(live.state.opd.map((opd) => ({
    opd, value: reportIndicators(live.state, opd, live.state.reports.find((r) => r.opdId === opd.id && r.period === period)).value,
  })), live, "periode " + periodLabel(period), lowest);
}
function trendSummary(live: Live): Summary {
  const unit = ownUnit(live), year = live.state.settings.year;
  const reports = live.state.reports.filter((r) => r.status !== "Draf" && r.value != null && r.period.startsWith(year + "-") && (!unit || r.opdId === unit));
  const periods = [...new Set(reports.map((r) => r.period))].sort();
  return {
    text: periods.length ? (unit ? "Nilai KSKK" : "Rata-rata nilai KSKK") + scopeNote(live) + " tahun " + year + ", dari laporan yang sudah dikirim:"
      : "Belum ada laporan terkirim yang bernilai" + scopeNote(live) + " pada " + year + ".",
    steps: periods.map((period) => {
      const values = reports.filter((r) => r.period === period).map((r) => Number(r.value));
      return periodLabel(period) + " — " + number(values.reduce((a, b) => a + b, 0) / values.length);
    }),
  };
}
function decisionSummary(live: Live): Summary {
  const unit = ownUnit(live), list = live.state.decisions.filter((d) => !unit || d.opdId === unit);
  const waiting = list.filter((d) => d.status === "Diusulkan");
  return {
    text: !list.length ? "Belum ada usulan penghargaan atau sanksi" + scopeNote(live) + "." : waiting.length ? waiting.length + " usulan menunggu keputusan Bupati." : "Tidak ada usulan yang menunggu keputusan.",
    facts: list.length ? [["Diusulkan", waiting.length], ["Penghargaan ditetapkan", list.filter((d) => d.status === "Ditetapkan" && d.kind === "Penghargaan").length],
      ["Sanksi ditetapkan", list.filter((d) => d.status === "Ditetapkan" && d.kind === "Sanksi").length], ["Ditolak", list.filter((d) => d.status === "Ditolak").length]] : [],
    steps: waiting.slice(0, shown).map((d) => d.kind + " (" + shortOf(live.state, d.opdId) + ") — " + periodLabel(d.period)),
  };
}
function recapSummary(live: Live): Summary {
  const { state, session } = live, reviewer = reviewerFor(session.role), unit = ownUnit(live);
  const book = indicatorBook(state, reviewer ? allSteps.filter((s) => s.id.startsWith(reviewer.code + ".")) : allSteps);
  const results = (unit ? state.opd.filter((o) => o.id === unit) : state.opd).map((o) => scoreTally(book(o.id)));
  const scored = results.reduce((sum, t) => sum + t.scored, 0), total = results.reduce((sum, t) => sum + t.total, 0);
  const value = unit ? results[0]?.value ?? null : null;
  return {
    text: scored + " dari " + total + " indikator sudah dinilai" + (unit ? scopeNote(live) : " di " + results.length + " PD") + " pada tahun kerja " + state.settings.year
      + (reviewer ? " untuk dimensi " + reviewer.title : "") + ". Belum dinilai berbeda dari nilai nol." + (unit ? "" : " Pilih satu unit di halaman rekap untuk melihat nilainya."),
    facts: [["Sudah dinilai", scored], ["Belum dinilai", total - scored], ...(unit ? [["Rata-rata nilai", number(value)], ["Kategori", scoreCategory(value)]] as Fact[] : [])],
  };
}
function uploadSummary({ state, session }: Live): Summary | undefined {
  const reviewer = reviewerFor(session.role);
  if (!reviewer) return;
  const units = reviewerUploads(state, reviewer).filter((u) => u.id);
  const filled = units.filter((u) => u.documents.length), empty = units.filter((u) => !u.documents.length);
  return {
    text: [filled.length + " dari " + units.length + " PD sudah mengunggah berkas untuk dimensi " + reviewer.title + ".", empty.length > 0 && "Belum ada berkas · " + names(empty)].filter(Boolean).join("\n"),
    facts: [["Dokumen", filled.reduce((sum, u) => sum + u.documents.length, 0)], ["Berkas", filled.reduce((sum, u) => sum + u.documents.reduce((n, d) => n + d.files.length, 0), 0)]],
  };
}
function groupSummary(live: Live, id: string, title: string): Summary {
  const { state, session } = live, year = state.settings.year, unit = ownUnit(live);
  const dimension = reviewers.find((r) => r.code === id.slice(0, 3))!;
  const items = submissions(state, year, dimension).filter((i) => i.groups.includes(id) && (!unit || i.opdId === unit || i.opdId === null))
    .sort((a, b) => b.sentOn.localeCompare(a.sentOn));
  const count = tally(items);
  const sent = new Set(items.flatMap((i) => i.opdId ?? [])).size;
  return {
    text: items.length ? items.length + " kiriman untuk " + title + scopeNote(live) + " pada tahun kerja " + year
      + (crossOpd(session) && !unit ? ", dari " + sent + " PD" : "") + ". Yang terbaru:" : "Belum ada kiriman untuk " + title + scopeNote(live) + " pada tahun kerja " + year + ".",
    facts: items.length ? [["Selesai diperiksa", count.selesai], ["Menunggu pemeriksaan", count.proses], ["Perlu perbaikan", count.perbaikan]] : [],
    steps: items.slice(0, 3).map((i) => i.title + " (" + shortOf(state, i.opdId) + ") — " + i.status + ", dikirim " + shortDate(i.sentOn)),
  };
}
/** Kiriman PD sendiri yang masih di tangan pemeriksa. */
function checkingSummary(live: Live): Summary {
  const { state, session } = live;
  const items = submissions(state, state.settings.year).filter((i) => i.opdId === session.opdId && i.state === "proses").sort((a, b) => a.sentOn.localeCompare(b.sentOn));
  return {
    text: items.length ? items.length + " kiriman" + scopeNote(live) + " menunggu pemeriksaan." + more(items.length, "kiriman") : "Tidak ada kiriman" + scopeNote(live) + " yang menunggu pemeriksaan.",
    steps: items.slice(0, shown).map((i) => i.title + " — " + i.detail + ", dikirim " + shortDate(i.sentOn)),
  };
}
const tables: Record<string, { headers: string[] }> = rawTables;
// Direktori akun dibaca saat halamannya dibuka, sehingga jumlahnya belum ada di data yang dimuat.
const unloaded = ["/opd?section=pengguna", "/pengaturan?section=user-management", "/pengaturan?section=role-hak-akses"];
function tableSummary(live: Live, href: string): Summary {
  const [module, section] = href.slice(1).split("?section=");
  // Halaman di bagian Sistem tidak memakai saringan PD.
  const unit = module === "pengaturan" ? "" : ownUnit(live);
  const rows = live.state.sections.filter((r) => r.module === module && r.section === section && (!unit || r.opdId === unit));
  const attention = rows.filter((r) => severity.includes(r.status));
  return {
    text: rows.length ? rows.length + " data tersimpan" + scopeNote(live) + "." + (attention.length ? " Yang perlu perhatian:" : "") : "Belum ada data" + scopeNote(live) + " di halaman ini.",
    facts: rows.length ? [["Jumlah data", rows.length], ["Terverifikasi", rows.filter((r) => r.status === "Terverifikasi").length], ["Perlu perhatian", attention.length]] : [],
    steps: attention.slice(0, shown).map((r) => r.description + " (" + r.unit + ") — " + statusLabel(r.status)),
  };
}

const documentStages = new Map<string, readonly string[]>([
  [planningDocumentsHref, renjaSteps.map((s) => s.id)],
  ...flowPages.map((page) => [flowHref(page.id), page.flows.flatMap((flow) => flow.steps.map((s) => s.id))] as const),
]);
const renstraPage = flowHref("rpjmd-renstra");
const summaries: Record<string, (live: Live) => Summary | undefined> = {
  "/dashboard": (live) => {
    const { role } = live.session;
    if (role !== "Pimpinan Daerah" && !reviewerFor(role)) return inboxSummary(live);
    const delivery = overallDelivery(live), approval = approvalSummary(live);
    return { ...delivery, text: delivery.text + "\n" + approval.text, steps: approval.steps };
  },
  "/kotak-masuk": inboxSummary,
  [uploadsHref]: uploadSummary,
  [draftsHref]: draftSummary,
  "/alur-kerja": calendarSummary,
  "/kalender": calendarSummary,
  "/tahapan-perencanaan": (live) => deliveryOf(live, apbdChecks.filter((c) => c.code.startsWith("P")), "Tahapan Perencanaan", ownUnit(live)),
  "/tahapan-pelaksanaan": (live) => deliveryOf(live, apbdChecks.filter((c) => c.code.startsWith("L")), "Tahapan Pelaksanaan", ownUnit(live)),
  [flowHref(villagesSection)]: villageSummary,
  "/perencanaan": activitySummary,
  "/monitoring": activitySummary,
  "/early-warning": warningSummary,
  "/apip": findingSummary,
  "/pengadaan": procurementSummary,
  "/scorecard": (live) => scorecardSummary(live),
  "/laporan": (live) => {
    const ids = new Set(unitActivities(live).filter((a) => a.year === live.state.settings.year).map((a) => a.id));
    const unit = ownUnit(live), { state } = live, { year } = state.settings;
    return { text: "Isi laporan tahun " + year + scopeNote(live) + ":", facts: [["Kegiatan", ids.size],
      ["Peringatan dini", state.warnings.filter((w) => ids.has(w.activityId)).length], ["Paket PBJ", state.procurement.filter((p) => ids.has(p.activityId)).length],
      ["Temuan LHP", state.lhp.filter((l) => l.date.startsWith(year) && (!unit || l.opdId === unit)).length],
      ["Laporan KSKK PD", state.reports.filter((r) => r.period.startsWith(year) && (!unit || r.opdId === unit)).length]] };
  },
  "/evaluasi?tab=laporan": (live) => reportSummary(live),
  "/evaluasi?tab=peringkat": (live) => periodRanking(live),
  "/evaluasi?tab=keputusan": decisionSummary,
  "/evaluasi?tab=tren": trendSummary,
  [recapHref]: recapSummary,
  "/opd?section=master-opd": ({ state }) => ({ text: state.opd.length + " perangkat daerah terdaftar." }),
};

/** Halaman yang isinya sudah dimuat, sehingga dapat diringkas. */
export const hasData = (href: string) => href in summaries || documentStages.has(href) || instrumentGroups.some((g) => g.href === href)
  || (href in tables && !unloaded.includes(href));
export const dataQuestion = (label: string) => "Ringkasan data " + label;

/** Ringkasan isi satu halaman saat ini. */
export function pageData(href: string, live: Live): Summary | undefined {
  if (!hasData(href)) return;
  const own = summaries[href];
  if (own) return own(live);
  const stages = documentStages.get(href);
  if (stages) return documentsSummary(live, stages, href === planningDocumentsHref);
  const group = instrumentGroups.find((g) => g.href === href);
  return group ? groupSummary(live, group.id, group.title) : tableSummary(live, href);
}

// ── Pertanyaan bebas tentang data ────────────────────────────────────────────

const aliases: Record<string, string> = {
  dinkes: "kesehatan", dikbud: "pendidikan", disdik: "pendidikan", dikpora: "pendidikan", dlh: "perhubungan", dishub: "perhubungan", dinsos: "sosial", dpmd: "sosial",
  distan: "pertanian", dispora: "poraparekraf", disparpora: "poraparekraf", dispar: "poraparekraf", satpol: "satpolpp", capil: "dukcapil", disdukcapil: "dukcapil",
  diskominfo: "kominfo", bappeda: "bappeda", bapperida: "bappeda", bkad: "bpkad", sekretariatdprd: "setwan", perindag: "perindagkop", disperindag: "perindagkop", ptsp: "dpmptsp",
  sekda: "setda", kesbang: "kesbangpol", perpustakaan: "arsip", disnaker: "transnaker",
  ...Object.fromEntries("pupr kominfo setwan dpmptsp bkpsdm bpbd kesbangpol satpolpp dukcapil bpkad".split(" ").map((id) => [id, id])),
};
/** Kata pada nama PD yang juga dipakai di luar nama PD. */
const common = new Set("dinas badan dan daerah tenaga kerja ketahanan keuangan sekretariat pangan perencanaan pembangunan pengembangan pelayanan satu pintu usaha kecil menengah modal".split(" "));
/** Kosakata nama PD untuk pemeriksaan ejaan. */
export const unitVocabulary = ({ state }: Live) => [...Object.keys(aliases), ...state.opd.map((o) => o.short), ...state.opd.map((o) => o.name)];

/** PD yang disebut: nama pendek, singkatan umum, atau “dinas …” dengan kata dari nama resminya. */
export function findUnits(question: string, units: readonly Organization[]) {
  const text = plain(question), words = text.trim().split(" ");
  const exact = units.filter((o) => text.includes(plain(o.short)) || text.includes(plain(o.name)));
  if (exact.length) return exact;
  const ids = new Set(words.flatMap((w) => aliases[w] ?? []));
  const named = new Set([...text.matchAll(/ (?:dinas|badan) ([a-z]+)/g)].map((m) => m[1]));
  return units.filter((o) => {
    const short = plain(o.short).trim().split(" ");
    return ids.has(o.id) || words.some((w) => w.length > 2 && !common.has(w) && (w === o.id || short.includes(w)))
      || (!!named.size && plain(o.name).trim().split(" ").some((w) => w.length > 3 && named.has(w) && !["dan"].includes(w)));
  });
}

const asks = /\b(berapa|jumlah|total|ringkas\w*|status\w*|sudah|udah|belum|blm|terlambat|telat|menunggu|nunggu|aktif|tertinggi|terendah|terbaik|terburuk|paling|peringkat|ranking|mana|daftar|siapa saja|sekarang|saat ini|hari ini|terdekat|kritis|bermasalah|harus|perkembangan|tertahan|selisih|mendekati)\b/;
const guides = /\b(cara\w*|kenapa|mengapa|apa itu|fungsi|maksimal|ukuran|format|mb|lama|boleh|bisa|gagal|artinya|beda\w*)\b/;
/** Singkatan yang juga menjadi sebutan pejabat, sehingga tidak selalu menunjuk PD lain. */
const officials = ["bappeda", "bapperida", "bkad", "sekda"];
const sends = /\b(mengirim\w*|ngirim|dikirim\w*|terkirim|kirim|mengumpulkan|dikumpulkan|setor|menyetor|mengunggah|diunggah|upload|unggah|masuk)\b/;

/** Dimensi yang disebut lewat kode atau judulnya, misalnya “D02” atau “dimensi penganggaran”. */
function dimensionIn(text: string): Reviewer | undefined {
  const code = text.match(/ (?:d|dimensi )0?([1-9]) /)?.[1];
  return reviewers.find((r) => r.code === "D0" + code) ?? (text.includes(" dimensi ") ? reviewers.find((r) => text.includes(plain(r.title))) : undefined);
}

/** Ringkasan satu PD dari semua sumber yang dapat dibaca akun lintas PD. */
function unitProfile(live: Live, unit: Organization): Summary {
  const one = { ...live, unit: unit.id }, { state } = live;
  const documents = unitDocuments({ opd: [unit], apbdEntries: state.apbdEntries }, apbdChecks)[0];
  const activities = unitActivities(one), ids = new Set(activities.map((a) => a.id));
  return {
    text: unit.short + "\n" + reportSummary(one, previousPeriod(live.today)).text,
    facts: [...(state.apbdAvailable ? [["Dokumen P dan L terkirim", documents.sent + "/" + apbdChecks.length]] as Fact[] : []),
      ["Nilai Kartu Skor", number(weightedValue(unit.scores, state.settings.weights))], ["Kegiatan", activities.length],
      ["Peringatan aktif", state.warnings.filter((w) => !w.resolved && ids.has(w.activityId)).length],
      ["Temuan LHP belum selesai", state.lhp.filter((l) => l.opdId === unit.id && l.status !== "Selesai").length]],
  };
}

/** Ringkasan satu PD untuk pemeriksa: hanya kiriman pada dimensinya. */
function dimensionProfile({ state }: Live, unit: Organization, reviewer: Reviewer): Summary {
  const count = tally(submissions(state, state.settings.year, reviewer).filter((i) => i.opdId === unit.id));
  const total = count.selesai + count.proses + count.perbaikan;
  return {
    text: unit.short + (total ? " mengirim " + total + " data" : " belum mengirim data") + " untuk dimensi " + reviewer.title + " pada tahun kerja " + state.settings.year + ".",
    facts: total ? [["Selesai diperiksa", count.selesai], ["Menunggu pemeriksaan", count.proses], ["Perlu perbaikan", count.perbaikan]] : [],
  };
}

/** Menjawab pertanyaan tentang isi data. Kembali kosong bila pertanyaannya meminta panduan, bukan data. */
export function dataAnswer(question: string, live: Live, pages: { has: (href: string) => boolean; label: (href: string) => string | undefined }): DataReply | undefined {
  const text = plain(question.replace(/\bdi ?mana\b/gi, " ").replace(/\bkotak masuk\b/gi, "tugas"));
  const asked = asks.test(text) || /\b(bagaimana|gimana) (progres|perkembangan|status|kondisi|keadaan)\b/.test(text);
  if (!asked || guides.test(text)) return;
  const { state, session } = live, reviewer = reviewerFor(session.role), wide = crossOpd(session) && !reviewer;
  const sender = ["Kepala OPD", "Operator OPD", "Admin KSKK"].includes(session.role);
  const link = (...hrefs: string[]) => hrefs.filter((h) => pages.has(h)).map((href) => ({ href, label: pages.label(href) ?? href }));
  const reply = (summary: Summary | undefined, purpose: string, hrefs: string[], suggestions: string[] = []): DataReply | undefined =>
    summary && { ...summary, purpose, links: link(...hrefs), suggestions, page: hrefs.find((h) => pages.has(h)) };
  const mentions = (pattern: RegExp) => pattern.test(text);

  const finding = mentions(/\b(lhp|temuan|tgr)\b/), warning = mentions(/\b(peringatan|ews)\b/), report = mentions(/\blaporan\b/);
  const packages = mentions(/\b(paket|pengadaan|pbj)\b/), activity = mentions(/\b(kegiatan|rok|realisasi)\b/);
  if (mentions(/\b(tenggat|batas waktu|jatuh tempo|titik pantau)\b/) && !finding && !warning && !packages) return;
  const deciding = mentions(/\b(persetujuan|setujui|disetujui|menyetujui|keputusan)\b/);
  if (mentions(/\bdraf\b/) && !mentions(/\b(laporan|renja|renstra|tahapan)\b/))
    return reply(draftSummary(live), "melihat status draf persetujuan", [draftsHref], [...(canDraft(session) ? ["Cara membuat draf persetujuan"] : []), "Siapa yang menyetujui draf?"]);
  if (deciding && mentions(/\b(menunggu|nunggu|belum|berapa|mana|daftar)\b/))
    return session.role === "Pimpinan Daerah" || reviewer
      ? reply(approvalSummary(live), "melihat dokumen yang menunggu persetujuan Anda", ["/dashboard", draftsHref, "/kotak-masuk"])
      : reply(draftSummary(live), "melihat status persetujuan dokumen", [draftsHref, "/kotak-masuk"]);

  // Akun PD hanya menerima data PD-nya; jangan menyatakan PD lain belum mengirim.
  const units = findUnits(question, state.opd);
  const ranking = mentions(/\b(peringkat|ranking|tertinggi|terendah|terbaik|terburuk)\b/) || (mentions(/\b(skor|nilai)\b/) && units.length === 1);
  const sending = mentions(sends) && !finding && !warning && !packages;
  const unit = units.length === 1 ? units[0] : undefined;
  const others = text.trim().split(" ").some((w) => aliases[w] && !officials.includes(w) && aliases[w] !== session.opdId);
  if (!crossOpd(session) && !unit && (others || mentions(/\b(dinas|badan|inspektorat|setda|satpol)\b/)))
    return { purpose: "melihat data perangkat daerah", text: "Akun Anda hanya memuat data " + shortOf(state, session.opdId) + ". Data PD lain tidak tampil di sini.", links: [], suggestions: ["Apa yang belum dikirim PD saya?", "Tugas saya hari ini apa?"] };
  const scoped = unit && crossOpd(session) ? { ...live, unit: unit.id } : live;
  const readable = (href: string, code?: Reviewer["code"]) => pages.has(href) || wide || (!!reviewer && reviewer.code === code);

  if (finding) return readable("/apip", "D08") ? reply(findingSummary(scoped), "melihat temuan LHP", ["/apip"], pages.has("/apip") ? ["Tindak lanjut LHP"] : []) : undefined;
  if (warning) return readable("/early-warning") ? reply(warningSummary(scoped), "melihat peringatan dini yang aktif", ["/early-warning"]) : undefined;
  if (report && !mentions(/\b(lkpj|lkpd|lakip|lppd|apbdes)\b/)) {
    if (!readable("/evaluasi?tab=laporan", "D09")) return;
    const period = previousPeriod(live.today);
    const result = reply(reportSummary(scoped, period), "melihat status Laporan KSKK PD", ["/evaluasi?tab=laporan"], sender ? ["Kirim laporan KSKK PD"] : [])!;
    return { ...result, links: result.links.map((l) => ({ ...l, href: l.href + "&period=" + period })) };
  }
  const inVillage = mentions(/\bdesa\b/) && pages.has(flowHref(villagesSection));
  const groups = inVillage ? [] : groupsNamed(question);
  if (groups.length === 1 && (sending || mentions(/\b(tertahan|sampai mana|progres|status\w*|perkembangan|ditetapkan|terlambat|telat|selesai|menunggu|nunggu)\b/))) {
    const [group] = groups;
    const documents = group.id === "D01.04" ? planningDocumentsHref : group.id === "D01.02" ? renstraPage : undefined;
    if (reviewer && !group.id.startsWith(reviewer.code)) return {
      purpose: "melihat kiriman " + group.short, links: [], suggestions: ["PD mana yang belum mengirim?"],
      text: group.title + " diperiksa pada dimensi lain, jadi datanya tidak tampil di akun Anda.",
    };
    if (documents) return reply(progressSummary(scoped, documentStages.get(documents)!.filter((id) => group.id !== "D01.02" || id.startsWith("renstra-")), group.id === "D01.04", group.short),
      "melihat kemajuan " + group.short, [documents, group.href], ["Tenggat " + group.short, "Bukti " + group.short]);
    return reply(groupSummary(scoped, group.id, group.title), "melihat kiriman " + group.short, [group.href], ["Tenggat " + group.short, "Bukti " + group.short]);
  }
  if (mentions(/\b(menunggu|nunggu|belum|sudah)\b/) && mentions(/\b(verifikasi|diverifikasi|pemeriksaan|diperiksa|periksa)\b/) && !packages && !activity)
    return crossOpd(session) ? reply(inboxSummary(live), "melihat yang menunggu pemeriksaan Anda", ["/kotak-masuk", uploadsHref])
      : reply(checkingSummary(live), "melihat kiriman yang menunggu pemeriksaan", ["/tahapan-perencanaan", "/tahapan-pelaksanaan"]);
  if (sending) {
    const dimension = reviewer ?? dimensionIn(text), dimensionChecks = apbdChecks.filter((c) => !dimension || c.reviewers.includes(dimension));
    const target = mentions(/\bperencanaan\b/) && !dimension ? ["P", "Tahapan Perencanaan"] : mentions(/\bpelaksanaan\b/) ? ["L", "Tahapan Pelaksanaan"] : ["", "P1–P6 dan L1–L6"];
    const single = unit ?? (crossOpd(session) ? undefined : state.opd.find((o) => o.id === session.opdId));
    const hrefs = reviewer || session.role === "Pimpinan Daerah" ? ["/dashboard", uploadsHref] : ["/tahapan-perencanaan", "/tahapan-pelaksanaan"];
    if (single || target[0] || !crossOpd(session))
      return reply(deliveryOf(live, dimensionChecks.filter((c) => c.code.startsWith(target[0])), target[1], single?.id), "melihat dokumen yang sudah dan belum dikirim", hrefs,
        reviewer ? [] : [...(sender ? ["Cara mengirim bukti subkegiatan"] : []), "Titik pantau terdekat"]);
    return reply(overallDelivery(live, dimension), "melihat PD yang sudah dan belum mengirim data", hrefs,
      visibleChecks(session).length ? apbdPhases.filter((p) => p.checks.some((c) => dimensionChecks.some((d) => d.code === c.code))).slice(0, 3).map((p) => "PD mana yang belum mengirim " + p.id + "?") : []);
  }
  if (mentions(/\b(selisih|deviasi)\b/) && mentions(/\b(fisik|keuangan|anggaran)\b/) && readable("/monitoring"))
    return reply(gapSummary(scoped), "membandingkan realisasi fisik dan keuangan", ["/scorecard", "/monitoring"]);
  if (ranking && reviewer && !pages.has("/scorecard")) return {
    purpose: "melihat nilai dan peringkat PD", suggestions: [dataQuestion(pages.label(recapHref) ?? "Penilaian dimensi")], links: link(recapHref),
    text: "Nilai dan peringkat KSKK seluruh dimensi tidak tampil di akun pemeriksa. Anda dapat melihat penilaian dimensi " + reviewer.title + ".",
  };
  if (ranking && (wide || pages.has("/scorecard") || pages.has("/evaluasi?tab=tren")))
    return reply(scorecardSummary(scoped, mentions(/\b(terendah|terburuk|rendah)\b/)), "melihat nilai dan peringkat PD", ["/scorecard", "/evaluasi?tab=peringkat"]);
  if (packages) return readable("/pengadaan") ? reply(procurementSummary(scoped), "melihat paket pengadaan", ["/pengadaan"], pages.has("/pengadaan") ? ["Tambah paket pengadaan"] : []) : undefined;
  if (inVillage) return reply(villageSummary(scoped), "melihat laporan desa", [flowHref(villagesSection)]);
  if (activity) return readable("/monitoring") ? reply(activitySummary(scoped), "melihat keadaan kegiatan", ["/monitoring", "/perencanaan"]) : undefined;
  if (unit && wide) return reply(unitProfile(live, unit), "melihat keadaan " + unit.short, ["/scorecard", "/evaluasi?tab=laporan"],
    ["Dokumen " + unit.short + " yang belum dikirim"]);
  if (unit && reviewer) return reply(dimensionProfile(live, unit, reviewer), "melihat keadaan " + unit.short, ["/dashboard", uploadsHref],
    visibleChecks(session).length ? ["Dokumen " + unit.short + " yang belum dikirim"] : []);
  if (mentions(/\b(tugas|pekerjaan|tindakan|kerjakan|dikerjakan|menunggu saya)\b/) || (mentions(/\bharus\b/) && mentions(/\bsaya\b/)))
    return reply(inboxSummary(live), "melihat pekerjaan yang menunggu", ["/kotak-masuk"], ["Titik pantau terdekat"]);
}
