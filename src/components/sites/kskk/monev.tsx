"use client";
import { PdSelect, usePdFilter } from "./pd-filter";
import { reviewerFor, supportingStages } from "@/lib/kskk/reviewers";
import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, FolderOpen } from "lucide-react";
import { useStore, date } from "./store";
import { opensRecap, pageLabel, recapHref, uploadsHref, visiblePages } from "./menu";
import { KPIs, PageHeader, Status, Table } from "./shared";
import { InaugurationNotice, StageAction, StageStatus } from "./planning";
import { InstrumentAction, InstrumentModal, InstrumentStatus, InstrumentStepForm } from "./instrument";
import { OverviewModal, StageModal, VillageAggregate, countdown } from "./workflow";
import { StageList, StagesToggle } from "./tahapan";
import {
  cycleLabel,
  instrumentSummary,
  stageTiming,
  todayWita,
  villagesHref,
  type InstrumentSummary,
  type Slot,
} from "@/lib/kskk/workflow";
import { instrumentDeadline, stageRecord, type StageRecord } from "@/lib/kskk/monev";
import { indicatorBook, type Indicator } from "@/lib/kskk/monev-score";
import { stagesByStep, type DueInputs, type InstrumentStage } from "@/lib/kskk/tahapan";
import {
  findGroup,
  handledAt,
  partOfStage,
  recordedIn,
  type MonevStep,
} from "@/lib/kskk/monev-catalog";
import type { ApbdEntry, Stage } from "@/lib/supabase/types";
import { apbdChecks, apbdHref, type ApbdCheck } from "@/lib/kskk/apbd";
import { ApbdEntries } from "./apbd-entries";

type Row = {
  step: MonevStep;
  /** Tahapan yang mencatat langkah ini; kosong bila belum ada. */
  records: StageRecord[];
  /** Tahapan lain yang mencakup langkah ini. */
  parent: StageRecord | null;
  /** Halaman modul tempat langkah ini dikerjakan. */
  module: string | undefined;
  /** Catatan langkah ini pada tabel instrument_records. */
  entry: InstrumentSummary | null;
  /** Skor pemeriksa dimensi; kosong pada ringkasan seluruh PD karena skor langkah PD ditetapkan per PD. */
  indicator: Indicator | undefined;
  /** Tahapan kerja langkah ini dari tabel instrument_stages. */
  stages: InstrumentStage[];
  checks: ApbdCheck[];
  submissions: ApbdEntry[];
  pendingApbd: boolean;
};
const recordedBy = ({ records, entry }: Row) => [...records, ...(entry ? [entry] : [])];
const done = (row: Row) => recordedBy(row).length > 0 && recordedBy(row).every((r) => r.done);
const waiting = (row: Row) => row.pendingApbd || recordedBy(row).some((r) => r.waiting);
const late = (row: Row) => recordedBy(row).some((r) => r.late);
const filters: Record<string, { label: string; match: (row: Row) => boolean }> = {
  belum: { label: "Belum selesai", match: (r) => recordedBy(r).length > 0 && !done(r) },
  menunggu: { label: "Menunggu Anda", match: waiting },
  terlambat: { label: "Terlambat", match: late },
  selesai: { label: "Selesai", match: done },
};

/**
 * Satu kelompok Instrumen Monev (submenu dimensi): langkah, bukti, batas waktu, dan target dari instrumen.
 * Langkah yang sudah punya tahapan memakai dokumen dan jendela yang sama dengan kalender dan halaman
 * lamanya, sehingga tidak ada dokumen yang diunggah dua kali; langkah lain dicatat pada tabel instrumen,
 * dan isinya mengikuti master yang dapat diubah administrator.
 */
