"use client";
import { useState, type CSSProperties } from "react";
import { ChartNoAxesColumnIncreasing, CheckCircle2, CircleDashed } from "lucide-react";
import type { apbdPhases } from "@/lib/kskk/apbd";
import type { Reviewer } from "@/lib/kskk/reviewers";
import { firstSent, unitDocuments, type UnitDocuments } from "@/lib/kskk/submissions";
import { ApbdModal } from "./apbd-entries";
import { Modal, Status } from "./shared";
import { date, useStore } from "./store";
import shared from "./submission-dashboard.module.css";
import charts from "./reviewer-dashboard.module.css";
import styles from "./unit-documents.module.css";

type Phase = (typeof apbdPhases)[number];
type Documents = UnitDocuments["documents"];
const sentIn = (documents: Documents) => documents.filter((d) => d.entries.length);

/** Batang dokumen P1–P6 dan L1–L6 tiap PD. Pemeriksa hanya melihat titik yang dipantau dimensinya. */
export function UnitDocumentsChart({ phases, phase, year, dimension }: {
  phases: readonly Phase[]; phase?: string; year: string; dimension?: Reviewer;
}) {
  const { state } = useStore();
  const [opened, setOpened] = useState("");
  const checks = phases.filter((p) => !phase || p.id === phase).flatMap((p) => p.checks)
    .filter((check) => !dimension || check.reviewers.includes(dimension));
  const units = unitDocuments(state, checks);
  const current = units.find((unit) => unit.id === opened);
  const empty = year !== "2027" ? "Dokumen P1–P6 dan L1–L6 hanya tersedia untuk tahun kerja 2027."
    : !state.apbdAvailable ? "Data dokumen P1–P6 dan L1–L6 belum tersedia."
      : !checks.length ? "Dimensi ini tidak memantau dokumen P1–P6 dan L1–L6."
        : !units.length ? "Belum ada perangkat daerah yang terdaftar." : "";
  return (
    <section className={styles.chart} aria-label="Dokumen terkirim per PD">
      <div className={shared.header}>
        <h2><ChartNoAxesColumnIncreasing size={20} /> Dokumen terkirim per PD</h2>
        {!empty && (
          <ul className={charts.legend}>
            <li><i data-state="terkirim" /> Sudah dikirim</li>
            <li><i data-state="belum" /> Belum dikirim</li>
          </ul>
        )}
      </div>
      {empty ? <p className={shared.empty}>{empty}</p> : (
        <>
          <ul className={`${charts.bars} ${styles.units}`} style={{ "--rows": Math.ceil(units.length / 2) } as CSSProperties}>
            {units.map(({ id, short, sent }) => (
              <li key={id}>
                <button type="button" onClick={() => setOpened(id)}
                  aria-label={`${short}: ${sent} dari ${checks.length} dokumen terkirim. Lihat rincian`}>
                  <span>{short}</span>
                  <span className={charts.track}>
                    {sent > 0 && <i data-state="terkirim" style={{ flex: sent }} />}
                    {sent < checks.length && <i data-state="belum" style={{ flex: checks.length - sent }} />}
                  </span>
                  <b>{sent}/{checks.length}</b>
                  <span className={charts.tip}>
                    <b>{short}</b>
                    <span><i data-state="terkirim" /> <b>{sent}</b> sudah dikirim</span>
                    <span><i data-state="belum" /> <b>{checks.length - sent}</b> belum dikirim</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className={shared.note}>
            Pilih satu PD untuk melihat dokumen yang sudah dan belum dikirim. Batang ini hanya menghitung {checks.length} dokumen
            {phase ? ` tahap ${phase}` : " tahap perencanaan (P) dan pelaksanaan (L)"}{dimension && " pada dimensi ini"}.
          </p>
        </>
      )}
      {current && <UnitDialog key={current.id} unit={current} onClose={() => setOpened("")} />}
    </section>
  );
}

function UnitDialog({ unit, onClose }: { unit: UnitDocuments; onClose: () => void }) {
  const { session } = useStore();
  const [phase, setPhase] = useState("");
  const [opened, setOpened] = useState("");
  const phases = [...new Set(unit.documents.map((d) => d.check.phase))];
  const shown = unit.documents.filter((d) => !phase || d.check.phase.id === phase);
  const current = unit.documents.flatMap((d) => d.entries.map((entry) => ({ check: d.check, entry }))).find((d) => d.entry.id === opened);
  return (
    <Modal title={unit.short} onClose={onClose} wide>
      <div className={styles.dialog}>
        <p><b>{unit.sent} dari {unit.documents.length} dokumen</b> sudah dikirim. Pilih satu tahap untuk menyaring daftar.</p>
        <div className={styles.phases}>
          {[["P", "Perencanaan APBD 2028"], ["L", "Pelaksanaan APBD 2027"]].map(([prefix, title]) => {
            const rows = phases.filter((p) => p.id.startsWith(prefix));
            return rows.length > 0 && (
              <section key={prefix} aria-label={title}>
                <h3>{title}</h3>
                <ul className={charts.bars}>
                  {rows.map((p) => {
                    const documents = unit.documents.filter((d) => d.check.phase === p);
                    const sent = sentIn(documents).length;
                    return (
                      <li key={p.id}>
                        <button type="button" aria-pressed={phase === p.id} onClick={() => setPhase(phase === p.id ? "" : p.id)}
                          aria-label={`${p.id} ${p.title}: ${sent} dari ${documents.length} dokumen terkirim`}>
                          <span><b>{p.id}</b> {p.title}</span>
                          <span className={charts.track}>
                            {documents.map((d) => <i key={d.check.code} data-state={d.entries.length ? "terkirim" : "belum"} />)}
                          </span>
                          <b>{sent}/{documents.length}</b>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        {phase && <button type="button" className="btn" onClick={() => setPhase("")}>Tampilkan semua tahap</button>}
        <DocumentList title="Sudah dikirim" documents={sentIn(shown)} role={session?.role} onOpen={setOpened} sent />
        <DocumentList title="Belum dikirim" documents={shown.filter((d) => !d.entries.length)} />
      </div>
      {current && <ApbdModal key={opened} check={current.check} entry={current.entry} editable={false}
        opdId={unit.id} onClose={() => setOpened("")} />}
    </Modal>
  );
}

function DocumentList({ title, documents, role, onOpen, sent = false }: {
  title: string; documents: Documents; role?: string; onOpen?: (id: string) => void; sent?: boolean;
}) {
  const Icon = sent ? CheckCircle2 : CircleDashed;
  return (
    <section className={styles.list} data-sent={sent} aria-label={title}>
      <h3><Icon size={17} /> {title} <span>{documents.length} dokumen</span></h3>
      {!documents.length && <p>Tidak ada dokumen dalam kelompok ini.</p>}
      <ul>
        {documents.map(({ check, entries }) => (
          <li key={check.code}>
            <b>{check.code}</b>
            <div>
              <strong>{check.activities.join(" · ")}</strong>
              <small>Bukti: {check.evidence} Pantau {check.date} 2027.</small>
              {entries.map((entry) => (
                <div key={entry.id} className={styles.entry}>
                  <span>
                    {entry.activity}
                    <small>Dikirim {date(firstSent(entry.history, entry.created_at ?? entry.completedOn))} · {entry.evidence.length} berkas</small>
                  </span>
                  <Status value={entry.status} />
                  <button type="button" className="btn" onClick={() => onOpen?.(entry.id)}>
                    {entry.status === "Diajukan" && role === "Pemeriksa " + entry.reviewer ? "Periksa bukti" : "Lihat bukti"}
                  </button>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
