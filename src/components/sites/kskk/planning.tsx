"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Upload,
} from "lucide-react";
import { useStore, date } from "./store";
import { KPIs, PageHeader, Status, Table } from "./shared";
import { Aggregate, OverviewModal, StageModal, countdown } from "./workflow";
import {
  calendarHref,
  crossOpd,
  cycleLabel,
  documentName,
  hasStageRole,
  involvedIn,
  isController,
  pdfOnly,
  pendingRole,
  periodYear,
  renjaSteps,
  renjaYear,
  roleLabel,
  slotFor,
  stageRoleLabels,
  stageTiming,
  todayWita,
  waitsFor,
  type Slot,
} from "@/lib/kskk/workflow";
import type { FlowPage } from "@/lib/kskk/flows";
import type { Profile, Stage } from "@/lib/supabase/types";

/** Kolom tabel pedoman; yang kosong diambil dari tahapannya (nama, output, keterangan tenggat). */
type StepGuide = {
  id: string;
  activity: string;
  pic: string;
  title?: string;
  output?: string;
  note?: string;
  alongside?: string;
};
type Row = {
  no: number;
  title: string;
  output: string;
  note: string;
  guide: StepGuide;
  stage: Stage;
  /** Kosong bila siklusnya belum ada: tanggal pelantikan KDH belum diisi. */
  slots: Slot[];
};
type Track = { title: string; short: string; note: string; steps: readonly StepGuide[] };

const complete = (row: Row) =>
  row.slots.length > 0 && row.slots.every((s) => s.status === "Ditetapkan");

/**
 * Halaman kerja tahapan: satu tabel per alur sesuai tabel pedoman, tugas akun yang masuk, dan jendela
 * dokumennya. Langkah terbuka setelah langkah sebelumnya ditetapkan; database menegakkan gerbang yang sama.
 */