export function MonevPage({ id, steps }: { id: string; steps: MonevStep[] }) {
  const { state, session } = useStore();
  const { unit, setUnit } = usePdFilter();
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Slot | null>(null);
  const [overview, setOverview] = useState<{ stage: Stage; year: string } | null>(null);
  const params = useSearchParams();
  const linkedStep = params.get("langkah");
  const linkedCheck = params.get("apbd");
  useEffect(() => {
    if (linkedCheck && linkedStep) {
      document.getElementById(`pantau-${linkedStep}-${linkedCheck}`)?.scrollIntoView({ block: "start" });
    }
  }, [linkedStep, linkedCheck]);
  // Tautan kotak masuk langsung membuka catatan langkahnya.
  const [entryId, setEntryId] = useState(params.get("step"));
  const [editing, setEditing] = useState<string | null>(null);
  const found = findGroup(id);
  if (!session || !found) return null;
  const { dimension, group } = found;
  const reviewer = reviewerFor(session.role);
  if (reviewer && reviewer.code !== "D" + dimension.no)
    return <p>Dimensi ini di luar tugas Anda. Buka {reviewer.title} dari menu Instrumen Monev.</p>;
  const work = state.settings.year;
  const today = todayWita();
  const record = (stageId: string) => stageRecord(state, session, stageId, unit, today);
  const admin = session.role === "Admin KSKK";
  const master = (stepId: string | null) => state.instrumentSteps.find((s) => s.id === stepId);
  const book = indicatorBook(state, steps);
  const tahapan = stagesByStep(state.instrumentStages);
  // Tanggal batas tahapan: tanggal tetap di tahun kerja, atau dihitung dari tanggal pelantikan di Pengaturan.
  const inputs: DueInputs = { tahun: Number(work), pelantikan: state.settings.inaugurationDate };
  const indicators = new Map(
    [...book(null), ...(unit ? book(unit) : [])].map((i) => [i.step.id, i]),
  );
  const applications = state.apbdEntries.filter((e) => e.status !== "Draf" && (!unit || e.opdId === unit));
  // Jika master dinonaktifkan setelah pengiriman, pengajuan tetap bisa diperiksa
  // dari Kotak Masuk tanpa membuka kembali langkah resmi atau penilaiannya.
  const archivedStep = !admin && linkedStep && groupHas(steps, linkedStep) && master(linkedStep)?.active === false
    ? linkedStep : null;
  const archivedCheck = archivedStep && apbdChecks.find((check) =>
    check.code === linkedCheck && check.steps.includes(archivedStep));
  const rows = steps.flatMap((source): Row[] => {
    const own = master(source.id);
    // Langkah yang dinonaktifkan hanya terlihat oleh administrator, yang dapat mengaktifkannya kembali.
    if (own && !own.active && !admin) return [];
    // Tautan dan pengajuan siklus 2027 tetap tersedia terpisah dari skor tahun aktif.
    const targets = apbdChecks.filter((check) => check.steps.includes(source.id));
    const submissions = applications.filter((e) => targets.some((check) => check.code === e.checkCode));
    const checks = targets.filter((check) => work === "2027" || check.code === linkedCheck
      || submissions.some((e) => e.checkCode === check.code));
    return [
      {
        step: own ? { ...source, ...own } : source,
        records: (recordedIn[source.id] ?? []).flatMap((stageId) => record(stageId) ?? []),
        parent: source.id in partOfStage ? record(partOfStage[source.id]) : null,
        module: handledAt[source.id],
        entry: own ? instrumentSummary(state, session, own, unit, today) : null,
        indicator: indicators.get(source.id),
        stages: tahapan.get(source.id) ?? [],
        checks,
        submissions,
        pendingApbd: submissions.some((e) => reviewer
          ? e.status === "Diajukan" && e.reviewer === reviewer.code
          : e.status === "Dikembalikan" && e.opdId === session.opdId && ["Kepala OPD", "Operator OPD"].includes(session.role)),
      },
    ];
  });
  const opened = master(entryId);
  const edited = master(editing);
  const recorded = rows.filter((r) => recordedBy(r).length).length;
  const supporting = supportingStages(group, reviewer).flatMap((stageId) => record(stageId) ?? []);
  const shown = rows.filter((row) => !filter || filters[filter].match(row));
  const unitLabel = unit
    ? (state.opd.find((o) => o.id === unit)?.short ?? unit)
    : "seluruh perangkat daerah";
  const show = ({ stage, year, slots }: StageRecord) => {
    if (slots.length === 1) setOpen(slots[0]);
    else if (year) setOverview({ stage, year });
  };
  return (
    <>
      <PageHeader
        title={group.title}
        description={`${rows.length} langkah dimensi ${dimension.title} beserta bukti, batas waktu, dan target ketepatannya.${
          !reviewer && rows.some((r) => r.records.length) ? " Dokumen yang sama juga tampil di Kalender KSKK dan halaman terkait." : ""
        }`}
      />
      <nav className="monev-links" aria-label="Akses terkait">
        {reviewer ? (
          <>
            <Link className="btn primary" href={unit ? `${uploadsHref}&opd=${encodeURIComponent(unit)}` : uploadsHref}>
              <FolderOpen size={15} /> Unggahan PD
            </Link>
            <Link className="btn" href="/kotak-masuk">Menunggu pemeriksaan</Link>
          </>
        ) : <span>Akses terkait</span>}
        {!reviewer && visiblePages(session.role, group.related).map((href) => (
          <Link className="btn" key={href} href={href}>
            {pageLabel(href)}
            <ChevronRight size={13} />
          </Link>
        ))}
        {opensRecap(session.role) && (
          <Link
            className="btn"
            href={unit ? `${recapHref}&unit=${unit}&dimensi=${dimension.no}` : recapHref}
          >
            {reviewer ? "Penilaian dimensi" : pageLabel(recapHref)}
            <ChevronRight size={13} />
          </Link>
        )}
      </nav>
      {rows.some((r) => r.records.some((record) => !record.year)) && <InaugurationNotice />}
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
          <PdSelect all="Seluruh PD (ringkasan)" />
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
      {archivedCheck && (
        <section className="panel apbd-point" id={`pantau-${archivedStep}-${archivedCheck.code}`}>
          <h3>{archivedCheck.code} · {archivedCheck.cycle}</h3>
          <p>Langkah {archivedStep} dinonaktifkan. Bukti subkegiatan APBD tetap dapat dipantau.</p>
          <p>{archivedCheck.target}</p>
          <ApbdEntries check={archivedCheck} />
        </section>
      )}
      {recorded > 0 && (
        <KPIs
          items={[
            ["Langkah instrumen", rows.length, `${recorded} tercatat di aplikasi`],
            ["Selesai", rows.filter(done).length, unitLabel],
            [
              "Menunggu Anda",
              rows.filter(waiting).length,
              reviewer ? "Periksa bukti dan verifikasi catatan" : "Unggah, ajukan, atau tetapkan",
            ],
            ["Terlambat", rows.filter(late).length, "Melewati tenggat, belum selesai"],
          ]}
        />
      )}
      <section className="panel planning-table monev-table step-table">
        <div className="panel-heading">
          <div>
            <h2>Langkah instrumen</h2>
            <p>
              Tahun kerja {work}
              {recorded > 0 && ` · ${unitLabel}`} · klik satu langkah untuk melihat rinciannya
            </p>
          </div>
        </div>
        <Table
          headers={["Langkah KSKK", "Batas waktu", "Unggah dokumen"]}
        >
          {shown.map((row, i) => {
            const part = partOf(group.parts, row.step.id);
            const previous = i ? partOf(group.parts, shown[i - 1].step.id) : undefined;
            return (
              <Fragment key={row.step.id}>
                {part && part !== previous && (
                  <tr className="monev-part">
                    <th colSpan={3} scope="colgroup">
                      {part.title}
                    </th>
                  </tr>
                )}
                <StepRow
                  key={linkedStep === row.step.id ? linkedCheck : null}
                  linkedCheck={linkedStep === row.step.id ? linkedCheck : null}
                  row={row}
                  work={work}
                  inputs={inputs}
                  onOpen={setOpen}
                  onShow={show}
                  onEntry={setEntryId}
                  onEdit={setEditing}
                />
              </Fragment>
            );
          })}
          {!shown.length && (
            <tr>
              <td colSpan={3} className="empty">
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
            setUnit(opdId);
            setOverview(null);
            if (slot) setOpen(slot);
          }}
          onClose={() => setOverview(null)}
        />
      )}
      {opened && groupHas(steps, opened.id) && !edited && (
        <InstrumentModal
          key={opened.id}
          step={opened}
          unit={unit}
          onEdit={() => setEditing(opened.id)}
          onClose={() => setEntryId(null)}
        />
      )}
      {edited && <InstrumentStepForm step={edited} onClose={() => setEditing(null)} />}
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

