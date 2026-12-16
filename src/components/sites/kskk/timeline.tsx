"use client";
import { usePdFilter } from "./pd-filter";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  ExternalLink,
  FilePenLine,
  FilePlus,
  FileText,
  Handshake,
  Info,
  Landmark,
  Megaphone,
  MessagesSquare,
  RotateCw,
  Scale,
  ScanSearch,
  Stamp,
  TriangleAlert,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useStore } from "./store";
import { Modal } from "./shared";
import {
  calendarHref,
  cycleFor,
  involvedIn,
  mainBudgetStages,
  pdfOnly,
  pendingRole,
  planningDocumentsHref,
  renjaSteps,
  renjaYear,
  slotFor,
  stageHref,
  stageRoleLabels,
  stageWindow,
  stepTone,
  todayWita,
  windowLabel,
  type Slot,
  type StepTone,
} from "@/lib/kskk/workflow";
import type { Stage } from "@/lib/supabase/types";

const stepIcons: Record<string, LucideIcon> = {
  "se-renja": Megaphone,
  "sop-rkpd-renja": ClipboardList,
  "sk-tim-renja-pd": Users,
  "rancangan-renja-pd": FilePenLine,
  "rancangan-akhir-renja-pd": MessagesSquare,
  "renja-pd": Stamp,
  "sk-tim-ssh": Users,
  "usulan-ssh": FilePlus,
  "survei-ssh": ScanSearch,
  "perbup-ssh": Scale,
  "kua-ppas": Handshake,
  "rka-pd": Calculator,
  "perda-apbd": Landmark,
  "dpa-pd": Wallet,
};
const tones: Record<StepTone, { icon: LucideIcon; label: string }> = {
  done: { icon: Check, label: "Selesai" },
  progress: { icon: RotateCw, label: "Sedang berjalan" },
  open: { icon: ArrowRight, label: "Siap dikerjakan" },
  late: { icon: TriangleAlert, label: "Terlambat" },
  locked: { icon: Clock, label: "Menunggu langkah sebelumnya" },
};

/** Susunan berkelok: baris seimbang, paling banyak `max` langkah per baris (6 → 3+3, 8 → 4+4). */
export function TimelineRows({
  items,
  label,
  max = 5,
}: {
  items: { id: string; content: ReactNode }[];
  label: string;
  max?: number;
}) {
  const perRow = Math.ceil(items.length / Math.ceil(items.length / max));
  const rows = Array.from({ length: Math.ceil(items.length / perRow) }, (_, r) =>
    items.slice(r * perRow, (r + 1) * perRow),
  );
  return (
    <div
      className="timeline-body"
      role="group"
      aria-label={label}
      style={{ "--per-row": perRow } as CSSProperties}
    >
      {rows.map((row, r) => (
        <Fragment key={r}>
          {r > 0 && (
            <div className="timeline-turn" aria-hidden="true">
              <ChevronDown size={16} />
            </div>
          )}
          <ol className="timeline-row" start={r * perRow + 1}>
            {row.map(({ id, content }) => (
              <li className="timeline-cell" key={id}>
                {content}
              </li>
            ))}
          </ol>
        </Fragment>
      ))}
    </div>
  );
}

/** Lencana status; tanpa `label` hanya hiasan bagi teks status di sebelahnya. */
export function TimelineBadge({ tone, label }: { tone: StepTone; label?: string }) {
  const Icon = tones[tone].icon;
  return (
    <span
      className="timeline-badge"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <Icon size={11} strokeWidth={3} />
    </span>
  );
}

/** Ikon langkah dengan lencana statusnya; tanpa lencana bila statusnya tidak tercatat. */
export function TimelineIcon({
  icon: Icon,
  tone,
  label,
}: {
  icon: LucideIcon;
  tone: StepTone | null;
  label?: string;
}) {
  return (
    <span className="timeline-icon">
      <Icon size={30} strokeWidth={1.6} />
      {tone && <TimelineBadge tone={tone} label={label ?? tones[tone].label} />}
    </span>
  );
}