function StagePage({
  title,
  description,
  counter,
  cycle,
  year,
  yearFilter,
  tracks,
  subject,
  helper,
  notice,
}: {
  title: string;
  description: string;
  /** Label KPI jumlah langkah. */
  counter: string;
  cycle: string;
  year: string | null;
  yearFilter: ReactNode;
  tracks: Track[];
  subject: string;
  helper: string;
  notice?: ReactNode;
}) {
  const { state, session } = useStore();
  const params = useSearchParams();
  const today = todayWita();
  const own = crossOpd(session) ? "" : (session?.opdId ?? "");
  const [unit, setUnit] = useState(own || params.get("opd") || "");
  const linked = state.stages.find((s) => s.id === params.get("stage"));
  const [open, setOpen] = useState<{
    stageId: string;
    opdId: string | null;
    year: string;
  } | null>(() => {
    const cycleYear = params.get("year") ?? year;
    return linked && cycleYear
      ? { stageId: linked.id, opdId: params.get("opd"), year: cycleYear }
      : null;
  });
  const [overview, setOverview] = useState<Stage | null>(null);
  if (!session) return null;
  const opdIds = unit ? [unit] : state.opd.map((o) => o.id);
  const groups = tracks.map((track) => ({
    ...track,
    rows: track.steps.flatMap((guide, i): Row[] => {
      const stage = state.stages.find((s) => s.id === guide.id);
      if (!stage) return [];
      const targets = stage.scope === "daerah" ? [null] : opdIds;
      return [
        {
          no: i + 1,
          title: guide.title ?? stage.name,
          output: guide.output ?? stage.output,
          note: guide.note ?? stage.dueNote,
          guide,
          stage,
          slots: year
            ? targets.map((opd) => slotFor(state, stage, year, opd, today))
            : [],
        },
      ];
    }),
  }));
  const rows = groups.flatMap((g) => g.rows);
  const several = groups.length > 1;
  const duties = groups
    .map((g) => ({ ...g, mine: g.rows.filter((r) => involvedIn(session, r.stage)) }))
    .filter((g) => g.mine.length);
  const admin = session.role === "Admin KSKK";
  const unitLabel = unit
    ? (state.opd.find((o) => o.id === unit)?.short ?? unit)
    : "seluruh perangkat daerah";
  const openSlot = (slot: Slot) =>
    setOpen({ stageId: slot.stage.id, opdId: slot.opdId, year: slot.year });
  return (
    <>
      <PageHeader
        eyebrow="PERENCANAAN & PENGANGGARAN"
        title={title}
        description={description}
        actions={
          <Link className="btn" href={calendarHref}>
            <CalendarDays size={15} />
            Kalender KSKK
          </Link>
        }
      />
      <div className="info-banner workflow-role">
        <ClipboardList size={20} />
        <div>
          <strong>Masuk sebagai {roleLabel(session.role)}</strong>
          <p>
            {duties.length
              ? `Tanggung jawab Anda: ${
                  several
                    ? duties
                        .map((g) => `${g.short} langkah ${g.mine.map((r) => r.no).join(", ")}`)
                        .join("; ")
                    : duties[0].mine.map((r) => `${r.no}. ${r.title}`).join(" · ")
                }.`
              : admin
                ? "Administrator sistem dapat bertindak untuk semua penanggung jawab; setiap tindakan tercatat atas nama akun Anda."
                : `Anda memantau penyusunan ${subject}; tidak ada langkah yang menjadi tanggung jawab Anda.`}
          </p>
        </div>
      </div>
      {notice}
      {own && year && <OwnTasks groups={groups} session={session} onOpen={openSlot} />}
      <div className="filters">
        {yearFilter}
        <label>
          Perangkat Daerah
          <select
            aria-label="Perangkat Daerah"
            value={unit}
            disabled={!!own}
            onChange={(e) => setUnit(e.target.value)}
          >
            <option value="">Seluruh PD (ringkasan)</option>
            {state.opd.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short}
              </option>
            ))}
          </select>
        </label>
      </div>
      <KPIs
        items={[
          [counter, rows.length, cycle],
          ["Ditetapkan", rows.filter(complete).length, unitLabel],
          [
            "Menunggu Anda",
            rows.reduce((n, r) => n + r.slots.filter((s) => waitsFor(session, s)).length, 0),
            "Dokumen yang perlu Anda unggah, ajukan, atau tetapkan",
          ],
          [
            "Terlambat",
            rows.filter((r) =>
              r.slots.some(
                (s) => s.late && !["Ditetapkan", "Terkunci"].includes(s.status),
              ),
            ).length,
            "Melewati tenggat, belum ditetapkan",
          ],
        ]}
      />
      {groups.map((group) => (
        <section className="panel planning-table" key={group.title}>
          <div className="panel-heading">
            <div>
              <h2>{group.title}</h2>
              <p>
                {group.note} · {unitLabel}
              </p>
            </div>
          </div>
          <Table
            headers={[
              "No.",
              "Tahapan Pelaksanaan",
              "Uraian Kegiatan",
              "Waktu Pelaksanaan",
              "Output/Hasil",
              "Penanggung Jawab",
              "Keterangan",
              "Status",
            ]}
          >
            {group.rows.map((row) => (
              <PlanningRow
                key={row.stage.id}
                row={row}
                mine={involvedIn(session, row.stage)}
                onOpen={openSlot}
                onOverview={() => setOverview(row.stage)}
              />
            ))}
            {!group.rows.length && (
              <tr>
                <td colSpan={8} className="empty">
                  Tahapan {group.short} belum tersedia. Jalankan migrasi alur kerja terbaru.
                </td>
              </tr>
            )}
          </Table>
        </section>
      ))}
      <p className="helper">{helper}</p>
      {overview && year && (
        <OverviewModal
          stage={overview}
          year={year}
          onOpen={(opdId) => {
            setOverview(null);
            setOpen({ stageId: overview.id, opdId, year });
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
    </>
  );
}

/**
 * Dokumen Perencanaan: tabel "Rencana Kerja Perangkat Daerah" pedoman KSKK. Setiap penanggung jawab
 * mengunggah dokumen langkahnya di sini (Bupati: SE dan Keputusan Renja, Sekda: SOP, PD: SK Tim dan
 * Rancangan Akhir, Tim Penyusun Renja: Rancangan Awal). SOP tidak dapat disusun sebelum SE Bupati terbit.
 */
export function PlanningDocuments() {
  const { state } = useStore();
  const work = state.settings.year;
  const year = renjaYear(work);
  return (
    <StagePage
      title="Dokumen Perencanaan"
      description={`Unggah dan tetapkan dokumen Rencana Kerja Perangkat Daerah TA ${year} sesuai pedoman KSKK. Setiap langkah terbuka setelah dokumen langkah sebelumnya ditetapkan.`}
      counter="Langkah Renja"
      cycle={`TA ${year}`}
      year={year}
      subject="Renja PD"
      yearFilter={
        <label>
          Tahun Anggaran Renja
          <select
            aria-label="Tahun Anggaran Renja"
            value={year}
            disabled
            title={`Disusun pada tahun kerja ${work} (N-1)`}
          >
            <option value={year}>TA {year}</option>
          </select>
        </label>
      }
      tracks={[
        {
          title: "Rencana Kerja Perangkat Daerah",
          short: "Renja",
          note: `TA ${year} · disusun pada tahun kerja ${work}`,
          steps: renjaSteps.map((step) => ({ ...step, note: step.note ?? "" })),
        },
      ]}
      helper="Dokumen Renja diunggah dalam format PDF. SOP Penyusunan Renja PD baru dapat disusun dan ditetapkan Sekretaris Daerah setelah SE Bupati terbit (ditetapkan); langkah perangkat daerah terbuka setelah SOP ditetapkan. Tenggat mengikuti Kalender KSKK dan dapat diatur Tim Pengendali."
    />
  );
}

/**
 * Alur pedoman di luar Renja: RPJMD & Renstra (sekali per masa jabatan KDH), APBD Perubahan beserta SSH
 * Perubahan, dan Data Sektoral (setiap tahun anggaran).
 */
export function FlowDocuments({ page }: { page: FlowPage }) {
  const { state } = useStore();
  const params = useSearchParams();
  const stages = page.flows.flatMap((flow) =>
    flow.steps.flatMap((step) => state.stages.find((s) => s.id === step.id) ?? []),
  );
  const periodic = stages.some((s) => s.cycle === "periode");
  const current = periodic ? periodYear(state.settings) : state.settings.year;
  // Siklus sebelumnya tetap dapat dibuka selama sudah memiliki dokumen.
  const years = [
    ...new Set([
      ...(current ? [current] : []),
      ...state.stageDocuments
        .filter((d) => stages.some((s) => s.id === d.stageId))
        .map((d) => d.year),
      ...(/^\d{4}$/.test(params.get("year") ?? "") ? [params.get("year")!] : []),
    ]),
  ].sort();
  const [chosen, setChosen] = useState(params.get("year") ?? "");
  const year = years.includes(chosen) ? chosen : current;
  const label = (value: string) => cycleLabel(stages[0], value);
  return (
    <StagePage
      title={page.title}
      description={page.description}
      counter="Langkah"
      cycle={year ? label(year) : "Siklus belum ditentukan"}
      year={year}
      subject={page.flows.map((f) => f.short).join(" dan ")}
      yearFilter={
        <label>
          {periodic ? "Periode" : "Tahun Anggaran"}
          <select
            aria-label={periodic ? "Periode" : "Tahun Anggaran"}
            value={year ?? ""}
            disabled={years.length < 2}
            onChange={(e) => setChosen(e.target.value)}
          >
            {!year && <option value="">Belum ditentukan</option>}
            {years.map((y) => (
              <option key={y} value={y}>
                {label(y)}
              </option>
            ))}
          </select>
        </label>
      }
      tracks={page.flows.map((flow) => ({
        title: flow.title,
        short: flow.short,
        note: `Pedoman ${flow.reference} · ${year ? label(year) : "periode belum ditentukan"}`,
        steps: flow.steps,
      }))}
      helper={page.helper}
      notice={periodic && !current && <InaugurationNotice />}
    />
  );
}

/** RPJMD dan Renstra belum memiliki siklus selama tanggal pelantikan KDH kosong. */
export function InaugurationNotice() {
  const { session } = useStore();
  return (
    <div className="info-banner">
      <CalendarDays size={20} />
      <div>
        <strong>Tanggal pelantikan KDH belum diisi</strong>
        <p>
          Siklus dan tenggat RPJMD serta Renstra PD dihitung dari tanggal ini.
          Dokumen dapat diunggah setelah Tim Pengendali mengisinya di Pengaturan.
        </p>
      </div>
      {isController(session) && (
        <Link className="btn" href="/pengaturan">
          Isi di Pengaturan
        </Link>
      )}
    </div>
  );
}

/** Kalimat tugas dan tombolnya menurut keadaan dokumen. */
function taskFor({ stage, document }: Slot): { text: string; button: string } {
  if (!document || (document.status === "Draf" && !document.evidence.length))
    return {
      text: `Siapkan ${documentName(stage)}${pdfOnly(stage) ? " dalam bentuk PDF" : ""}, lalu unggah di sini.`,
      button: "Unggah dokumen",
    };
  if (document.status === "Draf")
    return {
      text: "Berkas sudah tersimpan, tetapi belum dikirim. Tinggal satu langkah lagi.",
      button: "Lanjutkan",
    };
  if (document.status === "Revisi")
    return {
      text: `Dokumen dikembalikan untuk diperbaiki${document.reviewNote ? `: “${document.reviewNote}”` : "."}`,
      button: "Perbaiki dokumen",
    };
  return {
    text: "Dokumen sudah diajukan dan menunggu keputusan Anda.",
    button: "Periksa dokumen",
  };
}

/** Akun PD: langkah yang menunggu tindakannya, agar tidak perlu dicari di tabel. */
function OwnTasks({
  groups,
  session,
  onOpen,
}: {
  groups: { short: string; rows: Row[] }[];
  session: Profile;
  onOpen: (slot: Slot) => void;
}) {
  const several = groups.length > 1;
  const tasks = groups.flatMap(({ short, rows }) =>
    rows.flatMap((row) =>
      row.slots
        .filter((slot) => waitsFor(session, slot))
        .map((slot) => ({ row, slot, short })),
    ),
  );
  const waiting = groups.flatMap(({ short, rows }) => {
    const current = rows.find((r) => !complete(r));
    const role = current && pendingRole(current.stage, current.slots[0]?.document);
    return current && role ? [{ short, current, role }] : [];
  });
  return (
    <section className="own-tasks" aria-label="Yang perlu Anda kerjakan">
      <h2>Yang perlu Anda kerjakan</h2>
      {tasks.map(({ row, slot, short }) => {
        const { text, button } = taskFor(slot);
        return (
          <div className="own-task" key={slot.stage.id}>
            <span className="own-task-no">{row.no}</span>
            <div>
              <strong>
                {several && `${short} · `}
                {row.title}
              </strong>
              <p>{text}</p>
              {slot.deadline && (
                <small>
                  Batas waktu {date(slot.deadline)} {countdown(slot)}
                </small>
              )}
            </div>
            <button className="btn primary" onClick={() => onOpen(slot)}>
              {button === "Unggah dokumen" ? <Upload size={18} /> : <ArrowRight size={18} />}
              {button}
            </button>
          </div>
        );
      })}
      {!tasks.length && (
        <div className="own-task empty">
          <CircleCheck size={24} />
          <div>
            <strong>Tidak ada yang perlu Anda kerjakan saat ini</strong>
            {waiting.map(({ short, current, role }) => (
              <p key={short}>
                {several && `${short}: `}
                Langkah {current.no} ({current.title}) sedang menunggu{" "}
                {stageRoleLabels[role]}.
              </p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function PlanningRow({
  row: { no, title, output, note, guide, stage, slots },
  mine,
  onOpen,
  onOverview,
}: {
  row: Row;
  mine: boolean;
  onOpen: (slot: Slot) => void;
  onOverview: () => void;
}) {
  const { state } = useStore();
  const single = slots.length === 1 ? slots[0] : null;
  const deadline = slots[0]?.deadline ?? null;
  return (
    <tr className={mine ? "planning-mine" : ""}>
      <td>{no}</td>
      <td className="text">
        <strong>{title}</strong>
        <small>
          {stage.scope === "daerah" ? "Se-kabupaten" : "Per perangkat daerah"}
        </small>
      </td>
      <td className="text uraian">{guide.activity}</td>
      <td className="text">
        {stageTiming(stage, guide.alongside, state.stages)}
        {deadline && <small>{date(deadline)}</small>}
        {/* Langkah terkunci tertahan langkah sebelumnya; keterlambatannya tidak ditandai ulang. */}
        {single && single.status !== "Terkunci" && <div>{countdown(single)}</div>}
      </td>
      <td className="text">{output}</td>
      <td className="text">
        {guide.pic}
        {mine && <small className="planning-you">Tugas Anda</small>}
      </td>
      <td className="text">{note}</td>
      <td>
        <StageState
          stage={stage}
          slots={slots}
          onOpen={onOpen}
          onOverview={onOverview}
        />
      </td>
    </tr>
  );
}

/** Status dokumen satu tahapan beserta tombolnya: satu slot, atau ringkasan seluruh perangkat daerah. */
export function StageState({
  stage,
  slots,
  onOpen,
  onOverview,
}: {
  stage: Stage;
  /** Kosong bila siklusnya belum ada: tanggal pelantikan KDH belum diisi. */
  slots: Slot[];
  onOpen: (slot: Slot) => void;
  onOverview: () => void;
}) {
  const { session } = useStore();
  const single = slots.length === 1 ? slots[0] : null;
  const waiting = single && pendingRole(stage, single.document);
  return (
    <>
      {single ? (
        <>
          <Status value={single.status} />
          {single.status === "Terkunci" ? (
            <small>
              Terbuka setelah{" "}
              {single.gate.missing.map((m) => m.stage.name).join(", ")}{" "}
              ditetapkan
            </small>
          ) : single.status !== "Ditetapkan" && waiting ? (
            <small>Menunggu {stageRoleLabels[waiting]}</small>
          ) : null}
          {single.gate.unlocked && <small>Dibuka Tim Pengendali</small>}
        </>
      ) : slots.length ? (
        <Aggregate slots={slots} />
      ) : (
        <small>Menunggu tanggal pelantikan KDH</small>
      )}
      <div className="planning-action">
        {!slots.length ? null : !single ? (
          <button className="text-btn" onClick={onOverview}>
            Per PD
            <ChevronRight size={13} />
          </button>
        ) : single.document ? (
          <button className="text-btn" onClick={() => onOpen(single)}>
            Buka
            <ChevronRight size={13} />
          </button>
        ) : single.status === "Terkunci" ? (
          <button className="text-btn" onClick={() => onOpen(single)}>
            Lihat prasyarat
          </button>
        ) : hasStageRole(session, stage.author, single.opdId) ? (
          <button
            className="btn primary planning-upload"
            onClick={() => onOpen(single)}
          >
            <Upload size={13} />
            Unggah dokumen
          </button>
        ) : (
          <button className="text-btn" onClick={() => onOpen(single)}>
            Detail
            <ChevronRight size={13} />
          </button>
        )}
      </div>
    </>
  );
}
