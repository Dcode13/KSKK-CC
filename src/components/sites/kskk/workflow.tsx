"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  FileCheck2,
  Inbox as InboxIcon,
  Lock,
  LockOpen,
  Settings2,
  Upload,
} from "lucide-react";
import { useStore, date } from "./store";
import { EvidenceFiles } from "./evidence";
import { WorkTimeline } from "./timeline";
import { uploadEvidence } from "@/lib/supabase/repository";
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
  decidedElsewhere,
  documentActions,
  documentFileError,
  hasStageRole,
  inbox,
  isController,
  monthNames,
  documentName,
  pdfOnly,
  pendingRole,
  phases,
  planningDocumentsHref,
  roleLabel,
  cycleFor,
  slotFor,
  stageRoleLabels,
  todayWita,
  workSlots,
  type Slot,
  type Transition,
} from "@/lib/kskk/workflow";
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
  "Tim Pengendali KSKK":
    "Mengatur jadwal, bobot, dan Parameter EWS; mengevaluasi Laporan KSKK PD; menutup peringatan; mengusulkan penghargaan dan sanksi.",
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
export const steps = ["Draf", "Diajukan", "Diverifikasi", "Ditetapkan"];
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
 * Alur Kerja KSKK: timeline pengerjaan perencanaan dan penganggaran, lalu kotak masuk per role.
 * Kalender tahapan berada di menu tersendiri (/kalender).
 */
export function WorkflowPage() {
  const { state } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Tautan lama /alur-kerja?tab=kalender diteruskan ke menu Kalender KSKK.
  const legacy = params.get("tab") === "kalender";
  useEffect(() => {
    if (!legacy) return;
    const next = new URLSearchParams(params.toString());
    next.delete("tab");
    const search = next.toString();
    router.replace(search ? `${calendarHref}?${search}` : calendarHref);
  }, [legacy, params, router]);
  const docId = params.get("doc");
  const linked = docId
    ? state.stageDocuments.find((d) => d.id === docId)
    : undefined;
  if (legacy) return null;
  return (
    <>
      <PageHeader
        eyebrow="ALUR KERJA KSKK"
        title="Alur Kerja KSKK"
        description="Timeline pengerjaan perencanaan dan penganggaran. Setiap langkah terbuka setelah langkah sebelumnya ditetapkan; pilih langkah untuk membuka dokumennya di Perencanaan & Penganggaran."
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
      <WorkTimeline />
      <InboxList />
      {docId && (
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
      )}
    </>
  );
}

