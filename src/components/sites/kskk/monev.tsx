"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { ChevronRight, Info } from "lucide-react";
import { useStore, date } from "./store";
import { pageLabel, visiblePages } from "./menu";
import { KPIs, PageHeader, Status, Table } from "./shared";
import { InaugurationNotice, StageState } from "./planning";
import { OverviewModal, StageModal, VillageAggregate, countdown } from "./workflow";
import {
  crossOpd,
  cycleLabel,
  stageTiming,
  todayWita,
  villagesHref,
  type Slot,
} from "@/lib/kskk/workflow";
import { instrumentDeadline, stageRecord, type StageRecord } from "@/lib/kskk/monev";
import {
  findGroup,
  handledAt,
  partOfStage,
  recordedIn,
  type MonevStep,
} from "@/lib/kskk/monev-catalog";
import type { Stage } from "@/lib/supabase/types";

type Row = {
  step: MonevStep;
  /** Tahapan yang mencatat langkah ini; kosong bila belum ada. */
  records: StageRecord[];
  /** Tahapan lain yang mencakup langkah ini. */
  parent: StageRecord | null;
  /** Halaman modul tempat langkah ini dikerjakan. */
  module: string | undefined;
};
const done = ({ records }: Row) => records.length > 0 && records.every((r) => r.done);
const waiting = ({ records }: Row) => records.some((r) => r.waiting);
const late = ({ records }: Row) => records.some((r) => r.late);
const filters: Record<string, { label: string; match: (row: Row) => boolean }> = {
  belum: { label: "Belum selesai", match: (r) => r.records.length > 0 && !done(r) },
  menunggu: { label: "Menunggu Anda", match: waiting },
  terlambat: { label: "Terlambat", match: late },
  selesai: { label: "Selesai", match: done },
  tanpa: {
    label: "Belum ada pencatatan",
    match: (r) => !r.records.length && !r.parent && !r.module,
  },
};

/**
 * Satu kelompok Instrumen Monev (submenu dimensi): langkah, bukti, batas waktu, dan target dari instrumen.
 * Langkah yang sudah punya tahapan memakai dokumen dan jendela yang sama dengan kalender dan halaman
 * lamanya, sehingga tidak ada dokumen yang diunggah dua kali.
 */
