"use client";
import { FileText, Upload } from "lucide-react";
import { useStore, date } from "./store";
import {
  uploadEvidence,
  removeEvidence,
  downloadEvidence,
  errorMessage,
} from "@/lib/supabase/repository";
import type { Evidence } from "@/lib/supabase/types";
export function EvidenceFiles({
  files,
  target,
}: {
  files: Evidence[];
  target: { activityId: string } | { lhpId: string };
}) {
  const { run, saving, notify, session } = useStore();
  const editable =
    session?.role !== "Pimpinan Daerah" &&
    (session?.role !== "Inspektorat/APIP" || "lhpId" in target);
  return (
    <>
      {editable && (
        <label className="upload-area">
          <Upload size={24} />
          <strong>Upload Evidence</strong>
          <span>PDF, JPG, PNG, DOCX, XLSX · maksimal 10 MB per berkas</span>
          <input
            type="file"
            disabled={saving}
            accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                await run(
                  () => uploadEvidence(file, target),
                  "Berkas evidence berhasil diunggah.",
                );
            }}
          />
        </label>
      )}
      {files.length === 0 && <p className="muted">Belum ada evidence.</p>}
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
                  "Evidence berhasil dihapus.",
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
