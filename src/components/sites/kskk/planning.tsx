"use client";
import { useState } from "react";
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
  documentName,
  hasStageRole,
  involvedIn,
  pendingRole,
  renjaSteps,
  renjaYear,
  roleLabel,
  slotFor,
  stageRoleLabels,
  stageTiming,
  todayWita,
  type RenjaStep,
  type Slot,
} from "@/lib/kskk/workflow";
import type { Stage } from "@/lib/supabase/types";

type Row = { no: number; step: RenjaStep; stage: Stage; slots: Slot[] };

/**
 * Dokumen Perencanaan: tabel "Rencana Kerja Perangkat Daerah" pedoman KSKK. Setiap penanggung jawab
 * mengunggah dokumen langkahnya di sini (Bupati: SE dan Keputusan Renja, Sekda: SOP, PD: SK Tim dan
 * Rancangan Akhir, Tim Penyusun Renja: Rancangan Awal). Langkah terbuka setelah dokumen langkah sebelumnya ditetapkan; database menegakkan
 * gerbang yang sama, sehingga SOP tidak dapat disusun sebelum SE Bupati terbit.
 */
export function PlanningDocuments() {
  const { state, session } = useStore();
  const params = useSearchParams();
  const today = todayWita();
  const work = state.settings.year;
  const year = renjaYear(work);
  const own = crossOpd(session) ? "" : (session?.opdId ?? "");
  const [unit, setUnit] = useState(own || params.get("opd") || "");
  const linked = state.stages.find((s) => s.id === params.get("stage"));
  const [open, setOpen] = useState<{
    stageId: string;
    opdId: string | null;
    year: string;
  } | null>(() =>
    linked
      ? {
          stageId: linked.id,
          opdId: params.get("opd"),
          year: params.get("year") ?? year,
        }
      : null,
  );
  const [overview, setOverview] = useState<Stage | null>(null);
  if (!session) return null;
  const opdIds = unit ? [unit] : state.opd.map((o) => o.id);
  const rows: Row[] = renjaSteps.flatMap((step, i) => {
    const stage = state.stages.find((s) => s.id === step.id);
    if (!stage) return [];
    const targets = stage.scope === "daerah" ? [null] : opdIds;
    return [
      {
        no: i + 1,
        step,
        stage,
        slots: targets.map((opd) => slotFor(state, stage, year, opd, today)),
      },
    ];
  });
  const involved = (stage: Stage) => involvedIn(session, stage);
  const waitsForMe = (slot: Slot) => {
    if (slot.status === "Terkunci" || slot.status === "Ditetapkan") return false;
    const role = pendingRole(slot.stage, slot.document);
    return !!role && hasStageRole(session, role, slot.opdId, true);
  };
  const mine = rows.filter((r) => involved(r.stage));
  const admin = session.role === "Admin KSKK";
  const unitLabel = unit
    ? (state.opd.find((o) => o.id === unit)?.short ?? unit)
    : "seluruh perangkat daerah";
  return (
    <>
      <PageHeader
        eyebrow="PERENCANAAN & PENGANGGARAN"
        title="Dokumen Perencanaan"
        description={`Unggah dan tetapkan dokumen Rencana Kerja Perangkat Daerah TA ${year} sesuai pedoman KSKK. Setiap langkah terbuka setelah dokumen langkah sebelumnya ditetapkan.`}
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
            {mine.length
              ? `Tanggung jawab Anda: ${mine.map((r) => `${r.no}. ${r.step.title}`).join(" · ")}.`
              : admin
                ? "Administrator sistem dapat bertindak untuk semua penanggung jawab; setiap tindakan tercatat atas nama akun Anda."
                : "Anda memantau penyusunan Renja PD; tidak ada langkah yang menjadi tanggung jawab Anda."}
          </p>
        </div>
      </div>
      {own && (
        <OwnTasks
          rows={rows}
          waitsForMe={waitsForMe}
          onOpen={(slot) =>
            setOpen({ stageId: slot.stage.id, opdId: slot.opdId, year: slot.year })
          }
        />
      )}
      <div className="filters">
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
          ["Langkah Renja", rows.length, `TA ${year}`],
          [
            "Ditetapkan",
            rows.filter((r) => r.slots.every((s) => s.status === "Ditetapkan"))
              .length,
            unitLabel,
          ],
          [
            "Menunggu Anda",
            rows.reduce((n, r) => n + r.slots.filter(waitsForMe).length, 0),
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
      <section className="panel planning-table">
        <div className="panel-heading">
          <div>
            <h2>Rencana Kerja Perangkat Daerah</h2>
            <p>
              TA {year} · disusun pada tahun kerja {work} · {unitLabel}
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
          {rows.map((row) => (
            <PlanningRow
              key={row.stage.id}
              row={row}
              mine={involved(row.stage)}
              onOpen={(slot) =>
                setOpen({
                  stageId: row.stage.id,
                  opdId: slot.opdId,
                  year: slot.year,
                })
              }
              onOverview={() => setOverview(row.stage)}
            />
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={8} className="empty">
                Tahapan Renja belum tersedia. Jalankan migrasi alur kerja terbaru.
              </td>
            </tr>
          )}
        </Table>
      </section>
      <p className="helper">
        Dokumen Renja diunggah dalam format PDF. SOP Penyusunan Renja PD baru
        dapat disusun dan ditetapkan Sekretaris Daerah setelah SE Bupati
        terbit (ditetapkan); langkah perangkat daerah terbuka setelah SOP
        ditetapkan. Tenggat mengikuti Kalender KSKK dan dapat diatur Tim
        Pengendali.
      </p>
      {overview && (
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

/** Kalimat tugas dan tombolnya menurut keadaan dokumen. */
function taskFor({ stage, document }: Slot): { text: string; button: string } {
  if (!document || (document.status === "Draf" && !document.evidence.length))
    return {
      text: `Siapkan ${documentName(stage)} dalam bentuk PDF, lalu unggah di sini.`,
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
  rows,
  waitsForMe,
  onOpen,
}: {
  rows: Row[];
  waitsForMe: (slot: Slot) => boolean;
  onOpen: (slot: Slot) => void;
}) {
  const tasks = rows.flatMap((row) =>
    row.slots.filter(waitsForMe).map((slot) => ({ row, slot })),
  );
  const current = rows.find((r) => r.slots.some((s) => s.status !== "Ditetapkan"));
  const waiting = current && pendingRole(current.stage, current.slots[0]?.document);
  return (
    <section className="own-tasks" aria-label="Yang perlu Anda kerjakan">
      <h2>Yang perlu Anda kerjakan</h2>
      {tasks.map(({ row, slot }) => {
        const { text, button } = taskFor(slot);
        return (
          <div className="own-task" key={slot.stage.id}>
            <span className="own-task-no">{row.no}</span>
            <div>
              <strong>{row.step.title}</strong>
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
            {current && waiting && (
              <p>
                Langkah {current.no} ({current.step.title}) sedang menunggu{" "}
                {stageRoleLabels[waiting]}.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function PlanningRow({
  row: { no, step, stage, slots },
  mine,
  onOpen,
  onOverview,
}: {
  row: Row;
  mine: boolean;
  onOpen: (slot: Slot) => void;
  onOverview: () => void;
}) {
  const { session } = useStore();
  const single = slots.length === 1 ? slots[0] : null;
  const deadline = slots[0]?.deadline ?? null;
  const waiting = single && pendingRole(stage, single.document);
  return (
    <tr className={mine ? "planning-mine" : ""}>
      <td>{no}</td>
      <td className="text">
        <strong>{step.title}</strong>
        <small>
          {stage.scope === "daerah" ? "Se-kabupaten" : "Per perangkat daerah"}
        </small>
      </td>
      <td className="text uraian">{step.activity}</td>
      <td className="text">
        {stageTiming(stage, step.alongside)}
        {deadline && <small>{date(deadline)}</small>}
        {/* Langkah terkunci tertahan langkah sebelumnya; keterlambatannya tidak ditandai ulang. */}
        {single && single.status !== "Terkunci" && <div>{countdown(single)}</div>}
      </td>
      <td className="text">{step.output}</td>
      <td className="text">
        {step.pic}
        {mine && <small className="planning-you">Tugas Anda</small>}
      </td>
      <td className="text">{step.note ?? ""}</td>
      <td>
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
        ) : (
          <Aggregate slots={slots} />
        )}
        <div className="planning-action">
          {!single ? (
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
      </td>
    </tr>
  );
}
