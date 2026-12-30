"use client";
import { usePdFilter } from "./pd-filter";
// Pencatatan langkah Instrumen Monev yang tidak memiliki tahapan atau modul sendiri: realisasi waktu, dokumen,
// dan tindak lanjut per perangkat daerah, periode, dan objek, lalu diperiksa. Administrator mengubah isi langkah
// dan mengoreksi catatannya.
import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  FileCheck2,
  FileText,
  Hourglass,
  Pencil,
  PenLine,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useStore, date } from "./store";
import { EvidenceFiles } from "./evidence";
import { Field, Modal, Status, Table } from "./shared";
import { FilePicker, fileSize } from "./upload";
import { Guide, History } from "./workflow";
import {
  canRecord,
  canReview,
  crossOpd,
  frequencyLabels,
  instrumentSummary,
  monthNames,
  periodsOf,
  stageRoleLabels,
  todayWita,
  type InstrumentSlot,
  type InstrumentSummary,
} from "@/lib/kskk/workflow";
import { errorMessage, persistState, uploadEvidence } from "@/lib/supabase/repository";
import {
  frequencies,
  type Frequency,
  type InstrumentRecord,
  type InstrumentStep,
  type Profile,
  type StageRole,
} from "@/lib/supabase/types";

const isAdmin = (profile: Profile | null) => profile?.role === "Admin KSKK";
const periodLabel = (step: InstrumentStep, period: string) =>
  periodsOf(step.frequency).find((p) => p.id === period)?.label ?? period;
/** Kolom yang membedakan catatan langkah ini: perangkat daerah, periode, dan objek. */
const slotColumns = (step: InstrumentStep, several: boolean) => ({
  unit: step.scope === "opd" && several,
  period: step.frequency !== "tahunan",
  object: !!step.objectLabel,
});

/** Status catatan satu langkah; administrator dapat mengubah isi langkahnya. */
export function InstrumentStatus({
  summary,
  onEdit,
}: {
  summary: InstrumentSummary;
  onEdit: () => void;
}) {
  const { session } = useStore();
  const { step, slots, records, reported, verified } = summary;
  return (
    <>
      {slots.length === 1 && records.length < 2 ? (
        <Status value={records[0]?.status ?? "Belum dilaporkan"} />
      ) : (
        <small>
          <b>
            {step.objectLabel
              ? `${records.length} catatan`
              : `${reported}/${slots.length} ${step.scope === "opd" && step.frequency === "tahunan" ? "PD" : "periode"} dilaporkan`}
          </b>
          {step.objectLabel
            ? ` · ${records.filter((r) => r.status === "Terverifikasi").length} terverifikasi`
            : ` · ${verified} terverifikasi`}
        </small>
      )}
      {slots.length === 1 && records[0]?.status === "Dilaporkan" && (
        <small>Menunggu {stageRoleLabels[step.approver]}</small>
      )}
      {isAdmin(session) && (
        <div className="planning-action">
          <button className="text-btn" aria-label={`Ubah langkah ${step.name}`} onClick={onEdit}>
            <Pencil size={12} />
            Ubah
          </button>
        </div>
      )}
    </>
  );
}

/** Tombol pembuka catatan satu langkah. */
export function InstrumentAction({
  summary: { step, slots, records },
  onOpen,
}: {
  summary: InstrumentSummary;
  onOpen: () => void;
}) {
  const { session } = useStore();
  const open = slots.some(
    (s) => canRecord(session, step, s.opdId) && (!s.records.length || !!step.objectLabel),
  );
  return (
    <div className="planning-action">
      {open && !isAdmin(session) ? (
        <button className="btn primary planning-upload" onClick={onOpen}>
          <Upload size={13} />
          Catat realisasi
        </button>
      ) : (
        <button className="text-btn" onClick={onOpen}>
          {records.length ? "Buka" : open ? "Catat realisasi" : "Detail"}
          <ChevronRight size={13} />
        </button>
      )}
    </div>
  );
}

type View =
  | { kind: "list" }
  | { kind: "new"; opdId?: string | null; period?: string | null }
  | { kind: "record"; id: string };

