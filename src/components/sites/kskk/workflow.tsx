"use client";
import { PdSelect, usePdFilter } from "./pd-filter";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  FileCheck2,
  FileText,
  Hourglass,
  Inbox as InboxIcon,
  Lock,
  LockOpen,
  PenLine,
  Send,
  Settings2,
  Upload,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { useStore, date } from "./store";
import { EvidenceFiles } from "./evidence";
import { ReviewerUploads } from "./reviewer-uploads";
import { WorkTimeline } from "./timeline";
import { WorkflowJourney } from "./journey";
import { CalendarYearOptions } from "./calendar";
import { FilePicker, fileSize } from "./upload";
import { errorMessage, persistState, uploadEvidence } from "@/lib/supabase/repository";
import {
  Field,
  KPIs,
  Modal,
  PageHeader,
  Progress,
  Status,
  Table,
} from "./shared";
import {
  calendarHref,
  canAttachDocument,
  canEditDocument,
  crossOpd,
  cycleLabel,
  decidedElsewhere,
  documentActions,
  hasStageRole,
  inbox,
  isController,
  monthNames,
  nextOpd,
  documentName,
  pdfOnly,
  pendingRole,
  phases,
  planningDocumentsHref,
  roleLabel,
  cycleFor,
  slotFor,
  stageRoleLabels,
  stageTiming,
  todayWita,
  villagesHref,
  villageTally,
  workSlots,
  type Slot,
  type Transition,
} from "@/lib/kskk/workflow";
import { reviewerFor, reviewers } from "@/lib/kskk/reviewers";
import type {
  Stage,
  StageDocument,
  StageRole,
} from "@/lib/supabase/types";

const responsibilities: Record<string, string> = {
  "Pimpinan Daerah":
    "Menerbitkan SE Penyusunan Renja; membuka Rancangan Akhir Renja PD yang diajukan Bappeda dan menetapkannya melalui Keputusan Bupati; menetapkan dokumen daerah (Perbup, Kepbup); serta memutuskan penghargaan dan sanksi.",
  "Sekretaris Daerah":
    "Memantau seluruh perangkat daerah, menyusun dan menetapkan SOP penyusunan Renja PD setelah SE Bupati terbit, serta melihat hasil evaluasi, penghargaan, dan sanksi.",
  "Admin KSKK":
    "Administrator sistem. Dapat bertindak untuk semua peran; setiap tindakan tercatat atas nama akun Anda.",
  ...Object.fromEntries(reviewers.map((r) => [
    r.role, `${r.office} memeriksa bukti, mengembalikan atau memverifikasi catatan, dan menilai dimensi ${r.title} untuk seluruh perangkat daerah.`,
  ])),
  Bappeda:
    "Memverifikasi Rancangan Akhir Renja PD terhadap RKPD lalu mengajukannya kepada Bupati untuk ditetapkan; menyusun RKPD, Pokir, LAKIP, LPPD, dan LKPJ.",
  "BPKAD/TAPD":
    "Memimpin SSH, KUA-PPAS, pembahasan RKA, DPA, rekonsiliasi, dan konsolidasi LKPD.",
  "Inspektorat/APIP":
    "Mereviu RKA, RUP, HPS, LAKIP, dan LPPD; mengelola temuan dan tindak lanjut LHP.",
  "Kepala OPD":
    "Membentuk Tim Penyusun Renja PD (mengunggah dan menetapkan SK Tim), menetapkan Rancangan Awal Renja PD, mengunggah Rancangan Akhir setelah Forum Konsultasi Publik & Musrenbang, menetapkan dokumen internal PD lain, mengirim Laporan KSKK PD, dan memastikan tindak lanjut peringatan.",
  "Operator OPD":
    "Sebagai Tim Penyusun Renja PD, menyusun dan mengajukan Rancangan Awal Renja PD kepada Kepala PD. Juga menyusun dokumen tahapan lain, mengisi progres dan bukti dukung, serta menindaklanjuti peringatan PD Anda.",
  "Tim Penyusun Renja":
    "Anggota tambahan Tim Penyusun Renja PD: menyusun Rancangan Awal Renja PD berpedoman pada Renstra PD setelah SK Tim Penyusun ditetapkan, lalu mengajukannya kepada Kepala PD untuk ditetapkan.",
};
export const countdown = (slot: Pick<Slot, "days" | "late" | "status">) => {
  if (slot.days === null) return null;
  if (slot.status === "Ditetapkan")
    return slot.late ? (
      <span className="countdown late">Ditetapkan terlambat</span>
    ) : (
      <span className="countdown safe">Tepat waktu</span>
    );
  return (
    <span
      className={`countdown ${slot.days < 0 ? "late" : slot.days <= 7 ? "near" : "safe"}`}
    >
      {slot.days < 0
        ? `${-slot.days} hari terlambat`
        : slot.days === 0
          ? "Hari ini"
          : `${slot.days} hari lagi`}
    </span>
  );
};
const flow = (stage: Stage) =>
  [stage.author, stage.verifier, stage.approver]
    .filter((r): r is StageRole => !!r)
    .map((r) => stageRoleLabels[r])
    .join(" → ");

/**
 * Alur Kerja KSKK: gambaran tahap dan timeline pengerjaan. Daftar tugas ada di Kotak Masuk; Kalender tahapan
 * berada di menu tersendiri (/kalender).
 */
export function WorkflowPage() {
  const params = useSearchParams();
  const router = useRouter();
  // Tautan lama diteruskan: ?tab=kalender ke Kalender KSKK, dan ?doc= (mis. dari notifikasi) ke Kotak Masuk.
  const doc = params.get("doc");
  const legacy = params.get("tab") === "kalender";
  useEffect(() => {
    if (doc) {
      router.replace(`/kotak-masuk?doc=${encodeURIComponent(doc)}`);
      return;
    }
    if (!legacy) return;
    const next = new URLSearchParams(params.toString());
    next.delete("tab");
    const search = next.toString();
    router.replace(search ? `${calendarHref}?${search}` : calendarHref);
  }, [doc, legacy, params, router]);
  if (legacy || doc) return null;
  return (
    <>
      <PageHeader
        title="Alur Kerja KSKK"
        description="Ikuti alur pedoman dari perencanaan, penganggaran, dan pelaksanaan hingga monev, evaluasi, serta pertanggungjawaban. Buka setiap tahap untuk melihat tugas, dokumen, dan penanggung jawabnya."
        actions={
          <>
            <Link className="btn" href={calendarHref}>
              <CalendarDays size={15} />
              Kalender KSKK
            </Link>
            <Link className="btn" href={planningDocumentsHref}>
              <FileCheck2 size={15} />
              Dokumen Perencanaan
            </Link>
          </>
        }
      />
      <WorkflowJourney />
      <WorkTimeline />
      <InboxLink />
    </>
  );
}