export function TimelineLegend({
  labels,
}: {
  labels?: Partial<Record<StepTone, string>>;
}) {
  return (
    <ul className="timeline-legend" aria-label="Keterangan status">
      {(Object.keys(labels ?? tones) as StepTone[]).map((tone) => {
        const { icon: Icon, label } = tones[tone];
        return (
          <li key={tone} className={`tone-${tone}`}>
            <span className="timeline-badge">
              <Icon size={10} strokeWidth={3} />
            </span>
            {labels?.[tone] ?? label}
          </li>
        );
      })}
    </ul>
  );
}

type Step = { stage: Stage; title: string; pic: string; slots: Slot[] };
type TrackData = {
  id: "perencanaan" | "penganggaran";
  icon: LucideIcon;
  name: string;
  subject: string;
  note: string;
  link: { href: string; label: string };
  steps: Step[];
};

/** Kartu dan mode yang terbuka disimpan di URL: tombol Kembali dari halaman unggah memulihkannya. */
export function setQuery(changes: Record<string, string | null>) {
  const query = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  const search = query.toString();
  window.history.replaceState(
    null,
    "",
    search ? `?${search}` : window.location.pathname,
  );
}

/**
 * Timeline pengerjaan pada Alur Kerja KSKK: satu kartu untuk perencanaan (Renja PD) dan satu untuk
 * penganggaran tahun kerja aktif; kartu yang diklik menampilkan langkah-langkahnya. Langkah membuka
 * tempat dokumennya diunggah, atau penjelasannya bila mode informasi dinyalakan.
 */
export function WorkTimeline() {
  const { state, session } = useStore();
  const params = useSearchParams();
  const info = params.get("info") === "1";
  const [detailId, setDetailId] = useState<string | null>(null);
  const today = todayWita();
  const work = state.settings.year;
  const { unit: own } = usePdFilter();
  const opdIds = own ? [own] : state.opd.map((o) => o.id);
  const step = (stage: Stage, title = stage.name, pic?: string): Step => {
    const year = cycleFor(stage, work);
    return {
      stage,
      title,
      pic:
        pic ??
        `${stageRoleLabels[stage.author]} → ${stageRoleLabels[stage.approver]}`,
      slots: (stage.scope === "daerah" ? [null] : opdIds).map((opd) =>
        slotFor(state, stage, year, opd, today),
      ),
    };
  };
  const year = renjaYear(work);
  const unit = own
    ? (state.opd.find((o) => o.id === own)?.short ?? own)
    : "seluruh perangkat daerah";
  const all: TrackData[] = [
    {
      id: "perencanaan",
      icon: ClipboardList,
      name: "Timeline Perencanaan",
      subject: `Renja PD TA ${year}`,
      note: `Dikerjakan pada tahun kerja ${work} · ${unit}.`,
      link: { href: planningDocumentsHref, label: "Dokumen Perencanaan" },
      steps: renjaSteps.flatMap((s) => {
        const stage = state.stages.find((x) => x.id === s.id);
        return stage ? [step(stage, s.title, s.pic)] : [];
      }),
    },
    {
      id: "penganggaran",
      icon: Wallet,
      name: "Timeline Penganggaran",
      subject: `SSH, KUA-PPAS, RKA, APBD, dan DPA TA ${year}`,
      note: `Dikerjakan pada tahun kerja ${work} · ${unit}.`,
      link: { href: calendarHref, label: "Kalender KSKK" },
      // Tim Penyusun Renja hanya bekerja pada alur Renja PD-nya.
      steps:
        session?.role === "Tim Penyusun Renja"
          ? []
          : mainBudgetStages(state.stages)
              .filter((s) => !s.workspace)
              .map((s) => step(s)),
    },
  ];
  const tracks = all.filter((t) => t.steps.length);
  const open = tracks.find((t) => t.id === params.get("timeline"));
  const detail = open?.steps.find((s) => s.stage.id === detailId);
  return (
    <>
      <div className="timeline-cards">
        {tracks.map((track) => (
          <TrackCard
            key={track.id}
            track={track}
            open={track === open}
            onToggle={() =>
              setQuery({ timeline: track === open ? null : track.id })
            }
          />
        ))}
      </div>
      {open && (
        <Track
          key={open.id}
          track={open}
          info={info}
          onInfo={() => setQuery({ info: info ? null : "1" })}
          onDetail={setDetailId}
        />
      )}
      {detail && <StepInfo step={detail} onClose={() => setDetailId(null)} />}
    </>
  );
}

