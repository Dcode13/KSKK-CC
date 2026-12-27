"use client";
import { ChevronDown } from "lucide-react";
import { date } from "./store";
import { stageDue, type DueInputs, type InstrumentStage } from "@/lib/kskk/tahapan";

const listId = (stepId: string) => `tahapan-${stepId}`;

/** Tombol pembuka daftar tahapan satu langkah. */
export function StagesToggle({
  stepId,
  count,
  open,
  onToggle,
}: {
  stepId: string;
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="planning-action">
      <button
        type="button"
        className="text-btn stages-toggle"
        aria-expanded={open}
        aria-controls={open ? listId(stepId) : undefined}
        onClick={onToggle}
      >
        {open ? "Tutup tahapan" : `Lihat ${count} tahapan`}
        <ChevronDown size={13} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Tahapan kerja satu langkah, urut dari tahap pertama. Hanya dibaca: tanggal selesai dan buktinya belum dicatat
 * di aplikasi. Yang dinilai hanya tahap hasil akhir; tahap sesudahnya dipantau saja.
 */
export function StageList({
  stepId,
  stages,
  inputs,
}: {
  stepId: string;
  stages: readonly InstrumentStage[];
  inputs: DueInputs;
}) {
  const final = stages.findIndex((stage) => stage.final);
  return (
    <div className="stage-list" id={listId(stepId)}>
      <p>
        Urutan kerja menuju hasil akhir. Yang dinilai hanya tahap <b>hasil akhir</b>.
        {stages.some((stage) => stage.proposedDate) &&
          " Tanggal bertanda usulan belum ada di dokumen resmi KSKK."}
      </p>
      <ol aria-label={`Tahapan langkah ${stepId}`}>
        {stages.map((stage, i) => {
          const due = stageDue(stage, inputs);
          const after = final >= 0 && i > final;
          return (
            <li key={stage.id} className={stage.final ? "final" : after ? "after" : undefined}>
              <span className="stage-no">{stage.no}</span>
              <div className="stage-body">
                <strong>{stage.name}</strong>
                {stage.final && <span className="stage-tag">Hasil akhir · dinilai</span>}
                {after && <span className="stage-tag muted">Sesudah hasil akhir · tidak dinilai</span>}
                {stage.output && <small>Hasil: {stage.output}</small>}
                <small>
                  {[stage.responsible.replace(/\bBappeda\b/g, "Bapperida"), stage.basis && `Dasar: ${stage.basis}`].filter(Boolean).join(" · ")}
                </small>
              </div>
              <div className="stage-due">
                <span className="stage-due-label">Batas</span>
                {due.date ? (
                  <>
                    <b>{date(due.date)}</b>
                    {stage.proposedDate && <em>usulan</em>}
                    {due.text && <small>{due.text}</small>}
                  </>
                ) : (
                  <b className="stage-due-text">{due.text || "—"}</b>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