/** Kalender KSKK: timeline tahapan pedoman yang bertenggat pada tahun kerja aktif. */
export function CalendarPage() {
  return (
    <>
      <PageHeader
        eyebrow="KALENDER KSKK"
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

function InboxList() {
  const { state, session } = useStore();
  const items = inbox(state, session);
  const today = todayWita();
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
              <Link className="inbox-item" key={item.key} href={item.href}>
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
              Tidak ada dokumen atau laporan yang menunggu Anda. Lihat
              Kalender KSKK untuk tahapan berikutnya.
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
  const base = Number(state.settings.year);
  const own = !crossOpd(session) ? (session?.opdId ?? "") : "";
  // Kalender hanya menampilkan tahun kerja aktif (tahun anggaran aktif di Pengaturan).
  // Tautan ke satu tahapan membawa siklus TA-nya (year) dan membuka tahapan itu langsung.
  const work = String(base);
  const linked = state.stages.find((s) => s.id === params.get("stage"));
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
  const controller = isController(session);
  return (
    <>
      <div className="filters">
        <label>
          Tahun Kerja
          <select
            aria-label="Tahun Kerja"
            value={work}
            disabled
            title="Mengikuti tahun anggaran aktif di Pengaturan"
          >
            <option value={work}>{work}</option>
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
          const rows = stages.filter((s) => s.phase === p.id);
          if (!rows.length) return null;
          const cycles = [...new Set(rows.map((s) => cycleFor(s, work)))]
            .sort()
            .map((c) => `TA ${c}`)
            .join(" dan ");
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
                  const targets = stage.scope === "daerah" ? [null] : opdIds;
                  const stageSlots = slots.filter((s) => s.stage === stage);
                  const single = targets.length === 1 ? stageSlots[0] : null;
                  const deadline = stageSlots[0]?.deadline ?? null;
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
                            : "Per perangkat daerah"}
                        </small>
                      </td>
                      <td>
                        {deadline ? date(deadline) : "Sesuai jadwal"}
                        <small>Siklus TA {cycleFor(stage, work)}</small>
                        {stage.dueNote && <small>{stage.dueNote}</small>}
                        {single && <div>{countdown(single)}</div>}
                      </td>
                      <td>
                        {single ? (
                          <>
                            <Status value={single.status} />
                            {single.gate.unlocked && !stage.workspace && (
                              <small>Dibuka Tim Pengendali</small>
                            )}
                          </>
                        ) : (
                          <Aggregate slots={stageSlots} />
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          {stage.workspace ? (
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
        {Number(work) - 1}). Tahapan tanpa
        tanggal mengikuti jadwal yang diumumkan TAPD atau DPRD. Tim Pengendali
        dapat mengatur tenggat dan membuka paksa tahapan dengan alasan tercatat.
      </p>
      {overview && (
        <OverviewModal
          stage={state.stages.find((s) => s.id === overview)!}
          year={cycleFor(state.stages.find((s) => s.id === overview)!, work)}
          onOpen={(opdId) => {
            setOverview(null);
            setOpen({
              stageId: overview,
              opdId,
              year: cycleFor(state.stages.find((s) => s.id === overview)!, work),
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
    <Modal title={`${stage.name} · TA ${year}`} onClose={onClose} wide>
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
  opdId,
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
    <Modal title={`${stage.name} · ${unit} · TA ${year}`} onClose={onClose} wide>
      <div className="admin-detail-grid three">
        {[
          ["Keluaran", stage.output],
          ["Alur", flow(stage)],
          [
            "Tenggat",
            (slot.deadline ? date(slot.deadline) : "Sesuai jadwal") +
              (stage.dueNote ? ` · ${stage.dueNote}` : ""),
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <Stepper stage={stage} status={slot.status} />
      {slot.gate.unlocked && (
        <div className="info-banner">
          <LockOpen size={18} />
          <div>
            <strong>Dibuka paksa oleh Tim Pengendali</strong>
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
        <DocumentPanel stage={stage} doc={slot.document} />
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
        <p className="helper">
          Tahapan terbuka. Menunggu {stageRoleLabels[stage.author]} memulai
          draf dokumen.
        </p>
      )}
    </Modal>
  );
}

function Stepper({ stage, status }: { stage: Stage; status: string }) {
  const list = stage.verifier ? steps : steps.filter((s) => s !== "Diverifikasi");
  const position =
    status === "Revisi" ? 0 : list.indexOf(status === "Belum dimulai" ? "" : status);
  if (stage.workspace) return null;
  return (
    <ol className="stepper" aria-label="Status dokumen">
      {list.map((s, i) => (
        <li
          key={s}
          className={
            i < position || status === "Ditetapkan"
              ? "done"
              : i === position
                ? "current"
                : ""
          }
        >
          <span>{i + 1}</span>
          {s === "Draf" && status === "Revisi" ? "Revisi" : s}
        </li>
      ))}
    </ol>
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
          <strong>Tahapan masih terkunci</strong>
          <p>Tahapan terbuka setelah dokumen prasyarat berikut ditetapkan:</p>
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
  const { setState, run, notify, saving } = useStore();
  const pdf = pdfOnly(stage);
  const [file, setFile] = useState<File | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const invalid = documentFileError(file, pdf);
        if (invalid || !file) return notify(invalid ?? "Pilih berkas dokumen.");
        const f = new FormData(e.currentTarget);
        const doc: StageDocument = {
          id: crypto.randomUUID(),
          stageId: stage.id,
          year,
          opdId,
          title: String(f.get("title")),
          note: String(f.get("note")),
          reviewNote: "",
          decreeNumber: "",
          status: "Draf",
          history: [],
          evidence: [],
        };
        if (
          !(await setState((s) => ({
            ...s,
            stageDocuments: [...s.stageDocuments, doc],
          })))
        )
          return;
        // Draf harus tersimpan dulu: metadata berkas merujuk ke dokumen ini.
        if (
          !(await run(
            () => uploadEvidence(file, { documentId: doc.id }),
            `Draf dibuat dan ${file.name} diunggah. Ajukan bila dokumen sudah lengkap.`,
          ))
        )
          notify("Draf dibuat, tetapi berkas gagal diunggah. Unggah ulang di bagian Berkas dokumen.");
      }}
    >
      <h3>Mulai draf dokumen</h3>
      <Field label="Judul dokumen">
        <input
          name="title"
          required
          maxLength={300}
          defaultValue={`${documentName(stage)} ${unit === "Kabupaten" ? "" : unit + " "}TA ${year}`}
        />
      </Field>
      <Field label="Catatan penyusun">
        <textarea name="note" maxLength={4000} />
      </Field>
      <label className="upload-area document-upload">
        <Upload size={24} />
        <strong>
          {file ? file.name : pdf ? `Unggah ${documentName(stage)} (PDF)` : "Unggah berkas dokumen"}
        </strong>
        <span>
          {pdf
            ? "Naskah dokumen dalam format PDF · maksimal 10 MB"
            : "PDF, JPG, PNG, DOCX, XLSX · maksimal 10 MB"}
        </span>
        <input
          type="file"
          name="file"
          required
          aria-label={pdf ? "Dokumen PDF" : "Berkas dokumen"}
          accept={pdf ? ".pdf,application/pdf" : ".pdf,.jpg,.jpeg,.png,.docx,.xlsx"}
          onChange={(e) => {
            const chosen = e.target.files?.[0] ?? null;
            const invalid = chosen ? documentFileError(chosen, pdf) : null;
            if (invalid) {
              notify(invalid);
              e.target.value = "";
              setFile(null);
            } else setFile(chosen);
          }}
        />
      </label>
      <div className="form-actions">
        <button className="btn primary" disabled={saving}>
          <FileCheck2 size={15} />
          Buat draf & unggah
        </button>
      </div>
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
  onSave,
  onClose,
}: {
  stage: Stage;
  doc: StageDocument;
  action: Transition;
  attachable: boolean;
  files: number;
  onSave: (patch: Partial<StageDocument>) => Promise<boolean>;
  onClose: () => void;
}) {
  const { saving } = useStore();
  // Cermin private.guard_stage_document: pengajuan dan penetapan memerlukan berkas.
  const missingFile =
    (action.to === "Diajukan" || action.to === "Ditetapkan") && files === 0;
  return (
    <Modal title={action.label} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const ok = await onSave({
            status: action.to,
            ...(action.note ? { reviewNote: String(f.get("note")) } : {}),
            ...(action.decree ? { decreeNumber: String(f.get("decree")) } : {}),
          });
          if (ok) onClose();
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
          <button
            className={`btn ${action.tone === "danger" ? "orange" : "primary"}`}
            disabled={saving || missingFile}
          >
            {action.label}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DocumentPanel({ stage, doc }: { stage: Stage; doc: StageDocument }) {
  const { state, session, setState, notify, saving } = useStore();
  const [pending, setPending] = useState<Transition | null>(null);
  const [removing, setRemoving] = useState(false);
  const editable = canEditDocument(stage, doc, session);
  const attachable = canAttachDocument(stage, doc, session);
  // Penetapan Renja PD membawa berkas Rancangan Akhir yang diverifikasi Bappeda.
  const source = doc.sourceId
    ? state.stageDocuments.find((d) => d.id === doc.sourceId)
    : undefined;
  const sourceStage = source && state.stages.find((s) => s.id === source.stageId);
  // Rancangan Akhir yang diverifikasi Bappeda diputuskan Bupati pada Penetapan Renja PD.
  const forwarded = state.stageDocuments.find((d) => d.sourceId === doc.id);
  const forwardedStage =
    forwarded && state.stages.find((s) => s.id === forwarded.stageId);
  const actions = documentActions(stage, doc, session);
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
  const waiting = pendingRole(stage, doc);
  return (
    <>
      <div className="document-status">
        <Status value={doc.status} />
        {waiting && (
          <span className="muted">
            Menunggu {stageRoleLabels[waiting]}
            {doc.status === "Diajukan" && stage.verifier ? " (verifikasi)" : ""}
          </span>
        )}
        {doc.decreeNumber && (
          <span className="muted">Nomor penetapan: {doc.decreeNumber}</span>
        )}
      </div>
      {decidedElsewhere(stage, doc) && (
        <div className="info-banner">
          <div>
            <strong>
              {doc.sourceId
                ? "Menunggu perbaikan Rancangan Akhir"
                : "Diajukan kepada Bupati"}
            </strong>
            <p>
              {doc.sourceId
                ? "Bupati mengembalikan dokumen ini. Kepala PD memperbaiki Rancangan Akhir; setelah diverifikasi ulang Bappeda, dokumen ini diajukan kembali kepada Bupati secara otomatis."
                : "Rancangan Akhir telah diverifikasi Bappeda. Bupati menetapkannya melalui Keputusan Bupati pada langkah Penetapan Renja PD, atau mengembalikannya kepada Kepala PD."}
            </p>
            {doc.sourceId
              ? source &&
                sourceStage && (
                  <Link href={`/alur-kerja?doc=${source.id}`}>
                    Buka {sourceStage.name}
                  </Link>
                )
              : forwarded &&
                forwardedStage && (
                  <Link href={`/alur-kerja?doc=${forwarded.id}`}>
                    Buka {forwardedStage.name}
                  </Link>
                )}
          </div>
        </div>
      )}
      {doc.reviewNote && (
        <div className="info-banner">
          <div>
            <strong>
              {doc.status === "Revisi" ? "Catatan revisi" : "Catatan verifikasi"}
            </strong>
            <p>{doc.reviewNote}</p>
          </div>
        </div>
      )}
      {editable ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await save(
              { title: String(f.get("title")), note: String(f.get("note")) },
              "Dokumen disimpan.",
            );
          }}
        >
          <Field label="Judul dokumen">
            <input name="title" required maxLength={300} defaultValue={doc.title} />
          </Field>
          <Field label="Catatan penyusun">
            <textarea name="note" maxLength={4000} defaultValue={doc.note} />
          </Field>
          <div className="form-actions">
            {doc.status === "Draf" && (
              <button
                type="button"
                className="btn"
                disabled={saving || doc.evidence.length > 0}
                title={
                  doc.evidence.length
                    ? "Hapus berkas terlebih dahulu"
                    : "Hapus draf"
                }
                onClick={() => setRemoving(true)}
              >
                Hapus draf
              </button>
            )}
            <button className="btn" disabled={saving}>
              Simpan perubahan
            </button>
          </div>
        </form>
      ) : (
        <div className="admin-detail-box">
          <span>Judul</span>
          <h3>{doc.title}</h3>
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
            label={pdfOnly(stage) ? "Unggah dokumen PDF" : "Unggah berkas dokumen"}
            empty="Belum ada berkas dokumen."
            hint={
              pdfOnly(stage)
                ? "Draf, dokumen final, atau naskah bertanda tangan · PDF · maks. 10 MB"
                : "Draf, dokumen final, atau SK/Perbup/Kepbup · PDF, JPG, PNG, DOCX, XLSX · maks. 10 MB"
            }
          />
        </>
      )}
      {actions.length > 0 && (
        <div className="form-actions">
          {actions.map((a) => (
            <button
              key={a.to}
              className={`btn ${a.tone === "primary" ? "primary" : ""}`}
              disabled={saving}
              onClick={() => setPending(a)}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      {pending && (
        <TransitionDialog
          stage={stage}
          doc={doc}
          action={pending}
          attachable={attachable}
          files={doc.evidence.length + (source?.evidence.length ?? 0)}
          onSave={(patch) =>
            save(patch, pending.done ?? `Dokumen ${pending.to.toLowerCase()}.`)
          }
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
      <h3 className="detail-spacing">Riwayat</h3>
      <History entries={doc.history} />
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
  const { setState, notify, saving } = useStore();
  return (
    <Modal title={`Atur tenggat · ${stage.name}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const month = String(f.get("month"));
          const patch = {
            yearOffset: Number(f.get("offset")),
            dueMonth: month ? Number(month) : null,
            dueDay: month ? Number(f.get("day")) : null,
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
  const items = inbox(state, session).slice(0, 5);
  const bupati = session?.role === "Pimpinan Daerah";
  return (
    <article className="dashboard-v2-card dashboard-v2-actions">
      <div className="dashboard-v2-card-head between">
        <h3>
          <InboxIcon size={18} />
          {bupati ? "Menunggu Keputusan Bupati" : "Tindakan Menunggu Anda"}
        </h3>
        <Link href="/alur-kerja" className="dashboard-v2-linkbtn">
          Kotak Masuk ({inbox(state, session).length}) →
        </Link>
      </div>
      <div className="dashboard-v2-agenda">
        {items.map((item) => (
          <Link className="dashboard-v2-agenda-item" key={item.key} href={item.href}>
            <strong>{item.deadline ? date(item.deadline) : item.action}</strong>
            <span>
              {item.title} · {item.subtitle}
            </span>
          </Link>
        ))}
        {!items.length && (
          <p className="muted">Tidak ada dokumen atau laporan yang menunggu.</p>
        )}
      </div>
      {children}
    </article>
  );
}