/** Catatan satu langkah pada tahun kerja aktif. */
export function InstrumentModal({
  step,
  unit,
  onEdit,
  onClose,
}: {
  step: InstrumentStep;
  unit: string;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { state, session } = useStore();
  const summary = instrumentSummary(state, session, step, unit);
  const { slots, records, year } = summary;
  const alone = slots.length === 1 && !step.objectLabel ? slots[0] : null;
  const [view, setView] = useState<View>(() =>
    alone?.records.length
      ? { kind: "record", id: alone.records[0].id }
      : alone && canRecord(session, step, alone.opdId)
        ? { kind: "new" }
        : { kind: "list" },
  );
  const record = view.kind === "record" ? records.find((r) => r.id === view.id) : undefined;
  // Catatan yang dihapus mengembalikan jendela ke daftarnya.
  const listing = view.kind === "list" || (view.kind === "record" && !record);
  return (
    <Modal title={`${step.name} · TA ${year}`} onClose={onClose} wide={listing} medium={!listing}>
      {listing ? (
        <>
          <dl className="doc-facts instrument-facts">
            <div>
              <dt>Bukti</dt>
              <dd>{step.evidence || "—"}</dd>
            </div>
            <div>
              <dt>Batas waktu</dt>
              <dd>
                {step.deadline || "Perlu konfirmasi"}
                {summary.deadline && <small>{date(summary.deadline)}</small>}
              </dd>
            </div>
            <div>
              <dt>Penanggung jawab → pemeriksa</dt>
              <dd>
                {stageRoleLabels[step.author]} → {stageRoleLabels[step.approver]}
              </dd>
            </div>
            <div>
              <dt>Dicatat</dt>
              <dd>
                {frequencyLabels[step.frequency]}
                {step.objectLabel && `, per ${step.objectLabel.toLowerCase()}`}
              </dd>
            </div>
            {step.target && <p>Target ketepatan: {step.target}</p>}
          </dl>
          <RecordList summary={summary} onView={setView} />
          {isAdmin(session) && (
            <div className="form-actions">
              <button className="btn" onClick={onEdit}>
                <Pencil size={15} />
                Ubah data langkah
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {!alone && (
            <button className="text-btn instrument-back" onClick={() => setView({ kind: "list" })}>
              <ArrowLeft size={14} />
              Semua catatan langkah ini
            </button>
          )}
          {record ? (
            <RecordPanel key={record.id} step={step} record={record} />
          ) : (
            view.kind === "new" && (
              <NewRecord
                step={step}
                year={year}
                unit={view.opdId ?? unit}
                period={view.period ?? ""}
                onSaved={(id) => setView({ kind: "record", id })}
              />
            )
          )}
        </>
      )}
    </Modal>
  );
}

function RecordList({
  summary: { step, slots, records },
  onView,
}: {
  summary: InstrumentSummary;
  onView: (view: View) => void;
}) {
  const { state, session } = useStore();
  const { setUnit } = usePdFilter();
  const columns = slotColumns(step, crossOpd(session));
  const name = (opdId: string | null) => state.opd.find((o) => o.id === opdId)?.short ?? "Kabupaten";
  const rows: { slot: InstrumentSlot; record?: InstrumentRecord }[] = step.objectLabel
    ? slots.flatMap((slot) => slot.records.map((record) => ({ slot, record })))
    : slots.flatMap((slot) =>
        slot.records.length ? slot.records.map((record) => ({ slot, record })) : [{ slot }],
      );
  const author = slots.some((s) => canRecord(session, step, s.opdId));
  return (
    <>
      <div className="village-list-head">
        <h3>
          Catatan realisasi <span className="count-pill">{records.length}</span>
        </h3>
        {step.objectLabel && author && (
          <button className="btn primary" onClick={() => onView({ kind: "new" })}>
            <Plus size={15} />
            Catat realisasi
          </button>
        )}
      </div>
      <Table
        headers={[
          ...(columns.unit ? ["Perangkat Daerah"] : []),
          ...(columns.period ? ["Periode"] : []),
          ...(columns.object ? [step.objectLabel] : []),
          "Realisasi waktu",
          "Dokumen",
          "Status",
          "Aksi",
        ]}
      >
        {rows.map(({ slot, record }) => (
          <tr key={record?.id ?? `${slot.opdId}-${slot.period}`}>
            {columns.unit && (
              <td>
                <strong>{name(slot.opdId)}</strong>
              </td>
            )}
            {columns.period && <td>{periodLabel(step, record?.period ?? slot.period ?? "")}</td>}
            {columns.object && <td className="wrap">{record?.object}</td>}
            <td>{record ? date(record.completedOn) : "—"}</td>
            <td className="wrap">{record?.document ?? "—"}</td>
            <td>
              <Status value={record?.status ?? "Belum dilaporkan"} />
            </td>
            <td>
              {record ? (
                <button
                  className="text-btn"
                  onClick={() => {
                    if (record.opdId) setUnit(record.opdId);
                    onView({ kind: "record", id: record.id });
                  }}
                >
                  Buka
                  <ChevronRight size={13} />
                </button>
              ) : canRecord(session, step, slot.opdId) ? (
                <button
                  className="text-btn"
                  onClick={() => onView({ kind: "new", opdId: slot.opdId, period: slot.period })}
                >
                  <Plus size={13} />
                  Catat
                </button>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
        {!rows.length && (
          <tr>
            <td colSpan={7} className="empty">
              Belum ada catatan{step.objectLabel && ` ${step.objectLabel.toLowerCase()}`} pada tahun ini.
            </td>
          </tr>
        )}
      </Table>
    </>
  );
}

const recordFields = (form: HTMLFormElement) => {
  const f = new FormData(form);
  const text = (name: string) => String(f.get(name) ?? "").trim();
  return {
    period: text("period"),
    object: text("object"),
    completedOn: text("completedOn"),
    document: text("document"),
    note: text("note"),
  };
};
/** Tiga kolom realisasi instrumen, didahului periode dan objek bila langkahnya berulang. */
function RecordFields({
  step,
  opdId,
  record,
  period = record?.period ?? "",
}: {
  step: InstrumentStep;
  opdId: string | null;
  record?: InstrumentRecord;
  period?: string;
}) {
  const { state } = useStore();
  const known = step.objectLabel
    ? [
        ...new Set([
          ...state.instrumentRecords
            .filter((r) => r.opdId === opdId && r.object)
            .map((r) => r.object),
          ...(step.objectLabel === "Desa"
            ? state.villages.filter((v) => v.opdId === opdId).map((v) => v.name)
            : state.activities.filter((a) => a.opdId === opdId).map((a) => a.name)),
        ]),
      ].sort()
    : [];
  return (
    <>
      <div className="form-grid">
        {step.frequency !== "tahunan" && (
          <Field label="Periode">
            <select name="period" required defaultValue={period}>
              <option value="">Pilih periode</option>
              {periodsOf(step.frequency).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {step.objectLabel && (
          <Field label={step.objectLabel}>
            <input
              name="object"
              required
              maxLength={200}
              list={`objek-${step.id}`}
              defaultValue={record?.object}
            />
          </Field>
        )}
        {known.length > 0 && (
          <datalist id={`objek-${step.id}`}>
            {known.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
        <Field label="Realisasi waktu pelaksanaan">
          <input
            name="completedOn"
            type="date"
            required
            max={todayWita()}
            defaultValue={record?.completedOn}
          />
        </Field>
        <Field label="Realisasi dokumen / bukti">
          <input
            name="document"
            required
            maxLength={500}
            placeholder="Nama dan nomor dokumen"
            defaultValue={record?.document}
          />
        </Field>
      </div>
      <Field label="Keterangan / tindak lanjut (boleh dikosongkan)">
        <textarea name="note" maxLength={2000} defaultValue={record?.note} />
      </Field>
    </>
  );
}

function NewRecord({
  step,
  year,
  unit,
  period,
  onSaved,
}: {
  step: InstrumentStep;
  year: string;
  unit: string;
  period: string;
  onSaved: (id: string) => void;
}) {
  const { state, session, run, notify } = useStore();
  const units =
    step.scope === "opd" ? state.opd.filter((o) => (!unit || o.id === unit) && canRecord(session, step, o.id)) : [];
  const [opdId, setOpdId] = useState<string | null>(
    step.scope === "daerah" ? null : unit || (units.length === 1 ? units[0].id : ""),
  );
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const record: InstrumentRecord = {
          id: crypto.randomUUID(),
          stepId: step.id,
          year,
          opdId,
          ...recordFields(e.currentTarget),
          status: "Dilaporkan",
          reviewNote: "",
          history: [],
          evidence: [],
        };
        setBusy(true);
        // Catatan harus tersimpan dulu: metadata berkas merujuk kepadanya.
        let failure: unknown = null;
        const ok = await run(async () => {
          await persistState(state, {
            ...state,
            instrumentRecords: [...state.instrumentRecords, record],
          });
          if (file)
            await uploadEvidence(file, { instrumentRecordId: record.id }).catch((error) => {
              failure = error;
            });
        });
        setBusy(false);
        if (!ok) return;
        notify(
          failure
            ? `Catatan tersimpan, tetapi bukti gagal diunggah. Silakan unggah lagi. (${errorMessage(failure)})`
            : "Catatan realisasi tersimpan.",
        );
        onSaved(record.id);
      }}
    >
      <fieldset className="backend-fieldset" disabled={busy}>
        {units.length > 1 && (
          <Field label="Perangkat Daerah">
            <select required value={opdId ?? ""} onChange={(e) => setOpdId(e.target.value)}>
              <option value="">Pilih perangkat daerah</option>
              {units.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.short}
                </option>
              ))}
            </select>
          </Field>
        )}
        <RecordFields step={step} opdId={opdId} period={period} />
        <h3 className="detail-spacing">Berkas bukti</h3>
        {step.evidence && <p className="helper instrument-evidence">{step.evidence}</p>}
        {file && !busy ? (
          <div className="picked-file">
            <span className="file-icon">
              <FileText size={22} />
            </span>
            <span className="file-name">
              <strong>{file.name}</strong>
              <small>{fileSize(file.size)} · siap diunggah</small>
            </span>
            <button type="button" className="btn" onClick={() => setFile(null)}>
              Ganti berkas
            </button>
          </div>
        ) : (
          <FilePicker
            title="Pilih berkas bukti"
            label="Berkas bukti"
            compact
            uploading={busy ? file?.name : null}
            onPick={setFile}
          />
        )}
        <p className="helper">
          Bukti dapat menyusul, tetapi {stageRoleLabels[step.approver]} baru bisa memverifikasi
          setelah buktinya diunggah.
        </p>
        <div className="form-actions">
          <button className="btn primary">
            <Upload size={15} />
            Simpan catatan
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function RecordPanel({ step, record }: { step: InstrumentStep; record: InstrumentRecord }) {
  const { state, session, setState, notify, saving } = useStore();
  const [returning, setReturning] = useState(false);
  const admin = isAdmin(session);
  const author = canRecord(session, step, record.opdId);
  const reviewer = canReview(session, step, record.opdId);
  const verified = record.status === "Terverifikasi";
  const editable = admin || (author && !verified);
  const files = record.evidence.length;
  const checker = stageRoleLabels[step.approver];
  const unit = record.opdId
    ? (state.opd.find((o) => o.id === record.opdId)?.short ?? record.opdId)
    : "Kabupaten";
  const save = (patch: Partial<InstrumentRecord>, message: string) =>
    setState((s) => ({
      ...s,
      instrumentRecords: s.instrumentRecords.map((r) =>
        r.id === record.id ? { ...r, ...patch } : r,
      ),
    })).then((ok) => {
      if (ok) notify(message);
      return ok;
    });
  return (
    <>
      {verified ? (
        <Guide tone="done" icon={CircleCheck} title="Catatan sudah diverifikasi">
          <p>
            {admin
              ? "Sebagai administrator Anda tetap dapat mengoreksinya; koreksi tercatat pada riwayat."
              : "Catatan ini selesai dan terkunci."}
          </p>
        </Guide>
      ) : record.status === "Dikembalikan" ? (
        <Guide tone="fix" icon={PenLine} title="Catatan perlu diperbaiki">
          <blockquote>{record.reviewNote}</blockquote>
          <p>
            {author
              ? "Perbaiki isi atau buktinya, lalu laporkan kembali."
              : `Menunggu ${stageRoleLabels[step.author]} memperbaiki catatan ini.`}
          </p>
        </Guide>
      ) : reviewer ? (
        <Guide tone="todo" icon={FileCheck2} title="Catatan ini menunggu verifikasi Anda">
          <p>
            {files
              ? "Periksa tanggal dan buktinya, lalu tekan Verifikasi."
              : "Bukti belum diunggah, sehingga catatan belum dapat diverifikasi."}
          </p>
        </Guide>
      ) : (
        <Guide
          tone={files ? "wait" : "todo"}
          icon={files ? Hourglass : Upload}
          title={files ? `Menunggu verifikasi ${checker}` : "Bukti belum diunggah"}
        >
          <p>
            {files
              ? "Tidak ada yang perlu Anda lakukan saat ini."
              : "Catatan dapat diverifikasi setelah buktinya diunggah."}
          </p>
        </Guide>
      )}
      <dl className="doc-facts instrument-facts">
        <Fact label="Perangkat daerah">{unit}</Fact>
        {record.period && <Fact label="Periode">{periodLabel(step, record.period)}</Fact>}
        {record.object && <Fact label={step.objectLabel || "Objek"}>{record.object}</Fact>}
        <Fact label="Realisasi waktu pelaksanaan">{date(record.completedOn)}</Fact>
        <Fact label="Realisasi dokumen / bukti">{record.document}</Fact>
        {record.note && <p>{record.note}</p>}
      </dl>
      <h3 className="detail-spacing">Berkas bukti</h3>
      <EvidenceFiles
        files={record.evidence}
        target={{ instrumentRecordId: record.id }}
        editable={editable}
        label="Pilih berkas bukti"
        empty="Belum ada berkas bukti."
      />
      {editable && (
        <details className="doc-more" open={record.status === "Dikembalikan"}>
          <summary>
            <ChevronDown size={16} />
            {verified ? "Koreksi atau hapus catatan" : "Ubah atau hapus catatan"}
          </summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await save(
                {
                  ...recordFields(e.currentTarget),
                  status: verified ? "Terverifikasi" : "Dilaporkan",
                },
                record.status === "Dikembalikan"
                  ? `Catatan dikirim kembali kepada ${checker}.`
                  : "Perubahan catatan disimpan.",
              );
            }}
          >
            <RecordFields step={step} opdId={record.opdId} record={record} />
            {files > 0 && (
              <p className="helper">Catatan bisa dihapus setelah semua buktinya dihapus.</p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="btn danger"
                disabled={saving || files > 0}
                onClick={async () => {
                  if (
                    await setState((s) => ({
                      ...s,
                      instrumentRecords: s.instrumentRecords.filter((r) => r.id !== record.id),
                    }))
                  )
                    notify("Catatan dihapus.");
                }}
              >
                <Trash2 size={15} />
                Hapus catatan
              </button>
              <button className="btn primary" disabled={saving}>
                {record.status === "Dikembalikan" ? "Laporkan kembali" : "Simpan perubahan"}
              </button>
            </div>
          </form>
        </details>
      )}
      {reviewer && record.status !== "Dikembalikan" && (
        <div className="doc-actions">
          <button className="btn" disabled={saving} onClick={() => setReturning(true)}>
            {verified ? "Batalkan verifikasi" : "Kembalikan"}
          </button>
          {!verified && (
            <button
              className="btn primary"
              disabled={saving || !files}
              onClick={() => void save({ status: "Terverifikasi" }, "Catatan diverifikasi.")}
            >
              <Check size={18} />
              Verifikasi
            </button>
          )}
        </div>
      )}
      <details className="doc-more">
        <summary>
          <ChevronDown size={16} />
          Riwayat catatan
        </summary>
        <div>
          <History entries={record.history} />
        </div>
      </details>
      {returning && (
        <Modal
          title={verified ? "Batalkan verifikasi" : "Kembalikan catatan"}
          onClose={() => setReturning(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const reviewNote = String(new FormData(e.currentTarget).get("note"));
              if (
                await save(
                  { status: "Dikembalikan", reviewNote },
                  `Catatan dikembalikan kepada ${stageRoleLabels[step.author]}.`,
                )
              )
                setReturning(false);
            }}
          >
            <Field label="Catatan perbaikan (wajib)">
              <textarea name="note" required maxLength={2000} />
            </Field>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setReturning(false)}>
                Batal
              </button>
              <button className="btn orange" disabled={saving}>
                Kembalikan
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

const stepRoles = (Object.keys(stageRoleLabels) as StageRole[]).filter((r) => r !== "TIM_RENJA" && r !== "TIM" && !r.startsWith("D"));
const unitRoles: StageRole[] = ["OPD", "KEPALA_OPD"];
/** Administrator mengubah isi langkah, penanggung jawab, frekuensi, dan tenggatnya. */
export function InstrumentStepForm({
  step,
  onClose,
}: {
  step: InstrumentStep;
  onClose: () => void;
}) {
  const { state, setState, notify, saving } = useStore();
  const used = [...state.instrumentRecords, ...state.instrumentScores].some(
    (r) => r.stepId === step.id,
  );
  const text = (name: "name" | "variable" | "evidence" | "deadline" | "target", max: number, rows?: number) =>
    rows ? (
      <textarea name={name} maxLength={max} rows={rows} defaultValue={step[name]} />
    ) : (
      <input name={name} maxLength={max} required={name === "name"} defaultValue={step[name]} />
    );
  const authorField = (
    <select name="author" defaultValue={step.author}>
      {stepRoles.map((r) => (
        <option key={r} value={r}>
          {stageRoleLabels[r]}
        </option>
      ))}
    </select>
  );
  return (
    <Modal title={`Ubah langkah ${step.id}`} onClose={onClose} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const value = (name: string) => String(f.get(name) ?? "").trim();
          const month = Number(value("dueMonth")) || null;
          const day = Number(value("dueDay")) || null;
          const next: InstrumentStep = {
            ...step,
            name: value("name"),
            variable: value("variable"),
            evidence: value("evidence"),
            deadline: value("deadline"),
            target: value("target"),
            author: value("author") as StageRole,
            approver: step.approver,
            dueMonth: month,
            dueDay: day,
            active: f.get("active") === "on",
            // Isian yang dikunci tidak ikut terkirim oleh form.
            ...(used
              ? {}
              : {
                  scope: value("scope") as InstrumentStep["scope"],
                  frequency: value("frequency") as Frequency,
                  objectLabel: value("objectLabel"),
                  yearOffset: Number(value("yearOffset")),
                }),
          };
          if (!month !== !day) {
            notify("Isi bulan dan tanggal tenggat, atau kosongkan keduanya.");
            return;
          }
          if (
            next.scope === "daerah" &&
            [next.author, next.approver].some((r) => unitRoles.includes(r))
          ) {
            notify("Langkah se-kabupaten tidak dapat ditugaskan kepada perangkat daerah atau Kepala PD.");
            return;
          }
          if (
            await setState((s) => ({
              ...s,
              instrumentSteps: s.instrumentSteps.map((x) => (x.id === step.id ? next : x)),
            }))
          ) {
            notify("Data langkah disimpan.");
            onClose();
          }
        }}
      >
        <Field label="Langkah KSKK">{text("name", 300)}</Field>
        <Field label="Variabel / sub-indikator">{text("variable", 2000, 3)}</Field>
        <div className="form-grid">
          <Field label="Bukti">{text("evidence", 2000, 4)}</Field>
          <Field label="Target ketepatan">{text("target", 2000, 4)}</Field>
          <Field label="Batas waktu (teks)">{text("deadline", 500)}</Field>
          <Field label="Siklus">
            <select name="yearOffset" defaultValue={step.yearOffset} disabled={used}>
              <option value={-1}>Disusun tahun sebelumnya (N-1)</option>
              <option value={0}>Tahun berjalan (N)</option>
              <option value={1}>Setelah tahun anggaran berakhir (N+1)</option>
            </select>
          </Field>
          <Field label="Bulan tenggat">
            <select name="dueMonth" defaultValue={step.dueMonth ?? ""}>
              <option value="">Tanpa tanggal pasti</option>
              {monthNames.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal tenggat">
            <input name="dueDay" type="number" min={1} max={31} defaultValue={step.dueDay ?? ""} />
          </Field>
          <Field label="Penanggung jawab">{authorField}</Field>
          <Field label="Pemeriksa"><input readOnly value={stageRoleLabels[step.approver]} /></Field>
          <Field label="Cakupan">
            <select name="scope" defaultValue={step.scope} disabled={used}>
              <option value="opd">Per perangkat daerah</option>
              <option value="daerah">Se-kabupaten</option>
            </select>
          </Field>
          <Field label="Frekuensi">
            <select name="frequency" defaultValue={step.frequency} disabled={used}>
              {frequencies.map((f) => (
                <option key={f} value={f}>
                  {frequencyLabels[f]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dicatat per objek (kosongkan bila tidak)">
            <input
              name="objectLabel"
              maxLength={60}
              placeholder="mis. Paket pekerjaan"
              defaultValue={step.objectLabel}
              disabled={used}
            />
          </Field>
        </div>
        <label className="instrument-active">
          <input type="checkbox" name="active" defaultChecked={step.active} />
          <span>Langkah ini digunakan</span>
        </label>
        <p className="helper">
          {used
            ? "Siklus, cakupan, frekuensi, dan objek terkunci karena langkah ini sudah dicatat atau dinilai. "
            : ""}
          Pemeriksa mengikuti dimensi. Penanggung jawab mencatat realisasi dan mengunggah bukti.
        </p>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" disabled={saving}>
            Simpan langkah
          </button>
        </div>
      </form>
    </Modal>
  );
}
