"use client";
import { useState, type FormEvent } from "react";
import { ClipboardCheck, Paperclip, Plus, Send } from "lucide-react";
import type { ApbdEntry } from "@/lib/supabase/types";
import type { ApbdCheck } from "@/lib/kskk/apbd";
import { hasStageRole } from "@/lib/kskk/workflow";
import { uploadEvidence } from "@/lib/supabase/repository";
import { date, useOrganizations, useStore } from "./store";
import { Field, Modal, Status } from "./shared";
import { History } from "./workflow";
import { EvidenceFiles } from "./evidence";
import { FilePicker } from "./upload";
import { usePdFilter } from "./pd-filter";

const canEdit = (entry: ApbdEntry) => ["Draf", "Dikembalikan"].includes(entry.status);
const reviewerLabel = (check: ApbdCheck, code: string) => {
  const reviewer = check.reviewers.find((r) => r.code === code);
  // Satu pejabat dapat memeriksa dua dimensi, jadi bidangnya ikut disebut.
  return reviewer ? `${reviewer.office} · ${reviewer.title}` : code;
};

/** Satu daftar dan dialog yang sama untuk isian PD dan pemantauan di langkah instrumen. */
export function ApbdEntries({ check, collect = false }: { check: ApbdCheck; collect?: boolean }) {
  const { session, state } = useStore();
  const { unit } = usePdFilter();
  const { getOPD } = useOrganizations();
  const [opened, setOpened] = useState<string | null>(null);
  const entries = state.apbdEntries.filter((e) => e.checkCode === check.code &&
    (!unit || e.opdId === unit) && (collect || e.status !== "Draf"));
  const entry = entries.find((e) => e.id === opened);
  const fill = collect && !!unit && hasStageRole(session, "OPD", unit);
  const missing = !unit && state.apbdAvailable
    ? state.opd.filter((org) => !entries.some((row) => row.opdId === org.id && row.status !== "Draf"))
    : [];
  return (
    <div className="apbd-entries">
      <div className="apbd-row">
        <span>{!state.apbdAvailable ? "Data pengajuan belum tersedia"
          : entries.length ? `${entries.length} subkegiatan` : "Belum ada subkegiatan"}</span>
        {fill && (
          <button type="button" className="btn primary" onClick={() => setOpened("")}>
            <Plus size={16} /> Isi subkegiatan
          </button>
        )}
      </div>
      {missing.length > 0 && (
        <details className="apbd-missing">
          <summary>{missing.length} PD belum mengirim bukti</summary>
          <p>{missing.map((org) => org.short).join(" · ")}</p>
        </details>
      )}
      {entries.map((e) => {
        const edit = fill && canEdit(e);
        const review = e.status === "Diajukan" && session?.role === "Pemeriksa " + e.reviewer;
        const examiner = e.history.findLast((h) => h.to === e.status && ["Terverifikasi", "Dikembalikan"].includes(h.to));
        return (
          <div className="apbd-record" key={e.id}>
            <div>
              <strong>{e.activity}</strong>
              <small>{getOPD(e.opdId).short} · {date(e.completedOn)} · {e.evidence.length} berkas</small>
              <small>Pemeriksa · {examiner ? examiner.name + " · " : ""}{reviewerLabel(check, e.reviewer)}</small>
              {e.reviewNote && <p>Catatan pemeriksa · {e.reviewNote}</p>}
            </div>
            <Status value={e.status} />
            <button type="button" className="btn" onClick={() => setOpened(e.id)}>
              {review ? "Periksa bukti" : edit ? (e.status === "Draf" ? "Lanjutkan" : "Perbaiki") : "Lihat bukti"}
            </button>
          </div>
        );
      })}
      {((opened === "" && fill) || entry) && (
        <ApbdModal
          check={check} entry={entry} opdId={entry?.opdId ?? unit}
          editable={fill && (!entry || canEdit(entry))}
          onSaved={setOpened} onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}

export function ApbdModal({ check, entry, editable, opdId, onClose, onSaved }: {
  check: ApbdCheck;
  entry?: ApbdEntry;
  editable: boolean;
  opdId: string;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const { session, state, setState, run, saving, notify } = useStore();
  const { getOPD } = useOrganizations();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [version] = useState(entry?.version ?? 1);
  const disabled = saving || busy;
  const reviewing = entry?.status === "Diajukan" && session?.role === "Pemeriksa " + entry.reviewer;
  const persist = (row: ApbdEntry, expectedVersion?: number) =>
    setState((s) => {
      const current = s.apbdEntries.find((item) => item.id === row.id);
      if (current?.version !== expectedVersion) throw new Error("Isian sudah berubah. Buka kembali subkegiatan ini.");
      return {
        ...s, apbdEntries: current
          ? s.apbdEntries.map((item) => item.id === row.id ? row : item)
          : [...s.apbdEntries, row],
      };
    });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !state.apbdAvailable) return;
    const form = new FormData(event.currentTarget);
    const send = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "send";
    const value = (name: string) => String(form.get(name) ?? "").trim();
    if (!value("activity") || !value("result")) return setError("Isi nama subkegiatan dan capaian.");
    if (send && !file && !entry?.evidence.length) return setFileError("Pilih bukti kegiatan sebelum mengirim.");
    const row: ApbdEntry = {
      id: entry?.id ?? crypto.randomUUID(), checkCode: check.code, year: "2027", opdId,
      activity: value("activity"), completedOn: value("completedOn"), result: value("result"),
      reviewer: value("reviewer") as ApbdEntry["reviewer"],
      status: entry?.status ?? "Draf", reviewNote: entry?.reviewNote ?? "",
      evidence: entry?.evidence ?? [], history: entry?.history ?? [],
    };
    setError("");
    setBusy(true);
    try {
      // Simpan induknya dahulu agar Storage menerapkan izin PD dan status berkas.
      if (!entry) {
        if (!await persist(row)) return;
        onSaved?.(row.id);
      }
      if (file) {
        const uploaded = await run(() => uploadEvidence(file, { apbdEntryId: row.id }));
        setFile(null);
        if (!uploaded) {
          setFileError("Unggahan belum berhasil. Pilih ulang berkas, lalu kirim kembali.");
          return;
        }
      }
      if ((entry || send) && !await persist({ ...row, status: send ? "Diajukan" : row.status }, version)) return;
      notify(send ? "Bukti terkirim ke pemeriksa. Pantau hasilnya di Instrumen Monev." : "Isian subkegiatan tersimpan.");
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function review(status: "Terverifikasi" | "Dikembalikan") {
    if (!entry || !reviewing || disabled) return;
    if (status === "Dikembalikan" && !note.trim()) return setError("Tuliskan alasan pengembalian untuk PD.");
    if (await persist({ ...entry, status, reviewNote: note.trim() }, version)) {
      notify(status === "Terverifikasi" ? "Bukti kegiatan terverifikasi." : "Subkegiatan dikembalikan kepada PD.");
      onClose();
    }
  }

  return (
    <Modal medium title={`${check.code} · ${editable ? "Isi subkegiatan" : reviewing ? "Periksa bukti" : "Rincian subkegiatan"}`}
      onClose={() => { if (!disabled) onClose(); }}>
      <div className="apbd-modal">
        <div className="apbd-context">
          <b>{getOPD(opdId).short} · {check.cycle}</b>
          <p>{check.phase.title} · Pantau {check.date} 2027</p>
          {entry?.reviewNote && <p><b>Catatan pemeriksa</b> · {entry.reviewNote}</p>}
        </div>
        {editable ? (
          <form onSubmit={submit}>
            <Field label="Nama subkegiatan">
              <input name="activity" list="usulan-apbd" maxLength={250} required
                placeholder="Pilih atau ketik nama subkegiatan" defaultValue={entry?.activity ?? check.activities[0]} />
            </Field>
            <datalist id="usulan-apbd">
              {check.activities.map((name) => <option key={name} value={name} />)}
            </datalist>
            <div className="form-grid">
              <Field label="Tanggal kegiatan">
                <input name="completedOn" type="date" required defaultValue={entry?.completedOn} />
              </Field>
              <Field label="Pemeriksa">
                <select name="reviewer" required defaultValue={entry?.reviewer ?? check.reviewers[0].code}>
                  {check.reviewers.map((r) => <option key={r.code} value={r.code}>{reviewerLabel(check, r.code)}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Indikator dan capaian">
              <textarea name="result" maxLength={2000} rows={3} required defaultValue={entry?.result}
                placeholder="Tuliskan hasil kegiatan, angka capaian atau nomor dokumen." />
            </Field>
            <h3>Bukti kegiatan</h3>
            <p>{check.evidence}</p>
            {entry ? (
              <EvidenceFiles files={entry.evidence} target={{ apbdEntryId: entry.id }} editable={!busy} label="Unggah bukti kegiatan" />
            ) : (
              <FilePicker title={file ? file.name : "Pilih bukti kegiatan"} label="Unggah bukti kegiatan"
                disabled={disabled} onPick={(picked) => { setFile(picked); setFileError(""); }} />
            )}
            {!state.apbdAvailable && <p role="alert">Pratinjau formulir. Penyimpanan menunggu migrasi APBD di Supabase.</p>}
            {fileError && !entry?.evidence.length && <p role="alert">{fileError}</p>}
            {error && <p role="alert">{error}</p>}
            <div className="form-actions">
              <button type="submit" value="save" className="btn" disabled={disabled || !state.apbdAvailable}>
                {entry?.status === "Dikembalikan" ? "Simpan perbaikan" : "Simpan draf"}
              </button>
              <button type="submit" value="send" className="btn primary" disabled={disabled || !state.apbdAvailable}>
                <Send size={15} /> Kirim bukti
              </button>
            </div>
          </form>
        ) : entry && (
          <>
            <Status value={entry.status} />
            <h3>{entry.activity}</h3>
            <p>{date(entry.completedOn)} · Pemeriksa {reviewerLabel(check, entry.reviewer)}</p>
            <p>{entry.result}</p>
            <h3><Paperclip size={15} /> Bukti kegiatan</h3>
            <EvidenceFiles files={entry.evidence} target={{ apbdEntryId: entry.id }} editable={false} />
            {reviewing && (
              <>
                <Field label="Catatan pemeriksaan">
                  <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
                    placeholder="Wajib diisi jika bukti dikembalikan." />
                </Field>
                {error && <p role="alert">{error}</p>}
                <div className="form-actions">
                  <button className="btn" disabled={disabled} onClick={() => review("Dikembalikan")}>Kembalikan</button>
                  <button className="btn primary" disabled={disabled || !entry.evidence.length} onClick={() => review("Terverifikasi")}>
                    <ClipboardCheck size={16} /> Verifikasi bukti
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {!!entry?.history.length && (
          <details>
            <summary>Riwayat pengisian dan pemeriksaan</summary>
            <History entries={entry.history} />
          </details>
        )}
      </div>
    </Modal>
  );
}