export function MonevPage({ id, steps }: { id: string; steps: MonevStep[] }) {
  const { state, session } = useStore();
  const own = crossOpd(session) ? "" : (session?.opdId ?? "");
  const [unit, setUnit] = useState(own);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Slot | null>(null);
  const [overview, setOverview] = useState<{ stage: Stage; year: string } | null>(null);
  const found = findGroup(id);
  if (!session || !found) return null;
  const { dimension, group } = found;
  const work = state.settings.year;
  const today = todayWita();
  const record = (stageId: string) => stageRecord(state, session, stageId, unit, today);
  const rows = steps.map(
    (step): Row => ({
      step,
      records: (recordedIn[step.id] ?? []).flatMap((stageId) => record(stageId) ?? []),
      parent: step.id in partOfStage ? record(partOfStage[step.id]) : null,
      module: handledAt[step.id],
    }),
  );
  const recorded = rows.filter((r) => r.records.length).length;
  const tracked = rows.some((r) => r.records.length || r.parent || r.module);
  const supporting = (group.supporting ?? []).flatMap((stageId) => record(stageId) ?? []);
  const shown = rows.filter((row) => !filter || filters[filter].match(row));
  const unitLabel = unit
    ? (state.opd.find((o) => o.id === unit)?.short ?? unit)
    : "seluruh perangkat daerah";
  const columns = tracked ? 7 : 6;
  const show = ({ stage, year, slots }: StageRecord) => {
    if (slots.length === 1) setOpen(slots[0]);
    else if (year) setOverview({ stage, year });
  };
  return (
    <>
      <PageHeader
        eyebrow={`INSTRUMEN MONEV · DIMENSI ${dimension.no}`}
        title={group.title}
        description={`${steps.length} langkah dimensi ${dimension.title} beserta bukti, batas waktu, dan target ketepatannya.${
          recorded ? " Dokumen yang sama juga tampil di Kalender KSKK dan halaman terkait." : ""
        }`}
      />
      <nav className="monev-links" aria-label="Akses terkait">
        <span>Akses terkait</span>
        {visiblePages(session.role, group.related).map((href) => (
          <Link className="btn" key={href} href={href}>
            {pageLabel(href)}
            <ChevronRight size={13} />
          </Link>
        ))}
      </nav>
      {!tracked && (
        <div className="info-banner">
          <Info size={20} />
          <div>
            <strong>Realisasi langkah ini belum dapat dicatat di aplikasi</strong>
            <p>
              Gunakan halaman ini sebagai acuan bukti, batas waktu, dan target. Data
              pekerjaannya dikelola lewat akses terkait di atas.
            </p>
          </div>
        </div>
      )}
      {rows.some((r) => r.records.some((record) => !record.year)) && <InaugurationNotice />}
      {recorded > 0 && (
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
                <option value="">Seluruh PD (ringkasan)</option>
                {state.opd.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.short}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select
                aria-label="Status"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Semua status</option>
                {Object.entries(filters).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <KPIs
            items={[
              ["Langkah instrumen", rows.length, `${recorded} tercatat di aplikasi`],
              ["Selesai", rows.filter(done).length, unitLabel],
              [
                "Menunggu Anda",
                rows.filter(waiting).length,
                "Unggah, ajukan, atau tetapkan",
              ],
              ["Terlambat", rows.filter(late).length, "Melewati tenggat, belum selesai"],
            ]}
          />
        </>
      )}
      <section className="panel planning-table monev-table">
        <div className="panel-heading">
          <div>
            <h2>Langkah instrumen</h2>
            <p>
              Tahun kerja {work}
              {recorded > 0 && ` · ${unitLabel}`}
            </p>
          </div>
        </div>
        <Table
          headers={[
            "No.",
            "Langkah KSKK",
            "Variabel / sub-indikator",
            "Bukti",
            "Batas waktu",
            "Target ketepatan",
            ...(tracked ? ["Status"] : []),
          ]}
        >
          {shown.map((row, i) => {
            const part = partOf(group.parts, row.step.id);
            const previous = i ? partOf(group.parts, shown[i - 1].step.id) : undefined;
            return (
              <Fragment key={row.step.id}>
                {part && part !== previous && (
                  <tr className="monev-part">
                    <th colSpan={columns} scope="colgroup">
                      {part.title}
                    </th>
                  </tr>
                )}
                <StepRow
                  row={row}
                  work={work}
                  tracked={tracked}
                  onOpen={setOpen}
                  onShow={show}
                />
              </Fragment>
            );
          })}
          {!shown.length && (
            <tr>
              <td colSpan={columns} className="empty">
                Tidak ada langkah dengan status ini.
              </td>
            </tr>
          )}
        </Table>
      </section>
      {supporting.length > 0 && (
        <section className="panel planning-table monev-table">
          <div className="panel-heading">
            <div>
              <h2>Tahapan pendukung</h2>
              <p>Dikerjakan pada alur kerja KSKK, di luar langkah instrumen.</p>
            </div>
          </div>
          <Table headers={["Tahapan", "Keluaran", "Batas waktu", "Status"]}>
            {supporting.map((r) => (
              <tr key={r.stage.id}>
                <td className="text">
                  <strong>{r.stage.name}</strong>
                </td>
                <td className="text">{r.stage.output}</td>
                <td className="text">
                  {unbroken(stageTiming(r.stage, undefined, state.stages))}
                  <RecordDeadline record={r} />
                </td>
                <td>
                  <RecordState record={r} onOpen={setOpen} onShow={show} />
                </td>
              </tr>
            ))}
          </Table>
        </section>
      )}
      {overview && (
        <OverviewModal
          stage={overview.stage}
          year={overview.year}
          onOpen={(opdId) => {
            const slot = stageRecord(state, session, overview.stage.id, opdId, today)?.slots[0];
            setOverview(null);
            if (slot) setOpen(slot);
          }}
          onClose={() => setOverview(null)}
        />
      )}
      {open && (
        <StageModal
          stageId={open.stage.id}
          year={open.year}
          opdId={open.opdId}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/** "N-1" tidak terpenggal di akhir baris. */
const unbroken = (text: string) =>
  text.split(/(N-1)/).map((part, i) =>
    part === "N-1" ? (
      <span className="nowrap" key={i}>
        {part}
      </span>
    ) : (
      part
    ),
  );
/** Bagian yang memuat langkah ini: bagian terakhir yang dimulai pada atau sebelum langkah tersebut. */
const partOf = (
  parts: readonly { title: string; from: string }[] | undefined,
  stepId: string,
) => parts?.findLast((part) => part.from <= stepId);

function StepRow({
  row: { step, records, parent, module },
  work,
  tracked,
  onOpen,
  onShow,
}: {
  row: Row;
  work: string;
  tracked: boolean;
  onOpen: (slot: Slot) => void;
  onShow: (record: StageRecord) => void;
}) {
  const due = records.length ? null : instrumentDeadline(step.deadline, work);
  return (
    <tr>
      <td>{step.no || "—"}</td>
      <td className="text">
        <strong>{step.name}</strong>
        <small>{step.id}</small>
      </td>
      <td className="text">{step.variable}</td>
      <td className="text">{step.evidence}</td>
      <td className="text">
        {step.deadline ? unbroken(step.deadline) : <Status value="Perlu konfirmasi" />}
        {due && (
          <small>
            {date(due.date)} · TA {due.year}
          </small>
        )}
        {records.map(
          (r) =>
            r.deadline && (
              <RecordDeadline
                key={r.stage.id}
                record={r}
                name={records.length > 1 ? r.stage.name : step.deadline ? "" : "Kalender KSKK"}
              />
            ),
        )}
      </td>
      <td className="text">{step.target || <Status value="Perlu konfirmasi" />}</td>
      {tracked && (
        <td>
          {records.map((r) => (
            <div className="monev-record" key={r.stage.id}>
              {records.length > 1 && <b>{r.stage.name}</b>}
              <RecordState record={r} onOpen={onOpen} onShow={onShow} />
            </div>
          ))}
          {parent && (
            <>
              <small>Dicatat bersama tahapan {parent.stage.name}</small>
              <div className="planning-action">
                <button className="text-btn" onClick={() => onShow(parent)}>
                  Buka tahapan
                  <ChevronRight size={13} />
                </button>
              </div>
            </>
          )}
          {module && (
            <>
              <small>Dicatat di {pageLabel(module)}</small>
              <div className="planning-action">
                <Link className="text-btn" href={module}>
                  Buka halaman
                  <ChevronRight size={13} />
                </Link>
              </div>
            </>
          )}
          {!records.length && !parent && !module && <small>Belum ada pencatatan</small>}
        </td>
      )}
    </tr>
  );
}

/** Tenggat yang berlaku untuk dokumennya beserta sisa hari; tahapan terkunci tidak ditandai terlambat. */
function RecordDeadline({ record, name }: { record: StageRecord; name?: string }) {
  const { stage, year, slots, deadline } = record;
  const single = slots.length === 1 ? slots[0] : null;
  if (!deadline || !year) return null;
  return (
    <>
      <small>
        {name && `${name}: `}
        {date(deadline)} · {cycleLabel(stage, year)}
      </small>
      {single && single.status !== "Terkunci" && <div>{countdown(single)}</div>}
    </>
  );
}

function RecordState({
  record,
  onOpen,
  onShow,
}: {
  record: StageRecord;
  onOpen: (slot: Slot) => void;
  onShow: (record: StageRecord) => void;
}) {
  if (!record.tally)
    return (
      <StageState
        stage={record.stage}
        slots={record.slots}
        onOpen={onOpen}
        onOverview={() => onShow(record)}
      />
    );
  return (
    <>
      <VillageAggregate tally={record.tally} />
      <div className="planning-action">
        <Link className="text-btn" href={villagesHref(record.year ?? undefined)}>
          Per desa
          <ChevronRight size={13} />
        </Link>
      </div>
    </>
  );
}
