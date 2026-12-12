"use client";
import { useState } from "react";
import { FileUp, LoaderCircle, Plus, TriangleAlert } from "lucide-react";
import { documentFileError } from "@/lib/kskk/workflow";

export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Kotak pilih berkas: diklik atau diseret. Berkas yang tidak sesuai dijelaskan di tempat beserta
 * cara memperbaikinya; hanya berkas yang sah diteruskan ke `onPick`.
 */
export function FilePicker({
  title,
  hint,
  label,
  pdf = false,
  compact = false,
  disabled = false,
  uploading = null,
  onPick,
}: {
  title: string;
  hint?: string;
  /** Nama isian untuk pembaca layar. */
  label?: string;
  /** Hanya menerima PDF (dokumen alur Renja). */
  pdf?: boolean;
  /** Versi satu baris, dipakai bila sudah ada berkas. */
  compact?: boolean;
  disabled?: boolean;
  /** Nama berkas yang sedang diunggah. */
  uploading?: string | null;
  onPick: (file: File) => void;
}) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = (file: File | undefined) => {
    if (!file || disabled) return;
    const invalid = documentFileError(file, pdf);
    setError(invalid);
    if (!invalid) onPick(file);
  };
  if (uploading)
    return (
      <div className="upload-area uploading" role="status">
        <LoaderCircle className="spinner" size={30} />
        <strong>Sedang mengunggah…</strong>
        <span>{uploading}</span>
        <span>Mohon tunggu dan jangan tutup halaman ini.</span>
      </div>
    );
  return (
    <>
      <label
        className={`upload-area ${compact ? "compact" : ""} ${over ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer.files[0]);
        }}
      >
        {compact ? (
          <Plus size={18} />
        ) : (
          <span className="upload-icon">
            <FileUp size={28} strokeWidth={1.7} />
          </span>
        )}
        <strong>{title}</strong>
        {!compact && <span className="btn primary upload-button">Pilih berkas</span>}
        {!compact && (
          <span className="upload-drag">atau seret berkasnya ke kotak ini</span>
        )}
        <span>
          {hint ??
            (pdf
              ? "Berkas PDF, maksimal 10 MB"
              : "PDF, foto (JPG/PNG), Word, atau Excel, maksimal 10 MB")}
        </span>
        <input
          type="file"
          disabled={disabled}
          aria-label={label}
          accept={pdf ? ".pdf,application/pdf" : ".pdf,.jpg,.jpeg,.png,.docx,.xlsx"}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            pick(file);
          }}
        />
      </label>
      {error && (
        <p className="upload-error" role="alert">
          <TriangleAlert size={18} />
          <span>
            <strong>Berkas belum bisa dipakai</strong>
            {error}
          </span>
        </p>
      )}
    </>
  );
}
