"use client";
import { Fragment, type CSSProperties } from "react";
import Link from "next/link";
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
import {
  calendarHref,
  crossOpd,
  cycleFor,
  involvedIn,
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

type Step = { stage: Stage; title: string; pic: string; slots: Slot[] };

/**
 * Timeline pengerjaan pada Alur Kerja KSKK: langkah perencanaan (Renja PD) dan penganggaran tahun
 * kerja aktif, masing-masing mengarah ke tempat dokumennya dikerjakan.
 */
export function WorkTimeline() {
  const { state, session } = useStore();
  const today = todayWita();
  const work = state.settings.year;
  const own = crossOpd(session) ? null : (session?.opdId ?? null);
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
  const planning = renjaSteps.flatMap((s) => {
    const stage = state.stages.find((x) => x.id === s.id);
    return stage ? [step(stage, s.title, s.pic)] : [];
  });
  const budgeting = state.stages
    .filter((s) => s.phase === "penganggaran" && !s.workspace)
    .map((s) => step(s));
  const year = renjaYear(work);
  const unit = own
    ? (state.opd.find((o) => o.id === own)?.short ?? own)
    : "seluruh perangkat daerah";
  return (
    <>
      <Track
        title={`Timeline Perencanaan · Renja PD TA ${year}`}
        note={`Dikerjakan pada tahun kerja ${work} · ${unit}. Dokumen tiap langkah diunggah di Dokumen Perencanaan.`}
        link={{ href: planningDocumentsHref, label: "Dokumen Perencanaan" }}
        steps={planning}
      />
      {/* Tim Penyusun Renja hanya bekerja pada alur Renja PD-nya. */}
      {session?.role !== "Tim Penyusun Renja" && (
        <Track
          title={`Timeline Penganggaran · TA ${year}`}
          note={`SSH, KUA-PPAS, RKA, APBD, dan DPA yang dikerjakan pada ${work} · ${unit}.`}
          link={{ href: calendarHref, label: "Kalender KSKK" }}
          steps={budgeting}
        />
      )}
    </>
  );
}

function Track({
  title,
  note,
  link,
  steps,
}: {
  title: string;
  note: string;
  link: { href: string; label: string };
  steps: Step[];
}) {
  if (!steps.length) return null;
  // Baris seimbang, paling banyak lima langkah per baris (6 → 3+3, 8 → 4+4).
  const perRow = Math.ceil(steps.length / Math.ceil(steps.length / 5));
  const rows = Array.from({ length: Math.ceil(steps.length / perRow) }, (_, r) =>
    steps.slice(r * perRow, (r + 1) * perRow),
  );
  const active = steps.findIndex((s) => stepTone(s.slots) !== "done");
  return (
    <section
      className="panel work-timeline"
      style={{ "--per-row": perRow } as CSSProperties}
    >
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{note}</p>
        </div>
        <Link className="text-btn" href={link.href}>
          {link.label}
          <ArrowRight size={13} />
        </Link>
      </div>
      <div className="timeline-body">
        {rows.map((row, r) => (
          <Fragment key={r}>
            {r > 0 && (
              <div className="timeline-turn" aria-hidden="true">
                <ChevronDown size={16} />
              </div>
            )}
            <ol className="timeline-row" start={r * perRow + 1}>
              {row.map((s, i) => (
                <li className="timeline-cell" key={s.stage.id}>
                  <StepCard step={s} active={r * perRow + i === active} />
                </li>
              ))}
            </ol>
          </Fragment>
        ))}
      </div>
      <ul className="timeline-legend" aria-label="Keterangan status">
        {Object.entries(tones).map(([tone, { icon: Icon, label }]) => (
          <li key={tone} className={`tone-${tone}`}>
            <span className="timeline-badge">
              <Icon size={10} strokeWidth={3} />
            </span>
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

function StepCard({ step: { stage, title, pic, slots }, active }: { step: Step; active: boolean }) {
  const { state, session } = useStore();
  const tone = stepTone(slots);
  const Icon = stepIcons[stage.id] ?? FileText;
  const Badge = tones[tone].icon;
  const single = slots.length === 1 ? slots[0] : null;
  const year = slots[0]?.year ?? "";
  const decided = slots.filter((s) => s.status === "Ditetapkan").length;
  const waiting = single ? pendingRole(stage, single.document) : null;
  const status = !single
    ? `${decided}/${slots.length} PD ditetapkan`
    : single.status === "Terkunci" || single.status === "Ditetapkan"
      ? single.status
      : `${single.status}${waiting ? ` · menunggu ${stageRoleLabels[waiting]}` : ""}`;
  return (
    <Link
      className={`timeline-step tone-${tone} ${active ? "active" : ""}`}
      href={stageHref(
        stage.id,
        single ? { year: single.year, opdId: single.opdId } : undefined,
      )}
      title={`${tones[tone].label} · ${pic}`}
    >
      <span className="timeline-icon">
        <Icon size={30} strokeWidth={1.6} />
        <span className="timeline-badge" role="img" aria-label={tones[tone].label}>
          <Badge size={11} strokeWidth={3} />
        </span>
      </span>
      <strong>{title}</strong>
      <span className="timeline-date">
        {windowLabel(stageWindow(state.stages, stage, year))}
      </span>
      <small className="timeline-status">{status}</small>
      {involvedIn(session, stage) && <span className="timeline-mine">Tugas Anda</span>}
      {active && (
        <span className="timeline-more">
          <ExternalLink size={11} />
          Selengkapnya
        </span>
      )}
    </Link>
  );
}
