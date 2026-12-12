"use client";
import { useState } from "react";
import { Download, Eye, FileText, Trash2 } from "lucide-react";
import { useStore, date } from "./store";
import { Modal } from "./shared";
import { FilePicker, fileSize } from "./upload";
import {
  uploadEvidence,
  removeEvidence,
  downloadEvidence,
  openEvidence,
  errorMessage,
} from "@/lib/supabase/repository";
import type { Evidence, EvidenceTarget } from "@/lib/supabase/types";
import { readsOnly } from "@/lib/kskk/workflow";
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
  const [uploading, setUploading] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Evidence | null>(null);
  const editable =
    allowed ??
    (!readsOnly(session) &&
      (session?.role !== "Inspektorat/APIP" || "lhpId" in target));
  const attempt = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (e) {
      notify(errorMessage(e));
    }
  };
  return (
    <>
      {files.length === 0 && !editable && <p className="muted">{empty}</p>}
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((file) => (
            <li className="file-row" key={file.id}>
              <span className="file-icon">
                <FileText size={20} />
              </span>
              <span className="file-name">
                <strong>{file.name}</strong>
                <small>
                  {fileSize(file.size)} · diunggah {date(file.date)}
                </small>
              </span>
              <span className="file-actions">
                <button
                  className="btn"
                  type="button"
                  onClick={() => void attempt(() => openEvidence(file))}
                >
                  <Eye size={15} />
                  Buka
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => void attempt(() => downloadEvidence(file))}
                >
                  <Download size={15} />
                  Unduh
                </button>
                {editable && (
                  <button
                    className="btn danger"
                    type="button"
                    disabled={saving}
                    onClick={() => setRemoving(file)}
                  >
                    <Trash2 size={15} />
                    Hapus
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <FilePicker
          title={files.length ? "Tambah berkas lain" : label}
          label={label}
          hint={hint}
          pdf={pdf}
          compact={files.length > 0}
          disabled={saving}
          uploading={uploading}
          onPick={async (file) => {
            setUploading(file.name);
            await run(() => uploadEvidence(file, target), `${file.name} diunggah.`);
            setUploading(null);
          }}
        />
      )}
      {removing && (
        <Modal title="Hapus berkas" onClose={() => setRemoving(null)}>
          <p>
            Berkas <strong>{removing.name}</strong> akan dihapus permanen. Anda bisa
            mengunggah berkas lain sebagai gantinya.
          </p>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setRemoving(null)}>
              Batal
            </button>
            <button
              type="button"
              className="btn orange"
              disabled={saving}
              onClick={async () => {
                if (await run(() => removeEvidence(removing), `${removing.name} dihapus.`))
                  setRemoving(null);
              }}
            >
              Ya, hapus berkas
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