/** Satu baris menuju Kotak Masuk, agar daftar tugas tidak tampil dua kali. */
function InboxLink() {
  const { state, session } = useStore();
  const { unit } = usePdFilter();
  if (!session) return null;
  const count = inbox(state, session, undefined, unit).length;
  return (
    <Link className="panel inbox-link" href="/kotak-masuk">
      <InboxIcon size={20} />
      <span>
        <strong>{count ? `${count} tindakan menunggu Anda` : "Tidak ada tindakan yang menunggu Anda"}</strong>
        <small>Kerjakan dari Kotak Masuk, diurutkan dari tenggat terdekat.</small>
      </span>
      <ChevronRight size={16} />
    </Link>
  );
}

/** Kotak Masuk: yang menunggu akun ini saja, tanpa timeline Alur Kerja. */
export function InboxPage() {
  const { session } = useStore();
  const params = useSearchParams();
  const reviewer = reviewerFor(session?.role);
  if (reviewer && params.get("tab") === "unggahan")
    return <ReviewerUploads reviewer={reviewer} />;
  if (reviewer)
    return (
      <>
        <PageHeader title="Menunggu pemeriksaan" description="Buka catatan untuk memeriksa bukti yang dikirim." />
        <InboxList showFilter />
        {reviewer.code === "D01" && <LinkedDocument />}
      </>
    );
  return (
    <>
      <PageHeader
        title="Kotak Masuk"
        description="Dokumen, laporan, dan usulan yang menunggu tindakan akun Anda."
        actions={
          <Link className="btn" href="/alur-kerja">
            <Workflow size={15} />
            Alur Kerja KSKK
          </Link>
        }
      />
      <InboxList showFilter />
      <LinkedDocument />
    </>
  );
}

/** Dokumen yang dibuka lewat tautan ?doc= pada Alur Kerja atau Kotak Masuk. */
function LinkedDocument() {
  const { state } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const docId = params.get("doc");
  if (!docId) return null;
  const linked = state.stageDocuments.find((d) => d.id === docId);
  return (
    <StageModal
      key={docId}
      stageId={linked?.stageId ?? ""}
      year={linked?.year ?? ""}
      opdId={linked?.opdId ?? null}
      missing={!linked}
      onClose={() => {
        const next = new URLSearchParams(params.toString());
        next.delete("doc");
        const search = next.toString();
        router.replace(search ? `${pathname}?${search}` : pathname, {
          scroll: false,
        });
      }}
    />
  );
}

/** Kalender KSKK: timeline tahapan pedoman yang bertenggat pada tahun kerja pilihan. */
export function CalendarPage() {
  return (
    <>
      <PageHeader
        title="Kalender Tahapan KSKK"
        description="Timeline pengerjaan tahapan pedoman: perencanaan dan penganggaran untuk tahun anggaran berikutnya, pelaksanaan tahun berjalan, dan pelaporan tahun sebelumnya."
        actions={
          <Link className="btn" href={planningDocumentsHref}>
            <FileCheck2 size={15} />
            Dokumen Perencanaan
          </Link>
        }
      />
      <Calendar />
    </>
  );
}

function InboxList({ showFilter = false }: { showFilter?: boolean }) {
  const { state, session } = useStore();
  const { unit, locked } = usePdFilter();
  const today = todayWita();
  const items = inbox(state, session, today, unit);
  if (!session) return null;
  return (
    <>
      <div className="info-banner workflow-role">
        <InboxIcon size={20} />
        <div>
          <strong>Masuk sebagai {roleLabel(session.role)}</strong>
          <p>{responsibilities[session.role]}</p>
        </div>
      </div>
      {showFilter && !locked && (
        <div className="filters">
          <label>Perangkat Daerah<PdSelect /></label>
        </div>
      )}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              Perlu tindakan Anda <span className="count-pill">{items.length}</span>
            </h2>
            <p>Diurutkan dari tenggat terdekat.</p>
          </div>
        </div>
        <div className="inbox-list">
          {items.map((item) => {
            const days = item.deadline
              ? Math.round(
                  (Date.parse(item.deadline) - Date.parse(today)) / 86400000,
                )
              : null;
            return (
              <Link
                className="inbox-item"
                key={item.key}
                href={item.href}
              >
                <span className={`inbox-kind kind-${item.kind}`}>
                  {item.kind}
                </span>
                <span className="inbox-text">
                  <strong>{item.title}</strong>
                  <small>{item.subtitle}</small>
                </span>
                {item.deadline && (
                  <span className="inbox-deadline">
                    <small>{date(item.deadline)}</small>
                    {countdown({ days, late: days! < 0, status: "Draf" })}
                  </span>
                )}
                <span className="inbox-action">
                  {item.action}
                  <ChevronRight size={14} />
                </span>
              </Link>
            );
          })}
          {!items.length && (
            <p className="empty inbox-empty">
              Tidak ada dokumen atau laporan yang menunggu Anda.
              {!reviewerFor(session.role) && " Lihat Kalender KSKK untuk tahapan berikutnya."}
            </p>
          )}
        </div>
      </section>
    </>
  );
}