/** Kartu ringkasan satu timeline; mengekliknya membuka atau menutup langkah-langkahnya. */
function TrackCard({
  track: { id, icon: Icon, name, subject, steps },
  open,
  onToggle,
}: {
  track: TrackData;
  open: boolean;
  onToggle: () => void;
}) {
  const marks = steps.map((s) => stepTone(s.slots));
  const done = marks.filter((t) => t === "done").length;
  const late = marks.filter((t) => t === "late").length;
  const current = steps[marks.findIndex((t) => t !== "done")];
  return (
    <button
      type="button"
      className={`timeline-card card-${id} ${open ? "open" : ""}`}
      aria-expanded={open}
      aria-controls={open ? `timeline-${id}` : undefined}
      onClick={onToggle}
    >
      <span className="timeline-card-icon">
        <Icon size={26} strokeWidth={1.7} />
      </span>
      <span className="timeline-card-text">
        <strong>{name}</strong>
        <span>{subject}</span>
      </span>
      <span className="timeline-card-toggle">
        {open ? "Tutup" : "Lihat timeline"}
        <ChevronDown size={15} />
      </span>
      <span className="timeline-card-progress">
        <span className="progress">
          <span style={{ width: `${(done / steps.length) * 100}%` }} />
        </span>
        <span>
          <b>
            {done}/{steps.length}
          </b>{" "}
          langkah selesai
          {late > 0 && <em> · {late} terlambat</em>}
        </span>
        <span>{current ? `Saat ini: ${current.title}` : "Seluruh langkah selesai"}</span>
      </span>
    </button>
  );
}

function Track({
  track: { id, name, subject, note, link, steps },
  info,
  onInfo,
  onDetail,
}: {
  track: TrackData;
  info: boolean;
  onInfo: () => void;
  onDetail: (stageId: string) => void;
}) {
  const active = steps.findIndex((s) => stepTone(s.slots) !== "done");
  return (
    <section id={`timeline-${id}`} className="panel work-timeline">
      <div className="panel-heading">
        <div>
          <h2>
            {name} · {subject}
          </h2>
          <p>
            {note}{" "}
            {info
              ? "Klik langkah untuk membaca informasinya."
              : "Klik langkah untuk membuka halaman unggah dokumennya."}
          </p>
        </div>
        <div className="timeline-tools">
          <button
            type="button"
            role="switch"
            aria-checked={info}
            className="switch"
            onClick={onInfo}
          >
            <Info size={14} />
            Informasi
            <span className="switch-track" aria-hidden="true" />
          </button>
          <Link className="text-btn" href={link.href}>
            {link.label}
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>
      <TimelineRows
        label={`Langkah ${name}`}
        items={steps.map((s, i) => ({
          id: s.stage.id,
          content: (
            <StepCard
              step={s}
              active={i === active}
              onDetail={info ? () => onDetail(s.stage.id) : undefined}
            />
          ),
        }))}
      />
      <TimelineLegend />
    </section>
  );
}

function stepStatus({ stage, slots }: Step) {
  if (slots.length !== 1)
    return `${slots.filter((s) => s.status === "Ditetapkan").length}/${slots.length} PD ditetapkan`;
  const [{ status, document }] = slots;
  const waiting = pendingRole(stage, document);
  return status === "Terkunci" || status === "Ditetapkan" || !waiting
    ? status
    : `${status} · menunggu ${stageRoleLabels[waiting]}`;
}

