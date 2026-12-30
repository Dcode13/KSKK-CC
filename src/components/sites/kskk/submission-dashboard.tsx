"use client";
import { useState } from "react";
import { CalendarDays, ChartPie, CheckCircle2, CircleDashed, FileCheck2, FileText } from "lucide-react";
import { apbdPhases, checkByCode } from "@/lib/kskk/apbd";
import { reviewers, type Reviewer } from "@/lib/kskk/reviewers";
import { pendingApprovals, submissionGroups, type Approval } from "@/lib/kskk/submissions";
import { reportIndicators } from "@/lib/kskk/workflow";
import type { InstrumentStageEntry, Organization, Profile } from "@/lib/supabase/types";
import { ApbdModal } from "./apbd-entries";
import { DecisionModal, ReportModal } from "./evaluation";
import { RecordPanel } from "./instrument";
import { Field, Modal } from "./shared";
import { date, useStore } from "./store";
import { StageModal } from "./workflow";
import styles from "./submission-dashboard.module.css";

export function SubmissionDashboard({ profile, reviewer }: { profile: Profile; reviewer?: Reviewer }) {
  const { state } = useStore();
  const [year, setYear] = useState(state.settings.year);
  const [filter, setFilter] = useState("");
  const [phase, setPhase] = useState("");
  const dimension = reviewer ?? reviewers.find((r) => r.code === filter);
  const years = [...new Set([Number(state.settings.year) - 1, Number(state.settings.year), Number(state.settings.year) + 1, 2027])].sort();
  const phases = year === "2027" && state.apbdAvailable
    ? apbdPhases.filter((p) => !dimension || p.checks.some((c) => c.reviewers.includes(dimension)))
    : [];
  const selected = phases.find((p) => p.id === phase);
  const { submitted, missing } = submissionGroups(state, year, dimension, selected?.id);
  const total = submitted.length + missing.length;
  const percent = total ? 100 * submitted.length / total : 0;
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>{reviewer ? "Dasbor " + reviewer.role : "Dasbor Bupati"}</h1>
          <p>{reviewer?.title ?? "Pemantauan sembilan dimensi Instrumen Monev"}</p>
        </div>
        <label className={styles.year}>
          <CalendarDays size={16} /> Tahun kerja
          <select aria-label="Tahun kerja" value={year} onChange={(e) => { setYear(e.target.value); setPhase(""); }}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
      </div>
      <section className={styles.panel} aria-label="Pengiriman data PD">
        <div className={styles.header}>
          <h2><ChartPie size={20} /> Pengiriman data PD</h2>
          <div className={styles.filters}>
            {!reviewer && (
              <select aria-label="Dimensi Monev" value={filter} onChange={(e) => { setFilter(e.target.value); setPhase(""); }}>
                <option value="">Semua dimensi</option>
                {reviewers.map((r) => <option key={r.code} value={r.code}>{r.code} · {r.title}</option>)}
              </select>
            )}
            {phases.length > 0 && (
              <select aria-label="Tahap APBD" value={phase} onChange={(e) => setPhase(e.target.value)}>
                <option value="">Semua sumber data</option>
                {phases.map((p) => <option key={p.id} value={p.id}>{p.id} · {p.title}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className={styles.chart} aria-live="polite">
          <div className={styles.donut} role="img"
            aria-label={`${submitted.length} dari ${total} PD sudah mengirim, ${missing.length} belum mengirim`}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="51" stroke={total ? "var(--waiting)" : "var(--border)"} />
              <circle cx="60" cy="60" r="51" stroke="var(--sent)" pathLength="100"
                strokeDasharray={`${percent} 100`} transform="rotate(-90 60 60)" />
            </svg>
            <div>
              <strong>{total ? Math.round(percent) + "%" : "—"}</strong>
              <span>{submitted.length} dari {total} PD</span>
              <span>sudah mengirim</span>
            </div>
          </div>
          <UnitList units={submitted} sent />
          <UnitList units={missing} />
        </div>
        <p className={styles.note}>
          {selected && <b>{selected.id} · {selected.title}. </b>}
          {total ? "Setiap PD dihitung sekali sejak pengiriman pertama, termasuk jika diminta revisi. Draf yang belum dikirim tidak dihitung."
            : "Belum ada perangkat daerah yang terdaftar."}
        </p>
      </section>
      <Approvals profile={profile} />
    </>
  );
}

function UnitList({ units, sent = false }: { units: Organization[]; sent?: boolean }) {
  const title = sent ? "Sudah mengirim" : "Belum mengirim";
  const Icon = sent ? CheckCircle2 : CircleDashed;
  return (
    <section className={sent ? styles.submitted : styles.missing} aria-label={title}>
      <h3><Icon size={17} /> {title} <span>{units.length} PD</span></h3>
      {units.length ? (
        <ul>{units.map((unit) => <li key={unit.id} title={unit.name}>{unit.short}</li>)}</ul>
      ) : <p>Tidak ada PD dalam kelompok ini.</p>}
    </section>
  );
}

function Approvals({ profile }: { profile: Profile }) {
  const { state } = useStore();
  const [opened, setOpened] = useState("");
  const [limit, setLimit] = useState(5);
  const pending = pendingApprovals(state, profile);
  const key = (item: Approval) => item.kind + "-" + item.id;
  const current = pending.find((item) => key(item) === opened);
  // Jangan buka lagi dialog yang sudah selesai bila PD mengirim ulang setelah revisi.
  if (opened && !current) setOpened("");
  return (
    <section className={styles.panel} aria-label="Persetujuan dokumen">
      <div className={styles.header}>
        <h2><FileCheck2 size={20} /> Persetujuan dokumen <span>{pending.length}</span></h2>
        <small>Semua tahun kerja</small>
      </div>
      {!pending.length && <p className={styles.empty}>Tidak ada dokumen yang menunggu persetujuan Anda.</p>}
      {pending.slice(0, limit).map((item) => (
        <div className={styles.row} key={key(item)}>
          <FileText size={19} />
          <div>
            <strong>{item.title}</strong>
            <small>{item.unit} · {item.detail} · {item.action}</small>
          </div>
          <button className="btn" aria-label={"Tinjau " + item.title + " · " + item.unit}
            onClick={() => setOpened(key(item))}>Tinjau</button>
        </div>
      ))}
      {pending.length > limit && (
        <button className={styles.more} onClick={() => setLimit(limit + 10)}>Tampilkan lebih banyak ({pending.length - limit})</button>
      )}
      {current && <ApprovalDialog key={opened} item={current} onClose={() => setOpened("")} />}
    </section>
  );
}

function ApprovalDialog({ item, onClose }: { item: Approval; onClose: () => void }) {
  const { state } = useStore();
  const { id } = item;
  switch (item.kind) {
    case "document": {
      const doc = state.stageDocuments.find((d) => d.id === id)!;
      return <StageModal stageId={doc.stageId} year={doc.year} opdId={doc.opdId} onClose={onClose} />;
    }
    case "apbd": {
      const entry = state.apbdEntries.find((e) => e.id === id)!;
      return <ApbdModal check={checkByCode.get(entry.checkCode)!} entry={entry}
        editable={false} opdId={entry.opdId} onClose={onClose} />;
    }
    case "record": {
      const record = state.instrumentRecords.find((r) => r.id === id)!;
      const step = state.instrumentSteps.find((s) => s.id === record.stepId)!;
      return (
        <Modal title={step.name + " · TA " + record.year} onClose={onClose} medium>
          <RecordPanel step={step} record={record} />
        </Modal>
      );
    }
    case "report": {
      const report = state.reports.find((r) => r.id === id)!;
      const opd = state.opd.find((o) => o.id === report.opdId)!;
      return <ReportModal opd={opd} report={report} values={reportIndicators(state, opd, report)} onClose={onClose} />;
    }
    case "decision":
      return <DecisionModal decision={state.decisions.find((d) => d.id === id)!} onClose={onClose} />;
    case "stage":
      return <StageReview entry={state.instrumentStageEntries.find((e) => e.id === id)!} unit={item.unit} onClose={onClose} />;
  }
}

function StageReview({ entry, unit, onClose }: { entry: InstrumentStageEntry; unit: string; onClose: () => void }) {
  const { state, setState, saving, notify } = useStore();
  const [note, setNote] = useState("");
  const [version] = useState(entry.version);
  const stages = state.instrumentStages.filter((s) => s.stepId === entry.stepId).sort((a, b) => a.position - b.position);
  const entries = state.instrumentStageEntries.filter((r) => r.stepId === entry.stepId && r.year === entry.year &&
    r.opdId === entry.opdId && r.object.toLowerCase() === entry.object.toLowerCase());
  const final = stages.find((s) => s.id === entry.stageId);
  const complete = final?.final && stages.every((s) => s.position >= final.position || entries.some((r) => r.stageId === s.id));
  async function review(status: "Terverifikasi" | "Dikembalikan") {
    if (saving || (status === "Dikembalikan" ? !note.trim() : !complete)) return;
    const ok = await setState((s) => {
      const current = s.instrumentStageEntries.find((r) => r.id === entry.id);
      if (current?.status !== "Dilaporkan" || current.version !== version)
        throw new Error("Isian sudah berubah. Buka kembali dokumen ini.");
      return { ...s, instrumentStageEntries: s.instrumentStageEntries.map((r) =>
        r.id === entry.id ? { ...r, status, reviewNote: status === "Dikembalikan" ? note.trim() : "" } : r) };
    });
    if (ok) {
      notify(status === "Terverifikasi" ? "Hasil akhir terverifikasi." : "Hasil akhir dikembalikan.");
      onClose();
    }
  }
  return (
    <Modal title={entry.stepId + " · " + unit + " · " + entry.year} onClose={onClose} medium>
      <h3>{[entry.document, entry.object].filter(Boolean).join(" · ")}</h3>
      {stages.map((stage) => {
        const row = entries.find((r) => r.stageId === stage.id);
        return (
          <div key={stage.id} className="admin-detail-box">
            <strong>{stage.name}</strong>
            <p>{row ? [date(row.completedOn), row.document, row.obstacle].filter(Boolean).join(" · ") : "Belum diisi"}</p>
          </div>
        );
      })}
      {!complete && <p className="helper">Tahap sebelumnya harus lengkap untuk verifikasi.</p>}
      <Field label="Alasan pengembalian"><textarea value={note} rows={2} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="form-actions">
        <button className="btn" disabled={saving || !note.trim()} onClick={() => review("Dikembalikan")}>Kembalikan</button>
        <button className="btn primary" disabled={saving || !complete} onClick={() => review("Terverifikasi")}>Verifikasi</button>
      </div>
    </Modal>
  );
}