const scoreText = (value: number | null) =>
  value === null ? "—" : value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const groupHas = (steps: MonevStep[], id: string) => steps.some((s) => s.id === id);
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

/** Kolom instrumen yang muncul setelah langkahnya diklik. */
const stepColumns = [
  "No.",
  "Langkah KSKK",
  "Variabel / sub-indikator",
  "Bukti",
  "Batas waktu",
  "Target ketepatan",
  "Status",
];

/** Satu langkah: nama, tanggal batas, dan tombol dokumennya. Bila diklik, barisnya berwarna dan ketujuh kolomnya muncul. */
function StepRow({
  row: { step, records, parent, module, entry, indicator, stages, submissions, checks },
  linkedCheck,
  work,
  inputs,
  onOpen,
  onShow,
  onEntry,
  onEdit,
}: {
  row: Row;
  linkedCheck: string | null;
  work: string;
  inputs: DueInputs;
  onOpen: (slot: Slot) => void;
  onShow: (record: StageRecord) => void;
  onEntry: (stepId: string) => void;
  onEdit: (stepId: string) => void;
}) {
  // Master instrumen menyimpan tenggatnya sendiri; langkah lain dibaca dari teks batas waktunya.
  const due = entry
    ? entry.deadline && { date: entry.deadline, year: entry.year }
    : records.length
      ? null
      : instrumentDeadline(step.deadline, work);
  // Baris tertutup menampilkan tanggalnya saja; kalimat aturannya hanya bila tanggal pastinya belum ada.
  const dates = [
    ...(due ? [{ key: "langkah", name: "", date: due.date }] : []),
    ...records.flatMap((r) =>
      r.deadline && r.year
        ? [{ key: r.stage.id, name: records.length > 1 ? r.stage.name : "", date: r.deadline }]
        : [],
    ),
  ];
  const { session } = useStore();
  const { unit } = usePdFilter();
  const [open, setOpen] = useState(!!linkedCheck);
  const [expanded, setExpanded] = useState(false);
  const toggle = () => setOpen(!open);
  const detailId = `langkah-${step.id}`;
  const pending = submissions.filter((e) => e.status === "Diajukan");
  return (
    <>
      {/* Seluruh baris dapat diklik; tombol namanya melayani papan ketik dan pembaca layar. */}
      <tr
        className={`step-row ${open ? "open" : ""}`}
        onClick={(e) => {
          if (!(e.target as Element).closest("a, button")) toggle();
        }}
      >
        <td className="text">
          <button
            type="button"
            className="step-name"
            aria-expanded={open}
            aria-controls={open ? detailId : undefined}
            onClick={toggle}
          >
            <ChevronDown size={16} aria-hidden />
            <span>{step.name}</span>
          </button>
          {checks.length > 0 && <small className="apbd-label">
            Titik pantau APBD · {checks.length}
            {submissions.length > 0 && ` · ${submissions.length} isian · ${pending.length} menunggu pemeriksaan`}
          </small>}
        </td>
        <td className="text">
          {dates.map((d) => (
            <div className="step-date" key={d.key}>
              {d.name && <small>{d.name}</small>}
              {date(d.date)}
            </div>
          ))}
          {!dates.length &&
            (step.deadline ? unbroken(step.deadline) : <Status value="Perlu konfirmasi" />)}
        </td>
        <td>
          {records.map((r) => (
            <div className="step-action" key={r.stage.id}>
              {records.length > 1 && <small>{r.stage.name}</small>}
              <RecordAction record={r} onOpen={onOpen} onShow={onShow} />
            </div>
          ))}
          {parent && (
            <button className="text-btn" onClick={() => onShow(parent)}>
              Buka tahapan
              <ChevronRight size={13} />
            </button>
          )}
          {module && (
            <Link className="text-btn" href={module}>
              Buka halaman
              <ChevronRight size={13} />
            </Link>
          )}
          {entry && <InstrumentAction summary={entry} onOpen={() => onEntry(step.id)} />}
        </td>
      </tr>
      {open && (
        <tr className="step-detail">
          <td colSpan={3} id={detailId}>
            <Table headers={stepColumns}>
              <tr>
                <td data-label={stepColumns[0]}>{step.no || "—"}</td>
                <td className="text" data-label={stepColumns[1]}>
                  <strong>{step.name}</strong>
                  <small>{step.id}</small>
                </td>
                <td className="text" data-label={stepColumns[2]}>
                  {step.variable || "—"}
                </td>
                <td className="text" data-label={stepColumns[3]}>
                  {step.evidence || "—"}
                </td>
                <td className="text" data-label={stepColumns[4]}>
                  {step.deadline ? unbroken(step.deadline) : <Status value="Perlu konfirmasi" />}
                  {due && (
                    <small>
                      {date(due.date)} · TA {due.year}
                    </small>
                  )}
                  {entry?.deadline &&
                    (entry.reported < entry.slots.length ? (
                      <div>{countdown({ days: entry.days, late: entry.late, status: "Belum dimulai" })}</div>
                    ) : (
                      <div>
                        <span className={`countdown ${entry.late ? "late" : "safe"}`}>
                          {entry.late ? "Lewat tenggat" : "Tepat waktu"}
                        </span>
                      </div>
                    ))}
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
                <td className="text" data-label={stepColumns[5]}>
                  {step.target || <Status value="Perlu konfirmasi" />}
                </td>
                <td data-label={stepColumns[6]}>
                  {records.map((r) => (
                    <div className="monev-record" key={r.stage.id}>
                      {records.length > 1 && <b>{r.stage.name}</b>}
                      <RecordStatus record={r} />
                    </div>
                  ))}
                  {parent && <small>Dicatat bersama tahapan {parent.stage.name}</small>}
                  {module && <small>Dicatat di {pageLabel(module)}</small>}
                  {entry && !entry.step.active && <Status value="Tidak digunakan" />}
                  {entry && <InstrumentStatus summary={entry} onEdit={() => onEdit(step.id)} />}
                  {indicator && indicator.status !== "Belum Dinilai" && (
                    <small className="monev-score">
                      {indicator.status === "Tidak Berlaku"
                        ? "Tidak berlaku menurut pemeriksa dimensi"
                        : `Skor kecepatan ${scoreText(indicator.speed)} · ketepatan ${scoreText(indicator.accuracy)}`}
                    </small>
                  )}
                </td>
              </tr>
            </Table>
            {checks.length > 0 && (
              <section className="apbd-checks" aria-label="Titik pantau APBD">
                <strong>Pemantauan APBD · Tahun kerja 2027</strong>
                <p>Tanggal pantau digunakan untuk memeriksa bukti. Tenggat dan skor tetap mengikuti instrumen.</p>
                {checks.map((check) => (
                  <article key={check.code} id={`pantau-${step.id}-${check.code}`}>
                    <strong>
                      {check.code} · {check.date} 2027 · {check.cycle}
                    </strong>
                    <p>{check.phase.title} · {check.phase.period}</p>
                    <p>{check.target}</p>
                    <p><b>Bukti (MOV)</b> · {check.evidence}</p>
                    <p>{check.note}</p>
                    {!check.reportYear && (
                      <p><b>Peran pada fase ini</b> · Pelaksana {check.phase.executor} · Pengawas {check.phase.supervisor} · Validator {check.phase.validator}</p>
                    )}
                    <ApbdEntries check={check} />
                    {!reviewerFor(session?.role) && session?.role !== "Tim Penyusun Renja" && (
                      <Link className="text-btn" href={apbdHref(check.code, unit)}>
                        Buka tahapan {check.phase.id}<ChevronRight size={14} />
                      </Link>
                    )}
                  </article>
                ))}
              </section>
            )}
            {stages.length > 0 && (
              <StagesToggle
                stepId={step.id}
                count={stages.length}
                open={expanded}
                onToggle={() => setExpanded(!expanded)}
              />
            )}
            {expanded && <StageList stepId={step.id} stages={stages} inputs={inputs} />}
          </td>
        </tr>
      )}
    </>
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

type RecordActionProps = {
  record: StageRecord;
  onOpen: (slot: Slot) => void;
  onShow: (record: StageRecord) => void;
};

function RecordStatus({ record }: { record: StageRecord }) {
  if (record.tally) return <VillageAggregate tally={record.tally} />;
  return <StageStatus stage={record.stage} slots={record.slots} />;
}

function RecordAction({ record, onOpen, onShow }: RecordActionProps) {
  if (!record.tally)
    return (
      <StageAction
        stage={record.stage}
        slots={record.slots}
        onOpen={onOpen}
        onOverview={() => onShow(record)}
      />
    );
  return (
    <div className="planning-action">
      <Link className="text-btn" href={villagesHref(record.year ?? undefined)}>
        Per desa
        <ChevronRight size={13} />
      </Link>
    </div>
  );
}

function RecordState(props: RecordActionProps) {
  return (
    <>
      <RecordStatus record={props.record} />
      <RecordAction {...props} />
    </>
  );
}
