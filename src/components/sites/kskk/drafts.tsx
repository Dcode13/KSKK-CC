"use client";
import { useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, FilePlus2, Paperclip, Send, Trash2 } from "lucide-react";
import { approvalRows, approvalStatuses, type ApprovalRow } from "@/lib/kskk/drafts";
import { canDraft, decidesDraft, draftTurn, editableDraft, hasStageRole, ownsDraft, stageRoleLabels } from "@/lib/kskk/workflow";
import { removeEvidence, uploadEvidence } from "@/lib/supabase/repository";
import { draftApprovers, type ApprovalDraft, type StageRole } from "@/lib/supabase/types";
import { EvidenceFiles } from "./evidence";
import { Field, Modal, PageHeader, Status } from "./shared";
import { date, useStore } from "./store";
import { FilePicker } from "./upload";
import { History, StageModal } from "./workflow";
import styles from "./drafts.module.css";

/** Draf Persetujuan Dokumen: pengusul memantau drafnya, pejabat memutuskan yang menjadi gilirannya. */
export function DraftsPage() {
  const { state, session } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [status, setStatus] = useState("");
  const [approver, setApprover] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  // Kunci baris yang dibuka; "baru" untuk formulir draf baru.
  const [opened, setOpened] = useState(params.get("draf") ? "draf-" + params.get("draf") : "");
  if (!session) return null;
  const rows = approvalRows(state, session);
  const search = query.trim().toLowerCase();
  const visible = rows.filter((row) =>
    (!status || row.status === status) &&
    (!approver || row.route.includes(approver as StageRole)) &&
    [row.title, row.unit, row.detail].some((text) => text.toLowerCase().includes(search)));
  const mine = rows.filter((row) => row.mine).length;
  const current = rows.find((row) => row.key === opened);
  const close = () => {
    setOpened("");
    if (params.has("draf")) router.replace(pathname, { scroll: false });
  };
  return (
    <>
      <PageHeader
        title="Draf Persetujuan Dokumen"
        description="Ajukan draf dokumen kepada Bupati, Sekda, atau pejabat lain, lalu pantau persetujuannya. Dokumen tahapan yang ditetapkan Bupati dan Sekda juga tampil di sini."
        actions={canDraft(session) && (
          <button className="btn primary" disabled={!state.draftsAvailable} onClick={() => setOpened("baru")}>
            <FilePlus2 size={16} /> Buat draf
          </button>
        )}
      />
      {!state.draftsAvailable && (
        <p role="status" className="info-banner">Pembuatan draf menunggu migrasi basis data. Dokumen tahapan tetap dapat dibuka.</p>
      )}
      <div className="filters">
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {approvalStatuses.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>
          Penyetuju
          <select value={approver} onChange={(e) => setApprover(e.target.value)}>
            <option value="">Semua pejabat</option>
            {draftApprovers.toReversed().map((code) => <option key={code} value={code}>{stageRoleLabels[code]}</option>)}
          </select>
        </label>
        <label>
          Cari
          <input type="search" placeholder="Judul atau pengusul" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <section className="panel" aria-label="Daftar persetujuan">
        <div className="panel-heading">
          <div>
            <h2>Daftar persetujuan <span className="count-pill">{visible.length}</span></h2>
            <p>{mine ? `${mine} dokumen menunggu keputusan Anda.` : "Tidak ada dokumen yang menunggu keputusan Anda."}</p>
          </div>
        </div>
        <ul className={styles.list}>
          {visible.slice(0, limit).map((row) => (
            <li key={row.key} data-mine={row.mine}>
              <div className={styles.title}>
                <strong>{row.title}</strong>
                <small>{[row.unit, row.detail].filter(Boolean).join(" · ")}</small>
              </div>
              <Route route={row.route} done={row.done} waiting={row.status === "Menunggu persetujuan"} />
              <div className={styles.status}>
                <Status value={row.status} />
                {row.at && <small>{date(row.at.slice(0, 10))}</small>}
              </div>
              <button className={row.mine ? "btn primary" : "btn"} onClick={() => setOpened(row.key)}
                aria-label={`${row.mine ? "Tinjau" : "Buka"} ${row.title} · ${row.unit}`}>
                {row.mine ? "Tinjau" : "Buka"}
              </button>
            </li>
          ))}
        </ul>
        {!visible.length && (
          <p className="empty">{rows.length ? "Tidak ada dokumen yang cocok dengan saringan." : "Belum ada draf. Tekan Buat draf untuk mengajukan dokumen."}</p>
        )}
        {visible.length > limit && (
          <button className={styles.more} onClick={() => setLimit(limit + 20)}>Tampilkan lebih banyak ({visible.length - limit})</button>
        )}
      </section>
      {opened === "baru" && <DraftModal onClose={close} />}
      {current && <RowDialog key={current.key} row={current} onClose={close} />}
    </>
  );
}

function RowDialog({ row, onClose }: { row: ApprovalRow; onClose: () => void }) {
  if ("draft" in row.source) return <DraftModal draft={row.source.draft} onClose={onClose} />;
  const { stageId, year, opdId } = row.source.document;
  return <StageModal stageId={stageId} year={year} opdId={opdId} onClose={onClose} />;
}

/** Urutan pejabat: yang sudah menyetujui, yang sedang ditunggu, dan yang berikutnya. */
function Route({ route, done, waiting }: { route: readonly StageRole[]; done: number; waiting: boolean }) {
  return (
    <ol className={styles.route} aria-label="Alur persetujuan">
      {route.map((role, i) => {
        const state = i < done ? "sudah" : waiting && i === done ? "giliran" : "nanti";
        return (
          <li key={role} data-state={state}>
            {state === "sudah" && <Check size={13} aria-hidden="true" />}
            {stageRoleLabels[role]}
            <span className={styles.hidden}>{{ sudah: "sudah menyetujui", giliran: "sedang ditunggu", nanti: "belum giliran" }[state]}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Formulir pengusul, atau lembar keputusan bila gilirannya akun ini. */
export function DraftModal({ draft: opened, onClose }: { draft?: ApprovalDraft; onClose: () => void }) {
  const { session, state, setState, run, saving, notify } = useStore();
  // Draf baru langsung mempunyai baris setelah simpanan pertama, supaya berkasnya dapat ditambah di sini.
  const [createdId, setCreatedId] = useState("");
  const draft = opened ?? state.approvalDrafts.find((d) => d.id === createdId);
  const [approvers, setApprovers] = useState<ApprovalDraft["approvers"]>(draft?.approvers ?? []);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [version] = useState(opened?.version);
  const disabled = saving || busy;
  const editable = draft ? editableDraft(draft) && ownsDraft(session, draft) : canDraft(session);
  const deciding = !!draft && decidesDraft(session, draft);
  const turn = draft && draftTurn(draft);
  // Akun tidak memilih dirinya sendiri; Kepala PD hanya untuk draf dari operator PD.
  const options = draftApprovers.filter((code) => draft?.approvers.includes(code) ||
    (!hasStageRole(session, code, session?.opdId ?? null, true) && (code !== "KEPALA_OPD" || session?.role === "Operator OPD")));

  // Hanya isian formulir yang dikirim; pengusul dan PD ditetapkan basis data saat draf dibuat.
  const update = (id: string, patch: Partial<ApprovalDraft>, expected?: number) =>
    setState((s) => {
      const current = s.approvalDrafts.find((d) => d.id === id);
      if (!current || current.version !== expected) throw new Error("Draf sudah berubah. Buka kembali dokumen ini.");
      return { ...s, approvalDrafts: s.approvalDrafts.map((d) => (d.id === id ? { ...current, ...patch } : d)) };
    });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const form = new FormData(event.currentTarget);
    const send = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "send";
    const title = String(form.get("title")).trim();
    if (!title) return setError("Isi judul dokumen.");
    if (!approvers.length) return setError("Pilih minimal satu pejabat yang menyetujui.");
    if (send && !file && !draft?.evidence.length) return setError("Pilih berkas dokumen sebelum mengajukan.");
    const id = draft?.id ?? crypto.randomUUID();
    const fields = { title, note: String(form.get("note")).trim(), approvers };
    setError("");
    setBusy(true);
    try {
      // Simpan induknya dahulu agar Storage menerapkan izin pengusul.
      if (!draft) {
        const row: ApprovalDraft = { id, ...fields, opdId: null, createdBy: null, step: 0, status: "Draf", reviewNote: "", history: [], evidence: [] };
        if (!await setState((s) => ({ ...s, approvalDrafts: [...s.approvalDrafts, row] }))) return;
        setCreatedId(id);
      }
      if (file) {
        const uploaded = await run(() => uploadEvidence(file, { approvalDraftId: id }));
        setFile(null);
        if (!uploaded) return setError("Unggahan belum berhasil. Pilih ulang berkas, lalu coba lagi.");
      }
      // Unggahan tidak mengubah versi draf; draf yang baru dibuat berversi 1.
      if ((draft || send) && !await update(id, send ? { ...fields, status: "Diajukan" } : fields, opened ? version : draft?.version ?? 1)) return;
      notify(send ? "Draf diajukan. Pantau persetujuannya di halaman ini." : "Draf tersimpan.");
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function decide(status: "Disetujui" | "Dikembalikan") {
    if (!draft || disabled) return;
    if (status === "Dikembalikan" && !note.trim()) return setError("Tuliskan alasan pengembalian.");
    // Basis data yang meneruskan ke pejabat berikutnya bila alurnya belum selesai.
    if (await update(draft.id, { status, reviewNote: note.trim() }, version)) {
      const next = draft.approvers[draft.step + 1];
      notify(status === "Dikembalikan" ? "Draf dikembalikan kepada pengusul."
        : next ? `Disetujui dan diteruskan ke ${stageRoleLabels[next]}.` : "Draf disetujui.");
      onClose();
    }
  }

  async function remove() {
    if (!draft) return;
    for (const item of draft.evidence) if (!await run(() => removeEvidence(item))) return;
    if (await setState((s) => ({ ...s, approvalDrafts: s.approvalDrafts.filter((d) => d.id !== draft.id) }))) {
      notify("Draf dihapus.");
      onClose();
    }
  }

  const files = draft && (
    <EvidenceFiles files={draft.evidence} target={{ approvalDraftId: draft.id }} editable={editable && !busy}
      label="Unggah berkas dokumen" empty="Tidak ada berkas." />
  );
  return (
    <Modal medium title={deciding ? "Tinjau draf dokumen" : editable ? (draft ? "Ubah draf dokumen" : "Buat draf dokumen") : "Rincian draf dokumen"}
      onClose={() => { if (!disabled) onClose(); }}>
      {draft?.status === "Dikembalikan" && (
        <p className={styles.returned}><b>Catatan pengembalian</b> · {draft.reviewNote}</p>
      )}
      {editable ? (
        <form onSubmit={submit}>
          <Field label="Judul dokumen">
            <input name="title" maxLength={250} required defaultValue={draft?.title} placeholder="Misalnya: Rancangan SK Tim Penyusun RKPD" />
          </Field>
          <Field label="Keterangan">
            <textarea name="note" rows={3} maxLength={2000} defaultValue={draft?.note} placeholder="Isi pokok dokumen atau hal yang perlu diperhatikan." />
          </Field>
          <fieldset className={styles.approvers}>
            <legend>Minta persetujuan kepada</legend>
            {options.map((code) => (
              <label key={code}>
                <input type="checkbox" checked={approvers.includes(code)}
                  onChange={(e) => setApprovers(draftApprovers.filter((c) => (c === code ? e.target.checked : approvers.includes(c))))} />
                {stageRoleLabels[code]}
              </label>
            ))}
            {approvers.length > 1 && <p>Berurutan: {approvers.map((code) => stageRoleLabels[code]).join(" → ")}</p>}
          </fieldset>
          <h3 className={styles.files}><Paperclip size={15} /> Berkas dokumen</h3>
          {files || (
            <FilePicker title={file ? file.name : "Pilih berkas dokumen"} label="Unggah berkas dokumen" disabled={disabled}
              onPick={(picked) => { setFile(picked); setError(""); }} />
          )}
          {error && <p role="alert">{error}</p>}
          <div className="form-actions">
            {draft && (
              <button type="button" className="btn danger" disabled={disabled} onClick={() => setRemoving(true)}>
                <Trash2 size={15} /> Hapus draf
              </button>
            )}
            <button type="submit" value="save" className="btn" disabled={disabled}>Simpan draf</button>
            <button type="submit" value="send" className="btn primary" disabled={disabled}><Send size={15} /> Ajukan persetujuan</button>
          </div>
        </form>
      ) : draft && (
        <>
          <div className={styles.summary}>
            <Status value={draft.status === "Diajukan" ? "Menunggu persetujuan" : draft.status} />
            <h3>{draft.title}</h3>
            {draft.note && <p>{draft.note}</p>}
            <Route route={draft.approvers} done={draft.step} waiting={draft.status === "Diajukan"} />
            {turn && !deciding && <p className="muted">Menunggu persetujuan {stageRoleLabels[turn]}.</p>}
          </div>
          <h3 className={styles.files}><Paperclip size={15} /> Berkas dokumen</h3>
          {files}
          {deciding && (
            <>
              <Field label="Catatan">
                <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
                  placeholder="Wajib diisi jika draf dikembalikan." />
              </Field>
              {error && <p role="alert">{error}</p>}
              <div className="form-actions">
                <button className="btn" disabled={disabled} onClick={() => decide("Dikembalikan")}>Kembalikan</button>
                <button className="btn primary" disabled={disabled} onClick={() => decide("Disetujui")}><Check size={16} /> Setujui</button>
              </div>
            </>
          )}
        </>
      )}
      {!!draft?.history.length && (
        <details className={styles.history}>
          <summary>Riwayat persetujuan</summary>
          <History entries={draft.history} />
        </details>
      )}
      {removing && draft && (
        <Modal title="Hapus draf" onClose={() => setRemoving(false)}>
          <p>Draf <strong>{draft.title}</strong> dan {draft.evidence.length} berkasnya akan dihapus permanen.</p>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setRemoving(false)}>Batal</button>
            <button type="button" className="btn orange" disabled={disabled} onClick={remove}>Ya, hapus draf</button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