function Calendar() {
  const { state, session } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const own = !crossOpd(session) ? (session?.opdId ?? "") : "";
  // workYear menyaring kalender; year pada tautan tahapan tetap berarti siklus TA dokumen.
  const requested = params.get("workYear") ?? "";
  const work = /^[1-9]\d{3}$/.test(requested) ? requested : state.settings.year;
  const linked = state.stages.find(
    (s) => s.id === params.get("stage") && s.scope !== "desa",
  );
  const cycle = params.get("year");
  const [unit, setUnit] = useState(own || params.get("opd") || "");
  const [phase, setPhase] = useState("");
  const [open, setOpen] = useState<{
    stageId: string;
    opdId: string | null;
    year: string;
  } | null>(() =>
    linked
      ? {
          stageId: linked.id,
          opdId: params.get("opd"),
          year: cycle ?? cycleFor(linked, work),
        }
      : null,
  );
  const [overview, setOverview] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<Stage | null>(null);
  const today = todayWita();
  const opdIds = unit ? [unit] : state.opd.map((o) => o.id);
  const stages = state.stages.filter((s) => !phase || s.phase === phase);
  const slots = workSlots({ ...state, stages }, work, opdIds, today);
  const documents = slots.filter((s) => !s.stage.workspace);
  const villages = state.villages.filter((v) => !unit || v.opdId === unit);
  // Dokumen lima tahunan hanya tampil pada tahun tenggatnya.
  const shown = (stage: Stage) =>
    stage.scope === "desa" || slots.some((s) => s.stage === stage);
  const yearOf = (stage: Stage) =>
    slots.find((s) => s.stage === stage)?.year ?? cycleFor(stage, work);
  const controller = isController(session);
  return (
    <>
      <div className="filters">
        <label>
          Tahun Kerja
          <select
            aria-label="Tahun Kerja"
            value={work}
            onChange={(e) => {
              const next = new URLSearchParams(params.toString());
              next.set("workYear", e.target.value);
              next.delete("stage");
              next.delete("year");
              setOpen(null);
              setOverview(null);
              setSchedule(null);
              router.replace(`${calendarHref}?${next}`, { scroll: false });
            }}
          >
            <CalendarYearOptions value={work} />
          </select>
        </label>
        <label>
          Perangkat Daerah
          <select
            aria-label="Perangkat Daerah"
            value={unit}
            disabled={!!own}
            onChange={(e) => setUnit(e.target.value)}
          >
            <option value="">Seluruh OPD (ringkasan)</option>
            {state.opd.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fase
          <select
            aria-label="Fase"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
          >
            <option value="">Semua fase</option>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <KPIs
        items={[
          ["Dokumen tahapan", documents.length, `Bertenggat tahun ${work}`],
          [
            "Ditetapkan",
            documents.filter((s) => s.status === "Ditetapkan").length,
          ],
          [
            "Dalam proses",
            documents.filter((s) =>
              ["Draf", "Diajukan", "Revisi", "Diverifikasi"].includes(s.status),
            ).length,
          ],
          [
            "Terlambat",
            documents.filter((s) => s.late && s.status !== "Ditetapkan").length,
            "Melewati tenggat, belum ditetapkan",
          ],
        ]}
      />
      {phases
        .filter((p) => !phase || p.id === phase)
        .map((p) => {
          const rows = stages.filter((s) => s.phase === p.id && shown(s));
          if (!rows.length) return null;
          const cycles = new Intl.ListFormat("id-ID").format(
            [...new Set(rows.map((s) => cycleLabel(s, yearOf(s))))].sort().reverse(),
          );
          return (
            <section className="panel workflow-phase" key={p.id}>
              <div className="panel-heading">
                <div>
                  <h2>
                    {p.label} <span className="count-pill">{p.chapter}</span>
                  </h2>
                  <p>
                    {p.id === "pelaporan"
                      ? `Pertanggungjawaban ${cycles}, dilaksanakan ${work}.`
                      : p.id === "pelaksanaan"
                        ? `Persiapan dan pelaksanaan ${cycles} yang bertenggat ${work}.`
                        : `Disiapkan pada ${work} untuk ${cycles}.`}
                  </p>
                </div>
                {p.id === "perencanaan" && (
                  <Link className="text-btn" href={planningDocumentsHref}>
                    Unggah dokumen Renja di Dokumen Perencanaan
                    <ArrowRight size={13} />
                  </Link>
                )}
              </div>
              <Table
                headers={[
                  "Rujukan",
                  "Tahapan / Keluaran",
                  "Penyusun → Penetap",
                  "Tenggat",
                  "Status",
                  "Aksi",
                ]}
              >
                {rows.map((stage) => {
                  const year = yearOf(stage);
                  const tally =
                    stage.scope === "desa"
                      ? villageTally(state, stage, year, villages, today)
                      : null;
                  const targets = stage.scope === "daerah" ? [null] : opdIds;
                  const stageSlots = slots.filter((s) => s.stage === stage);
                  const single =
                    !tally && targets.length === 1 ? stageSlots[0] : null;
                  const deadline = tally
                    ? tally.deadline
                    : (stageSlots[0]?.deadline ?? null);
                  return (
                    <tr key={stage.id}>
                      <td>
                        <strong className="ref">{stage.reference}</strong>
                        <small>Bab {stage.dimension}</small>
                      </td>
                      <td>
                        <strong>{stage.name}</strong>
                        <small>{stage.output}</small>
                        {stage.prerequisites.length > 0 && (
                          <small>
                            Prasyarat:{" "}
                            {stage.prerequisites
                              .map(
                                (id) =>
                                  state.stages.find((s) => s.id === id)?.name ?? id,
                              )
                              .join(", ")}
                          </small>
                        )}
                      </td>
                      <td>
                        {flow(stage)}
                        <small>
                          {stage.scope === "daerah"
                            ? "Se-kabupaten"
                            : stage.scope === "desa"
                              ? "Per desa, dicatat PD pembina"
                              : "Per perangkat daerah"}
                        </small>
                      </td>
                      <td>
                        {deadline
                          ? date(deadline)
                          : stageTiming(stage, undefined, state.stages)}
                        <small>Siklus {cycleLabel(stage, year)}</small>
                        {stage.dueNote && <small>{stage.dueNote}</small>}
                        {single && <div>{countdown(single)}</div>}
                      </td>
                      <td>
                        {tally ? (
                          <VillageAggregate tally={tally} />
                        ) : single ? (
                          <>
                            <Status value={single.status} />
                            {single.gate.unlocked && !stage.workspace && (
                              <small>Dibuka Administrator</small>
                            )}
                          </>
                        ) : (
                          <Aggregate slots={stageSlots} />
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          {tally ? (
                            <Link className="text-btn" href={villagesHref(year)}>
                              Per desa
                              <ChevronRight size={13} />
                            </Link>
                          ) : stage.workspace ? (
                            single?.status === "Terbuka" ? (
                              <Link className="text-btn" href={stage.workspace}>
                                Buka ruang kerja
                                <ArrowRight size={13} />
                              </Link>
                            ) : single ? (
                              <button
                                className="text-btn"
                                onClick={() =>
                                  setOpen({ stageId: stage.id, opdId: single.opdId, year: single.year })
                                }
                              >
                                Lihat prasyarat
                              </button>
                            ) : (
                              <button
                                className="text-btn"
                                onClick={() => setOverview(stage.id)}
                              >
                                Per OPD
                              </button>
                            )
                          ) : single ? (
                            <button
                              className="text-btn"
                              onClick={() =>
                                setOpen({ stageId: stage.id, opdId: single.opdId, year: single.year })
                              }
                            >
                              {single.document ? "Buka" : "Detail"}
                              <ChevronRight size={13} />
                            </button>
                          ) : (
                            <button
                              className="text-btn"
                              onClick={() => setOverview(stage.id)}
                            >
                              Per OPD
                              <ChevronRight size={13} />
                            </button>
                          )}
                          {controller && (
                            <button
                              className="text-btn"
                              aria-label={`Atur tenggat ${stage.name}`}
                              title="Atur tenggat"
                              onClick={() => setSchedule(stage)}
                            >
                              <Settings2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </Table>
            </section>
          );
        })}
      <p className="helper">
        Kalender menampilkan pekerjaan yang bertenggat pada tahun kerja {work}.
        Tenggat mengikuti Lampiran Pedoman KSKK: perencanaan dan penganggaran
        disusun setahun sebelumnya (TA {Number(work) + 1}), pelaksanaan pada
        tahun berjalan (TA {work}), dan pelaporan setahun sesudahnya (TA{" "}
        {Number(work) - 1}). RPJMD dan Renstra PD disusun sekali per masa jabatan
        kepala daerah dan hanya tampil pada tahun tenggatnya. Tahapan tanpa
        tanggal mengikuti jadwal yang diumumkan TAPD atau DPRD. Administrator
        dapat mengatur tenggat dan membuka paksa tahapan dengan alasan tercatat.
      </p>
      {overview && (
        <OverviewModal
          stage={state.stages.find((s) => s.id === overview)!}
          year={yearOf(state.stages.find((s) => s.id === overview)!)}
          onOpen={(opdId) => {
            setOverview(null);
            setOpen({
              stageId: overview,
              opdId,
              year: yearOf(state.stages.find((s) => s.id === overview)!),
            });
          }}
          onClose={() => setOverview(null)}
        />
      )}
      {open && (
        <StageModal
          stageId={open.stageId}
          year={open.year}
          opdId={open.opdId}
          onClose={() => setOpen(null)}
        />
      )}
      {schedule && (
        <ScheduleModal stage={schedule} onClose={() => setSchedule(null)} />
      )}
    </>
  );
}

/** Rekap laporan desa untuk satu tahapan desa. */
export function VillageAggregate({ tally }: { tally: ReturnType<typeof villageTally> }) {
  if (!tally.total) return <small>Belum ada desa terdaftar</small>;
  return (
    <span className="aggregate">
      <b>
        {tally.reported}/{tally.total}
      </b>{" "}
      desa dilaporkan
      <Progress value={(tally.reported / tally.total) * 100} />
      {tally.late > 0 && <small>{tally.late} terlambat</small>}
    </span>
  );
}

export function Aggregate({ slots }: { slots: Slot[] }) {
  const done = slots.filter((s) => s.status === "Ditetapkan").length;
  const late = slots.filter((s) => s.late && s.status !== "Ditetapkan").length;
  const locked = slots.filter((s) => s.status === "Terkunci").length;
  const open = slots.filter((s) => s.status === "Terbuka").length;
  if (slots[0]?.stage.workspace)
    return (
      <span className="aggregate">
        <b>
          {open}/{slots.length}
        </b>{" "}
        terbuka
      </span>
    );
  return (
    <span className="aggregate">
      <b>
        {done}/{slots.length}
      </b>{" "}
      ditetapkan
      <Progress value={slots.length ? (done / slots.length) * 100 : 0} />
      <small>
        {late ? `${late} terlambat` : ""}
        {late && locked ? " · " : ""}
        {locked ? `${locked} terkunci` : ""}
      </small>
    </span>
  );
}

export function OverviewModal({
  stage,
  year,
  onOpen,
  onClose,
}: {
  stage: Stage;
  year: string;
  onOpen: (opdId: string) => void;
  onClose: () => void;
}) {
  const { state } = useStore();
  return (
    <Modal title={`${stage.name} · ${cycleLabel(stage, year)}`} onClose={onClose} wide>
      <p className="muted">{stage.output}</p>
      <Table headers={["Perangkat Daerah", "Status", "Tenggat", "Menunggu", ""]}>
        {state.opd.map((o) => {
          const slot = slotFor(state, stage, year, o.id);
          const role = stage.workspace ? null : pendingRole(stage, slot.document);
          return (
            <tr key={o.id}>
              <td>
                <strong>{o.short}</strong>
              </td>
              <td>
                <Status value={slot.status} />
              </td>
              <td>{countdown(slot) ?? "—"}</td>
              <td>
                {slot.status === "Terkunci"
                  ? "Prasyarat"
                  : slot.status === "Ditetapkan" || !role
                    ? "—"
                    : stageRoleLabels[role]}
              </td>
              <td>
                <button className="text-btn" onClick={() => onOpen(o.id)}>
                  Buka
                  <ChevronRight size={13} />
                </button>
              </td>
            </tr>
          );
        })}
      </Table>
    </Modal>
  );
}

export function StageModal({
  stageId,
  year,
  opdId: openedOpdId,
  missing = false,
  onClose,
}: {
  stageId: string;
  year: string;
  opdId: string | null;
  missing?: boolean;
  onClose: () => void;
}) {
  const { state, session } = useStore();
  // PD yang dituju lewat "lanjut ke PD berikutnya"; jendela tetap terbuka pada tahapan yang sama.
  const [movedTo, setMovedTo] = useState<string | null>(null);
  const { unit: selectedPd } = usePdFilter();
  const opdId = movedTo ?? openedOpdId;
  const stage = state.stages.find((s) => s.id === stageId);
  if (missing || !stage)
    return (
      <Modal title="Dokumen tidak ditemukan" onClose={onClose}>
        <p>
          Dokumen tidak tersedia atau akun Anda tidak memiliki akses. Muat ulang
          data bila dokumen baru saja dibuat.
        </p>
      </Modal>
    );
  const slot = slotFor(state, stage, year, opdId);
  const unit = opdId
    ? (state.opd.find((o) => o.id === opdId)?.short ?? opdId)
    : "Kabupaten";
  return (
    <Modal
      key={opdId}
      title={`${stage.name} · ${unit} · ${cycleLabel(stage, year)}`}
      onClose={onClose}
      medium
    >
      <dl className="doc-facts">
        <div>
          <dt>{stage.workspace ? "Keluaran" : "Dokumen"}</dt>
          <dd>{pdfOnly(stage) ? documentName(stage) : stage.output}</dd>
        </div>
        <div>
          <dt>Batas waktu</dt>
          <dd>
            {slot.deadline
              ? date(slot.deadline)
              : stageTiming(stage, undefined, state.stages)}
            {slot.status !== "Terkunci" && countdown(slot)}
          </dd>
        </div>
        {stage.dueNote && <p>{stage.dueNote}</p>}
      </dl>
      <Stepper stage={stage} slot={slot} files={documentFiles(state, slot.document)} />
      {slot.gate.unlocked && (
        <div className="info-banner">
          <LockOpen size={18} />
          <div>
            <strong>Dibuka paksa oleh Administrator</strong>
            <p>
              {state.stageUnlocks
                .filter(
                  (u) =>
                    u.stageId === stage.id &&
                    u.year === year &&
                    (u.opdId == null || u.opdId === opdId),
                )
                .map((u) => u.reason)
                .join(" · ")}
            </p>
          </div>
        </div>
      )}
      {slot.document ? (
        <DocumentPanel
          stage={stage}
          doc={slot.document}
          unit={unit}
          next={selectedPd ? null : nextOpd(state, stage, year, opdId, session)}
          onNext={setMovedTo}
        />
      ) : slot.status === "Terkunci" ? (
        <Locked slot={slot} />
      ) : stage.workspace ? (
        <div className="form-actions">
          <Link className="btn primary" href={stage.workspace}>
            Buka ruang kerja {stage.name}
          </Link>
        </div>
      ) : hasStageRole(session, stage.author, opdId) ? (
        <StartDocument stage={stage} year={year} opdId={opdId} unit={unit} />
      ) : (
        <Guide
          tone="wait"
          icon={Hourglass}
          title={`Menunggu ${stageRoleLabels[stage.author]} mengunggah dokumen`}
        >
          <p>Tidak ada yang perlu Anda lakukan pada langkah ini.</p>
        </Guide>
      )}
    </Modal>
  );
}

/** Jumlah berkas dokumen, termasuk berkas dokumen asalnya (Penetapan Renja PD). */
const documentFiles = (
  state: { stageDocuments: StageDocument[] },
  doc: StageDocument | undefined,
) =>
  doc
    ? doc.evidence.length +
      (state.stageDocuments.find((d) => d.id === doc.sourceId)?.evidence.length ?? 0)
    : 0;
/** Penyusun menetapkan sendiri dokumennya (mis. SK Tim oleh Kepala PD), tanpa perlu diajukan. */
const selfApproved = (stage: Stage) =>
  !stage.verifier && stage.author === stage.approver;

/** Perjalanan dokumen: apa yang dilakukan, oleh siapa, dan sekarang sampai di mana. */
function Stepper({ stage, slot, files }: { stage: Stage; slot: Slot; files: number }) {
  if (stage.workspace) return null;
  const path: { id: string; label: string; role: StageRole }[] = [
    { id: "unggah", label: "Unggah berkas", role: stage.author },
    ...(selfApproved(stage)
      ? []
      : [{ id: "ajukan", label: "Ajukan", role: stage.author }]),
    ...(stage.verifier
      ? [{ id: "verifikasi", label: "Diverifikasi", role: stage.verifier }]
      : []),
    { id: "tetapkan", label: "Ditetapkan", role: stage.approver },
  ];
  const drafting = !files ? "unggah" : selfApproved(stage) ? "tetapkan" : "ajukan";
  const current: Partial<Record<Slot["status"], string>> = {
    "Belum dimulai": "unggah",
    Draf: drafting,
    Revisi: drafting,
    Diajukan: stage.verifier ? "verifikasi" : "tetapkan",
    Diverifikasi: "tetapkan",
  };
  const done = slot.status === "Ditetapkan";
  const position = path.findIndex((s) => s.id === current[slot.status]);
  return (
    <ol className="stepper" aria-label="Perjalanan dokumen">
      {path.map((s, i) => (
        <li
          key={s.id}
          className={done || i < position ? "done" : i === position ? "current" : ""}
          aria-current={i === position ? "step" : undefined}
        >
          <span>{done || i < position ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
          <div>
            <strong>{s.label}</strong>
            <small>{stageRoleLabels[s.role]}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Kotak penjelas di atas dokumen: keadaannya sekarang dan apa yang perlu dilakukan. */
export function Guide({
  tone,
  icon: Icon,
  title,
  children,
}: {
  tone: "todo" | "fix" | "wait" | "done";
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={`guide guide-${tone}`}>
      <Icon size={24} />
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </div>
  );
}

function DocumentGuide({
  stage,
  doc,
  files,
  editable,
  main,
}: {
  stage: Stage;
  doc: StageDocument;
  files: number;
  editable: boolean;
  main: Transition | undefined;
}) {
  const waiting = pendingRole(stage, doc);
  const who = waiting ? stageRoleLabels[waiting] : "";
  if (doc.status === "Ditetapkan")
    return (
      <Guide tone="done" icon={CircleCheck} title="Dokumen sudah ditetapkan">
        {doc.decreeNumber && <p>Nomor penetapan: {doc.decreeNumber}</p>}
        <p>Langkah ini selesai. Dokumen terkunci dan tidak dapat diubah lagi.</p>
      </Guide>
    );
  if (doc.status === "Revisi")
    return (
      <Guide tone="fix" icon={PenLine} title="Dokumen perlu diperbaiki">
        {doc.reviewNote && <blockquote>{doc.reviewNote}</blockquote>}
        {editable ? (
          <p>
            Hapus berkas yang lama, unggah berkas yang sudah diperbaiki, lalu tekan{" "}
            <b>{main?.label}</b>.
          </p>
        ) : (
          <p>Menunggu {who} memperbaiki dokumen ini.</p>
        )}
      </Guide>
    );
  if (doc.status === "Draf" && editable)
    return files ? (
      <Guide
        tone="todo"
        icon={Send}
        title={`Berkas sudah tersimpan, tetapi belum ${selfApproved(stage) ? "ditetapkan" : "diajukan"}`}
      >
        <p>
          Satu langkah lagi: pastikan berkasnya sudah benar, lalu tekan{" "}
          <b>{main?.label}</b>.
        </p>
      </Guide>
    ) : (
      <Guide tone="todo" icon={Upload} title="Berkas dokumen belum diunggah">
        <p>Pilih berkasnya di bawah ini. Setelah itu dokumen bisa dilanjutkan.</p>
      </Guide>
    );
  if (main)
    return (
      <Guide tone="todo" icon={FileCheck2} title="Dokumen ini menunggu keputusan Anda">
        <p>
          Buka dan periksa berkasnya, lalu tekan <b>{main.label}</b>. Bila ada yang
          keliru, kembalikan beserta catatannya.
        </p>
      </Guide>
    );
  return (
    <Guide
      tone="wait"
      icon={Hourglass}
      title={
        doc.status === "Draf"
          ? `${who} sedang menyiapkan dokumen ini`
          : `Dokumen sudah diajukan, menunggu ${who}`
      }
    >
      <p>Tidak ada yang perlu Anda lakukan saat ini.</p>
    </Guide>
  );
}

function Locked({ slot }: { slot: Slot }) {
  const { state, session, setState, notify, saving } = useStore();
  const [scope, setScope] = useState<"one" | "all">("one");
  return (
    <>
      <div className="info-banner locked-banner">
        <Lock size={20} />
        <div>
          <strong>Langkah ini belum bisa dikerjakan</strong>
          <p>Langkah ini terbuka otomatis setelah dokumen berikut ditetapkan:</p>
          <ul>
            {slot.gate.missing.map(({ stage, opdIds }) => (
              <li key={stage.id}>
                {stage.name}
                {opdIds.length > 0 &&
                  ` · ${opdIds.length === state.opd.length ? "seluruh OPD" : opdIds.map((id) => state.opd.find((o) => o.id === id)?.short ?? id).join(", ")}`}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {isController(session) && (
        <form
          className="unlock-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason"));
            if (
              await setState((s) => ({
                ...s,
                stageUnlocks: [
                  ...s.stageUnlocks,
                  {
                    id: crypto.randomUUID(),
                    stageId: slot.stage.id,
                    year: slot.year,
                    opdId: scope === "all" ? null : slot.opdId,
                    reason,
                  },
                ],
              }))
            )
              notify("Tahapan dibuka. Alasan tercatat di jejak audit.");
          }}
        >
          <h3>Buka paksa tahapan</h3>
          <Field label="Alasan pembukaan (tercatat)">
            <textarea name="reason" required minLength={5} maxLength={500} />
          </Field>
          {slot.opdId && (
            <Field label="Berlaku untuk">
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as "one" | "all")}
              >
                <option value="one">
                  {state.opd.find((o) => o.id === slot.opdId)?.short} saja
                </option>
                <option value="all">Seluruh perangkat daerah</option>
              </select>
            </Field>
          )}
          <div className="form-actions">
            <button className="btn orange" disabled={saving}>
              <LockOpen size={15} />
              Buka tahapan
            </button>
          </div>
        </form>
      )}
    </>
  );
}

/** Langkah pertama penyusun: pilih berkas, periksa, unggah. Judul dan catatan sudah terisi. */
function StartDocument({
  stage,
  year,
  opdId,
  unit,
}: {
  stage: Stage;
  year: string;
  opdId: string | null;
  unit: string;
}) {
  const { state, run, notify } = useStore();
  const pdf = pdfOnly(stage);
  const name = documentName(stage);
  const title = `${name} ${unit === "Kabupaten" ? "" : unit + " "}${cycleLabel(stage, year)}`;
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        const f = new FormData(e.currentTarget);
        const doc: StageDocument = {
          id: crypto.randomUUID(),
          stageId: stage.id,
          year,
          opdId,
          title: String(f.get("title")).trim() || title,
          note: String(f.get("note")),
          reviewNote: "",
          decreeNumber: "",
          status: "Draf",
          history: [],
          evidence: [],
        };
        setBusy(true);
        // Draf harus tersimpan dulu: metadata berkas merujuk ke dokumen ini. Bila berkasnya gagal,
        // draf tetap dimuat agar unggahan bisa diulang dari sana.
        let failure: unknown = null;
        const ok = await run(async () => {
          await persistState(state, {
            ...state,
            stageDocuments: [...state.stageDocuments, doc],
          });
          await uploadEvidence(file, { documentId: doc.id }).catch((error) => {
            failure = error;
          });
        });
        setBusy(false);
        if (ok)
          notify(
            failure
              ? `Berkas gagal diunggah. Silakan unggah lagi. (${errorMessage(failure)})`
              : `${file.name} diunggah.`,
          );
      }}
    >
      {file && !busy ? (
        <div className="picked-file">
          <span className="file-icon">
            <FileText size={22} />
          </span>
          <span className="file-name">
            <strong>{file.name}</strong>
            <small>{fileSize(file.size)} · siap diunggah</small>
          </span>
          <button type="button" className="btn" onClick={() => setFile(null)}>
            Ganti berkas
          </button>
        </div>
      ) : (
        <FilePicker
          title={`Pilih berkas ${name}`}
          label={pdf ? "Dokumen PDF" : "Berkas dokumen"}
          pdf={pdf}
          uploading={busy ? file?.name : null}
          onPick={setFile}
        />
      )}
      {file && !busy && (
        <div className="doc-actions">
          <button className="btn primary" autoFocus>
            <Upload size={18} />
            Unggah dokumen
          </button>
        </div>
      )}
      <details className="doc-more" hidden={busy}>
        <summary>
          <ChevronDown size={16} />
          Ubah judul atau tambah catatan <small>(boleh dilewati)</small>
        </summary>
        <div>
          <Field label="Judul dokumen">
            <input name="title" maxLength={300} defaultValue={title} />
          </Field>
          <Field label="Catatan penyusun">
            <textarea name="note" maxLength={4000} />
          </Field>
        </div>
      </details>
    </form>
  );
}

/** Akibat perpindahan status, untuk dibaca sebelum dikonfirmasi. */
function transitionEffect(
  stage: Stage,
  doc: StageDocument,
  to: StageDocument["status"],
) {
  const next = pendingRole(stage, { ...doc, status: to });
  const who = next ? stageRoleLabels[next] : "";
  switch (to) {
    case "Diajukan":
      return `Dokumen beserta berkasnya dikirim kepada ${who} untuk ${stage.verifier ? "diverifikasi" : "ditetapkan"}. Selama diproses, dokumen tidak dapat diubah.`;
    case "Diverifikasi":
      return `Dokumen dinyatakan sesuai dan diteruskan kepada ${who} untuk ditetapkan.`;
    case "Revisi":
      return `Dokumen dikembalikan kepada ${who} untuk diperbaiki sesuai catatan Anda.`;
    case "Ditetapkan":
      return "Dokumen yang ditetapkan terkunci dan hanya dapat diubah melalui tahapan Perubahan.";
    default:
      return "";
  }
}

/** Popup konfirmasi aksi dokumen (Ajukan, Verifikasi, Tetapkan, Kembalikan untuk revisi). */
function TransitionDialog({
  stage,
  doc,
  action,
  attachable,
  files,
  next,
  onSave,
  onClose,
}: {
  stage: Stage;
  doc: StageDocument;
  action: Transition;
  attachable: boolean;
  files: number;
  /** PD yang dibuka setelah aksi ini; null bila tidak ada. */
  next: ReturnType<typeof nextOpd>;
  onSave: (patch: Partial<StageDocument>, advance: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const { saving } = useStore();
  // Cermin private.guard_stage_document: pengajuan dan penetapan memerlukan berkas.
  const missingFile =
    (action.to === "Diajukan" || action.to === "Ditetapkan") && files === 0;
  const submit = async (form: HTMLFormElement, advance: boolean) => {
    const f = new FormData(form);
    const ok = await onSave(
      {
        status: action.to,
        ...(action.note ? { reviewNote: String(f.get("note")) } : {}),
        ...(action.decree ? { decreeNumber: String(f.get("decree")) } : {}),
      },
      advance,
    );
    if (ok) onClose();
  };
  return (
    <Modal title={action.label} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget, !!next);
        }}
      >
        <div className="action-summary">
          <div>
            <span>Dokumen</span>
            <strong>{doc.title}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>
              <Status value={doc.status} />
              <ArrowRight size={13} aria-label="menjadi" />
              <Status value={action.to} />
            </strong>
          </div>
          <div>
            <span>Berkas</span>
            <strong>{files ? `${files} berkas terlampir` : "Belum ada berkas"}</strong>
          </div>
          {next && (
            <div>
              <span>PD berikutnya</span>
              <strong>
                {next.opd.short}
                <Status value={next.slot.status} />
              </strong>
            </div>
          )}
        </div>
        <p className="helper">
          {action.confirm ?? transitionEffect(stage, doc, action.to)}
        </p>
        {missingFile && (
          <div className="info-banner">
            <div>
              <strong>Berkas belum diunggah</strong>
              <p>
                Unggah berkas dokumen terlebih dahulu; dokumen tanpa berkas tidak
                dapat {action.to === "Diajukan" ? "diajukan" : "ditetapkan"}.
              </p>
            </div>
          </div>
        )}
        {action.decree && (
          <>
            <Field label="Nomor dokumen penetapan (SK/Perbup/Kepbup)">
              <input name="decree" maxLength={200} />
            </Field>
            <p className="helper">
              {attachable
                ? "Pastikan dokumen penetapan sudah diunggah."
                : "Buka dan periksa berkas dokumen sebelum menetapkan."}
            </p>
          </>
        )}
        {action.note && (
          <Field
            label={
              action.note === "required"
                ? "Catatan revisi (wajib)"
                : "Catatan verifikasi (opsional)"
            }
          >
            <textarea
              name="note"
              maxLength={4000}
              required={action.note === "required"}
            />
          </Field>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          {next && (
            <button
              type="button"
              className="btn"
              disabled={saving || missingFile}
              onClick={(e) => void submit(e.currentTarget.form!, false)}
            >
              {action.label}
            </button>
          )}
          <button
            className={`btn ${action.tone === "danger" ? "orange" : "primary"}`}
            disabled={saving || missingFile}
          >
            {next ? `${action.label} & lanjut` : action.label}
            {next && <ArrowRight size={15} />}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DocumentPanel({
  stage,
  doc,
  unit,
  next: following,
  onNext,
}: {
  stage: Stage;
  doc: StageDocument;
  unit: string;
  next: ReturnType<typeof nextOpd>;
  onNext: (opdId: string) => void;
}) {
  const { state, session, setState, notify, saving } = useStore();
  const [pending, setPending] = useState<Transition | null>(null);
  const [removing, setRemoving] = useState(false);
  const editable = canEditDocument(stage, doc, session);
  // Penetapan Renja PD membawa berkas Rancangan Akhir yang diverifikasi Bappeda.
  const source = doc.sourceId
    ? state.stageDocuments.find((d) => d.id === doc.sourceId)
    : undefined;
  const sourceStage = source && state.stages.find((s) => s.id === source.stageId);
  // Rancangan Akhir yang diverifikasi Bappeda diputuskan Bupati pada Penetapan Renja PD.
  const forwarded = state.stageDocuments.find((d) => d.sourceId === doc.id);
  const forwardedStage =
    forwarded && state.stages.find((s) => s.id === forwarded.stageId);
  const next = stageRoleLabels[stage.verifier ?? stage.approver];
  const actions = documentActions(stage, doc, session).map((a) =>
    a.to === "Diajukan" && !selfApproved(stage)
      ? { ...a, label: `Ajukan ke ${next}`, done: `Dokumen diajukan ke ${next}.` }
      : a,
  );
  // Satu tombol utama; aksi lain tampil sebagai tombol biasa.
  const main = actions.filter((a) => a.tone === "primary").at(-1);
  const files = documentFiles(state, doc);
  // Berkas hanya diubah oleh yang sedang memegang dokumen: setelah diajukan, penyusun tidak dapat
  // menghapus berkas yang sedang diperiksa.
  const attachable =
    canAttachDocument(stage, doc, session) && (editable || actions.length > 0);
  const save = (patch: Partial<StageDocument>, message: string) =>
    setState((s) => ({
      ...s,
      stageDocuments: s.stageDocuments.map((d) =>
        d.id === doc.id ? { ...d, ...patch } : d,
      ),
    })).then((ok) => {
      if (ok) notify(message);
      return ok;
    });
  return (
    <>
      {decidedElsewhere(stage, doc) ? (
        <div className="info-banner">
          <div>
            <strong>
              {doc.sourceId
                ? "Menunggu perbaikan Rancangan Akhir"
                : "Diajukan kepada Bupati"}
            </strong>
            <p>
              {doc.sourceId
                ? "Menunggu Kepala PD. Bupati mengembalikan dokumen ini. Kepala PD memperbaiki Rancangan Akhir; setelah diverifikasi ulang Bappeda, dokumen ini diajukan kembali kepada Bupati secara otomatis."
                : "Menunggu Bupati. Rancangan Akhir telah diverifikasi Bappeda. Bupati menetapkannya melalui Keputusan Bupati pada langkah Penetapan Renja PD, atau mengembalikannya kepada Kepala PD."}
            </p>
            {doc.sourceId
              ? source &&
                sourceStage && (
                  <Link href={`/kotak-masuk?doc=${source.id}`}>
                    Buka {sourceStage.name}
                  </Link>
                )
              : forwarded &&
                forwardedStage && (
                  <Link href={`/kotak-masuk?doc=${forwarded.id}`}>
                    Buka {forwardedStage.name}
                  </Link>
                )}
          </div>
        </div>
      ) : (
        <DocumentGuide
          stage={stage}
          doc={doc}
          files={files}
          editable={editable}
          main={main}
        />
      )}
      {doc.reviewNote && (doc.status !== "Revisi" || decidedElsewhere(stage, doc)) && (
        <div className="info-banner">
          <div>
            <strong>
              {doc.status === "Revisi" ? "Catatan revisi" : "Catatan verifikasi"}
            </strong>
            <p>{doc.reviewNote}</p>
          </div>
        </div>
      )}
      {!editable && (
        <div className="doc-title">
          <strong>{doc.title}</strong>
          {doc.note && <p>{doc.note}</p>}
        </div>
      )}
      {source && (
        <>
          <h3 className="detail-spacing">
            Berkas {sourceStage ? documentName(sourceStage) : source.title}
          </h3>
          <p className="muted">
            Diunggah Kepala PD dan diverifikasi Bappeda: {source.title}
          </p>
          <EvidenceFiles
            files={source.evidence}
            target={{ documentId: source.id }}
            editable={false}
            empty="Berkas tidak dapat dibaca."
          />
        </>
      )}
      {(attachable || doc.evidence.length > 0 || !source) && (
        <>
          <h3 className="detail-spacing">
            {source ? "Berkas tambahan" : "Berkas dokumen"}
          </h3>
          <EvidenceFiles
            files={doc.evidence}
            target={{ documentId: doc.id }}
            editable={attachable}
            pdf={pdfOnly(stage)}
            label={`Pilih berkas ${documentName(stage)}`}
            empty="Belum ada berkas dokumen."
          />
        </>
      )}
      {/* Draf tanpa berkas belum bisa dilanjutkan; yang tampil hanya kotak unggahnya. */}
      {actions.length > 0 && (files > 0 || !editable) && (
        <div className="doc-actions">
          {actions.map((a) => (
            <button
              key={a.to}
              className={`btn ${a === main ? "primary" : ""}`}
              disabled={saving}
              onClick={() => setPending(a)}
            >
              {a === main && (a.to === "Diajukan" ? <Send size={18} /> : <Check size={18} />)}
              {a.label}
            </button>
          ))}
        </div>
      )}
      {doc.status === "Ditetapkan" && following && (
        <div className="doc-actions">
          <button className="btn primary" onClick={() => onNext(following.opd.id)}>
            Lanjut ke {following.opd.short}
            <ArrowRight size={18} />
          </button>
        </div>
      )}
      {editable && (
        <details className="doc-more">
          <summary>
            <ChevronDown size={16} />
            Ubah judul, catatan{doc.status === "Draf" ? ", atau hapus draf" : ""}
          </summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              await save(
                {
                  title: String(f.get("title")).trim() || doc.title,
                  note: String(f.get("note")),
                },
                "Dokumen disimpan.",
              );
            }}
          >
            <Field label="Judul dokumen">
              <input name="title" maxLength={300} defaultValue={doc.title} />
            </Field>
            <Field label="Catatan penyusun">
              <textarea name="note" maxLength={4000} defaultValue={doc.note} />
            </Field>
            <div className="form-actions">
              {doc.status === "Draf" && (
                <button
                  type="button"
                  className="btn danger"
                  disabled={saving || doc.evidence.length > 0}
                  onClick={() => setRemoving(true)}
                >
                  Hapus draf
                </button>
              )}
              <button className="btn" disabled={saving}>
                Simpan perubahan
              </button>
            </div>
            {doc.status === "Draf" && doc.evidence.length > 0 && (
              <p className="helper">
                Draf bisa dihapus setelah semua berkasnya dihapus.
              </p>
            )}
          </form>
        </details>
      )}
      {pending && (
        <TransitionDialog
          stage={stage}
          doc={doc}
          action={pending}
          attachable={attachable}
          files={files}
          next={pending.to === "Ditetapkan" ? following : null}
          onSave={async (patch, advance) => {
            if (!advance || !following)
              return save(patch, pending.done ?? `Dokumen ${pending.to.toLowerCase()}.`);
            const ok = await save(
              patch,
              `Dokumen ${unit} ditetapkan. Lanjut ke ${following.opd.short}.`,
            );
            if (ok) onNext(following.opd.id);
            return ok;
          }}
          onClose={() => setPending(null)}
        />
      )}
      {removing && (
        <Modal title="Hapus draf" onClose={() => setRemoving(false)}>
          <div className="action-summary">
            <div>
              <span>Dokumen</span>
              <strong>{doc.title}</strong>
            </div>
          </div>
          <p className="helper">
            Draf dihapus permanen dan tahapan kembali berstatus belum dimulai.
          </p>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setRemoving(false)}>
              Batal
            </button>
            <button
              type="button"
              className="btn orange"
              disabled={saving}
              onClick={async () => {
                if (
                  await setState((s) => ({
                    ...s,
                    stageDocuments: s.stageDocuments.filter(
                      (d) => d.id !== doc.id,
                    ),
                  }))
                )
                  notify("Draf dihapus.");
              }}
            >
              Hapus draf
            </button>
          </div>
        </Modal>
      )}
      <details className="doc-more">
        <summary>
          <ChevronDown size={16} />
          Riwayat dokumen
        </summary>
        <div>
          <History entries={doc.history} />
        </div>
      </details>
    </>
  );
}

export function History({
  entries,
}: {
  entries: { at: string; name: string; role: string; to: string; note: string }[];
}) {
  if (!entries.length) return <p className="muted">Belum ada riwayat.</p>;
  return (
    <div className="timeline history">
      {[...entries].reverse().map((h, i) => (
        <div key={i}>
          <span>
            <CalendarClock size={14} />
          </span>
          <div>
            <strong>{h.to}</strong>
            <small>
              {new Date(h.at).toLocaleString("id-ID", {
                timeZone: "Asia/Makassar",
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              WITA · {h.name}
              {h.role ? ` (${roleLabel(h.role)})` : ""}
            </small>
            {h.note && <p>{h.note}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

function ScheduleModal({ stage, onClose }: { stage: Stage; onClose: () => void }) {
  const { state, setState, notify, saving } = useStore();
  const relative = !!stage.dueAnchor;
  return (
    <Modal title={`Atur tenggat · ${stage.name}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const month = String(f.get("month"));
          const patch = {
            ...(relative
              ? {
                  dueOffset: Number(f.get("dueOffset")),
                  dueUnit: String(f.get("dueUnit")) as Stage["dueUnit"],
                }
              : {
                  yearOffset: Number(f.get("offset")),
                  dueMonth: month ? Number(month) : null,
                  dueDay: month ? Number(f.get("day")) : null,
                }),
            dueNote: String(f.get("note")),
          };
          if (
            await setState((s) => ({
              ...s,
              stages: s.stages.map((x) =>
                x.id === stage.id ? { ...x, ...patch } : x,
              ),
            }))
          ) {
            notify("Tenggat tahapan diperbarui dan tercatat di jejak audit.");
            onClose();
          }
        }}
      >
        {relative ? (
          <>
            <div className="form-grid">
              <Field label="Batas waktu">
                <input
                  name="dueOffset"
                  type="number"
                  min={0}
                  max={1000}
                  required
                  defaultValue={stage.dueOffset ?? 0}
                />
              </Field>
              <Field label="Satuan">
                <select name="dueUnit" defaultValue={stage.dueUnit ?? "hari"}>
                  <option value="hari">hari</option>
                  <option value="bulan">bulan</option>
                </select>
              </Field>
            </div>
            <p className="helper">
              Dihitung setelah{" "}
              {stage.dueAnchor === "pelantikan"
                ? "tanggal pelantikan KDH (Pengaturan)"
                : `${state.stages.find((s) => s.id === stage.dueAnchor)?.name ?? stage.dueAnchor} ditetapkan`}
              .
            </p>
          </>
        ) : (
          <div className="form-grid">
            <Field label="Tahun">
              <select name="offset" defaultValue={stage.yearOffset}>
                <option value={-1}>N-1 (sebelum TA)</option>
                <option value={0}>N (TA berjalan)</option>
                <option value={1}>N+1 (setelah TA)</option>
              </select>
            </Field>
            <Field label="Bulan">
              <select name="month" defaultValue={stage.dueMonth ?? ""}>
                <option value="">Tanpa tanggal tetap</option>
                {monthNames.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal">
              <input
                name="day"
                type="number"
                min={1}
                max={31}
                defaultValue={stage.dueDay ?? 1}
              />
            </Field>
          </div>
        )}
        <Field label="Keterangan tenggat">
          <input name="note" maxLength={300} defaultValue={stage.dueNote} />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" disabled={saving}>
            Simpan tenggat
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Ringkasan tindakan untuk dashboard (PRD 7.10). */
export function ActionSummary({ children }: { children?: ReactNode }) {
  const { state, session } = useStore();
  const items = inbox(state, session);
  const bupati = session?.role === "Pimpinan Daerah";
  return (
    <article className="dashboard-v2-card dashboard-v2-actions">
      <div className="dashboard-v2-card-head between">
        <h3>
          <InboxIcon size={18} />
          {bupati ? "Menunggu Keputusan Bupati" : "Tindakan Menunggu Anda"}
        </h3>
        <Link href="/kotak-masuk" className="dashboard-v2-linkbtn">
          Kotak Masuk ({items.length}) →
        </Link>
      </div>
      <div className="dashboard-v2-agenda">
        {items.slice(0, 5).map((item) => (
          <Link className="dashboard-v2-agenda-item" key={item.key} href={item.href}>
            <strong>{item.deadline ? date(item.deadline) : item.action}</strong>
            <span>
              {item.title} · {item.subtitle}
            </span>
          </Link>
        ))}
        {!items.length && (
          <div className="agenda-empty">
            <InboxIcon size={26} />
            <strong>Kotak masuk kosong</strong>
            <p>Tidak ada dokumen atau laporan yang menunggu.</p>
          </div>
        )}
      </div>
      {children}
    </article>
  );
}
