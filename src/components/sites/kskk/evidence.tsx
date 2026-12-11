"use client";
import { FileText, Upload } from "lucide-react";
import { useStore, date } from "./store";
import {
  uploadEvidence,
  removeEvidence,
  downloadEvidence,
  openEvidence,
  errorMessage,
} from "@/lib/supabase/repository";
import type { Evidence, EvidenceTarget } from "@/lib/supabase/types";
import { documentFileError, readsOnly } from "@/lib/kskk/workflow";
export function EvidenceFiles({
  files,
  target,
  editable: allowed,
  hint,
  pdf = false,
  label = "Unggah Bukti Dukung",
  empty = "Belum ada bukti dukung.",
}: {
  files: Evidence[];
  target: EvidenceTarget;
  /** Hak unggah dari aturan alur kerja; bawaan mengikuti role untuk kegiatan dan LHP. */
  editable?: boolean;
  hint?: string;
  /** Hanya menerima PDF (dokumen alur Renja). */
  pdf?: boolean;
  label?: string;
  empty?: string;
}) {
  const { run, saving, notify, session } = useStore();
  const editable =
    allowed ??
    (!readsOnly(session) &&
      (session?.role !== "Inspektorat/APIP" || "lhpId" in target));
  return (
    <>
      {editable && (
        <label className="upload-area">
          <Upload size={24} />
          <strong>{label}</strong>
          <span>
            {hint ??
              (pdf
                ? "PDF · maksimal 10 MB per berkas"
                : "PDF, JPG, PNG, DOCX, XLSX · maksimal 10 MB per berkas")}
          </span>
          <input
            type="file"
            disabled={saving}
            accept={pdf ? ".pdf,application/pdf" : ".pdf,.jpg,.jpeg,.png,.docx,.xlsx"}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              const invalid = pdf && file ? documentFileError(file, true) : null;
              if (invalid) notify(invalid);
              else if (file)
                await run(
                  () => uploadEvidence(file, target),
                  "Berkas bukti dukung berhasil diunggah.",
                );
            }}
          />
        </label>
      )}
      {files.length === 0 && <p className="muted">{empty}</p>}
      {files.map((file) => (
        <div className="file-row" key={file.id}>
          <FileText size={17} />
          {file.name}
          <small>{date(file.date)}</small>
          <button
            className="text-btn"
            type="button"
            onClick={async () => {
              try {
                await openEvidence(file);
              } catch (e) {
                notify(errorMessage(e));
              }
            }}
          >
            Buka
          </button>
          <button
            className="text-btn"
            type="button"
            onClick={async () => {
              try {
                await downloadEvidence(file);
              } catch (e) {
                notify(errorMessage(e));
              }
            }}
          >
            Unduh
          </button>
          {editable && (
            <button
              className="text-btn"
              type="button"
              disabled={saving}
              onClick={() =>
                void run(
                  () => removeEvidence(file),
                  "Bukti dukung berhasil dihapus.",
                )
              }
            >
              Hapus
            </button>
          )}
        </div>
      ))}
    </>
  );
}