/** Satu langkah: tautan ke tempat unggah dokumennya, atau tombol penjelasan bila `onDetail` diisi. */
function StepCard({
  step,
  active,
  onDetail,
}: {
  step: Step;
  active: boolean;
  onDetail?: () => void;
}) {
  const { state, session } = useStore();
  const { stage, title, pic, slots } = step;
  const tone = stepTone(slots);
  const single = slots.length === 1 ? slots[0] : null;
  const More = onDetail ? Info : ExternalLink;
  const className = `timeline-step tone-${tone} ${active ? "active" : ""}`;
  const hint = `${tones[tone].label} · ${pic}`;
  const content = (
    <>
      <TimelineIcon icon={stepIcons[stage.id] ?? FileText} tone={tone} />
      <strong>{title}</strong>
      <span className="timeline-date">
        {windowLabel(stageWindow(state.stages, stage, slots[0]?.year ?? ""))}
      </span>
      <small className="timeline-status">{stepStatus(step)}</small>
      {involvedIn(session, stage) && <span className="timeline-mine">Tugas Anda</span>}
      {active && (
        <span className="timeline-more">
          <More size={11} />
          {onDetail ? "Lihat informasi" : "Selengkapnya"}
        </span>
      )}
    </>
  );
  return onDetail ? (
    <button type="button" className={className} title={hint} onClick={onDetail}>
      {content}
    </button>
  ) : (
    <Link
      className={className}
      title={hint}
      href={stageHref(
        stage.id,
        single ? { year: single.year, opdId: single.opdId } : undefined,
      )}
    >
      {content}
    </Link>
  );
}

/** Penjelasan satu langkah (mode informasi): isi tabel pedoman dan syaratnya, tanpa unggahan. */
function StepInfo({ step, onClose }: { step: Step; onClose: () => void }) {
  const { state } = useStore();
  const { stage, title, slots } = step;
  const guide = renjaSteps.find((s) => s.id === stage.id);
  const tone = stepTone(slots);
  const Badge = tones[tone].icon;
  const year = slots[0]?.year ?? "";
  const roles = new Set(
    [stage.author, stage.verifier, stage.approver].flatMap((r) =>
      r ? [stageRoleLabels[r]] : [],
    ),
  );
  const prerequisites = stage.prerequisites.flatMap((id) => {
    const before = state.stages.find((s) => s.id === id);
    if (!before) return [];
    const missing = slots.some((s) => s.gate.missing.some((m) => m.stage.id === id));
    return [{ id, name: before.name, missing }];
  });
  const rows: [string, ReactNode][] = [
    ["Uraian kegiatan", guide?.activity],
    ["Output / hasil", guide?.output ?? stage.output],
    ["Penanggung jawab", guide?.pic],
    // Satu peran saja sudah disebut sebagai penanggung jawab.
    ["Alur dokumen", (roles.size > 1 || !guide) && [...roles].join(" → ")],
    ["Waktu pelaksanaan", windowLabel(stageWindow(state.stages, stage, year))],
    ["Cakupan", stage.scope === "daerah" ? "Se-kabupaten" : "Per perangkat daerah"],
    [
      "Berkas dokumen",
      pdfOnly(stage)
        ? "PDF, maksimal 10 MB"
        : "PDF, JPG, PNG, DOCX, atau XLSX, maksimal 10 MB",
    ],
    [
      "Prasyarat",
      prerequisites.length ? (
        <ul>
          {prerequisites.map((p) => (
            <li key={p.id}>
              {p.name} ({p.missing ? "belum ditetapkan" : "sudah ditetapkan"})
            </li>
          ))}
        </ul>
      ) : (
        "Tidak ada, dapat langsung dikerjakan"
      ),
    ],
    ["Keterangan", stage.dueNote || guide?.note],
  ];
  return (
    <Modal title={`${title} · TA ${year}`} onClose={onClose}>
      <p className={`step-info-status tone-${tone}`}>
        <span className="timeline-badge">
          <Badge size={11} strokeWidth={3} />
        </span>
        <strong>{tones[tone].label}</strong>
        {stepStatus(step)}
      </p>
      <dl className="step-info">
        {rows.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </Modal>
  );
}
