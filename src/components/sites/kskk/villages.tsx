"use client";
import { usePdFilter } from "./pd-filter";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  ChevronDown,
  CircleCheck,
  Download,
  FileCheck2,
  FileText,
  Hourglass,
  Lock,
  MapPinned,
  PenLine,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useStore, date } from "./store";
import { EvidenceFiles } from "./evidence";
import { FilePicker, fileSize } from "./upload";
import { Guide, History } from "./workflow";
import { Field, KPIs, Modal, PageHeader, Status, Table, exportCSV } from "./shared";
import { errorMessage, persistState, uploadEvidence } from "@/lib/supabase/repository";
import { reviewerFor } from "@/lib/kskk/reviewers";
import { villageStep } from "@/lib/kskk/flows";
import {
  canReportVillage,
  canVerifyVillage,
  crossOpd,
  districtName,
  followingProgress,
  isController,
  parseVillages,
  renjaYear,
  roleLabel,
  stageTiming,
  todayWita,
  villageName,
  villageSlot,
  villageStages,
  villageTally,
  type VillageSlot,
} from "@/lib/kskk/workflow";
import type { Profile, Village, VillageProgress } from "@/lib/supabase/types";

const reported = (slot: VillageSlot) =>
  slot.status === "Dilaporkan" || slot.status === "Terverifikasi";
/** Laporan yang dapat dikerjakan akun ini sekarang: dicatat, diperbaiki, atau diverifikasi. */
const actionable = (session: Profile | null, { stage, village, status }: VillageSlot) =>
  status === "Dilaporkan"
    ? canVerifyVillage(session, stage, village)
    : (status === "Belum dilaporkan" || status === "Dikembalikan") &&
      canReportVillage(session, stage, village);

/**
 * Musdes, RKPDes, dan APBDes per desa (Pedoman 2.8 dan 3.5). Pemerintah desa tidak memiliki akun: PD
 * pembina mencatat penyelesaian tiap langkah beserta buktinya, dan Kepala PD memverifikasinya.
 */
export function VillagesPage() {
  const { state, session, notify } = useStore();
  const params = useSearchParams();
  const today = todayWita();
  const work = state.settings.year;
  const own = crossOpd(session) ? "" : (session?.opdId ?? "");
  const linkedYear = params.get("year") ?? "";
  const years = [
    ...new Set([
      work,
      renjaYear(work),
      ...state.villageProgress.map((p) => p.year),
      ...(/^\d{4}$/.test(linkedYear) ? [linkedYear] : []),
    ]),
  ].sort();
  const [year, setYear] = useState(
    years.includes(linkedYear) ? linkedYear : renjaYear(work),
  );
  const { unit, setUnit } = usePdFilter();
  const [district, setDistrict] = useState("");
  const [show, setShow] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ villageId: string; stageId: string } | null>(null);
  const [managing, setManaging] = useState(false);
  if (!session) return null;
  const controller = isController(session);
  const reviewer = reviewerFor(session.role);
  const stages = villageStages(state.stages).filter((s) =>
    !reviewer || (reviewer.code === "D02" ? s.id.startsWith("apbdes-") : ["musdes", "rkpdes"].includes(s.id)),
  );
  const opdShort = (id: string) => state.opd.find((o) => o.id === id)?.short ?? id;
  const scoped = state.villages.filter((v) => !unit || v.opdId === unit);
  const districts = [...new Set(scoped.map((v) => v.district))];
  const rows = scoped
    .filter(
      (v) =>
        (!district || v.district === district) &&
        `${v.name} ${v.district}`.toLowerCase().includes(query.toLowerCase()),
    )
    .map((village) => ({
      village,
      slots: stages.map((stage) => villageSlot(state, stage, village, year, today)),
    }))
    .filter(({ slots }) =>
      show === "tindakan"
        ? slots.some((s) => actionable(session, s))
        : show === "terlambat"
          ? slots.some((s) => s.late && !reported(s))
          : show === "belum"
            ? slots.some((s) => s.status !== "Terverifikasi")
            : true,
    );
  const visible = rows.map((r) => r.village);
  const slots = rows.flatMap((r) => r.slots);
  const selected =
    open &&
    (() => {
      const village = state.villages.find((v) => v.id === open.villageId);
      const stage = stages.find((s) => s.id === open.stageId);
      return village && stage
        ? villageSlot(state, stage, village, year, today)
        : null;
    })();
  const download = () => {
    exportCSV(
      `Musdes-APBDes-TA-${year}`,
      [
        "Kecamatan",
        "Desa",
        "PD Pembina",
        ...stages.flatMap((s) => [s.name, `Tanggal ${s.name}`, `Nomor ${s.name}`]),
      ],
      rows.map(({ village, slots }) => [
        village.district,
        village.name,
        opdShort(village.opdId),
        ...slots.flatMap((s) => [
          s.status === "Terkunci" ? "Belum dilaporkan" : s.status,
          s.progress?.completedOn ?? "",
          s.progress?.documentNumber ?? "",
        ]),
      ]),
    );
    notify("Data desa berhasil diekspor ke CSV.");
  };
  return (
    <>
      <PageHeader
        eyebrow={reviewer?.title ?? "PERENCANAAN & PENGANGGARAN"}
        title={reviewer ? (reviewer.code === "D02" ? "APBDes" : "Musdes & RKPDes") : "Musdes & APBDes"}
        description={reviewer ? `Bukti pelaksanaan per desa untuk TA ${year}.` : `Pantau Musyawarah Desa, RKPDes, dan APBDes TA ${year} setiap desa sesuai pedoman KSKK. Perangkat daerah pembina mencatat hasilnya, Kepala PD memverifikasi.`}
        actions={
          <>
            <button className="btn" disabled={!rows.length} onClick={download}>
              <Download size={15} />
              Ekspor CSV
            </button>
            {controller && (
              <button className="btn primary" onClick={() => setManaging(true)}>
                <MapPinned size={15} />
                Daftar desa
              </button>
            )}
          </>
        }
      />
      <div className="info-banner workflow-role">
        <MapPinned size={20} />
        <div>
          <strong>Masuk sebagai {roleLabel(session.role)}</strong>
          <p>{duty(session, state.villages)}</p>
        </div>
      </div>
      <div className="filters">
        <label>
          Tahun Anggaran
          <select
            aria-label="Tahun Anggaran"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                TA {y}
              </option>
            ))}
          </select>
        </label>
        {!own && (
          <label>
            PD Pembina
            <select
              aria-label="PD Pembina"
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value);
                setDistrict("");
              }}
            >
              <option value="">Seluruh PD pembina</option>
              {state.opd
                .filter((o) => o.id === unit || state.villages.some((v) => v.opdId === o.id))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.short}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          Kecamatan
          <select
            aria-label="Kecamatan"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
          >
            <option value="">Semua kecamatan</option>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Tampilkan
          <select
            aria-label="Tampilkan"
            value={show}
            onChange={(e) => setShow(e.target.value)}
          >
            <option value="">Semua desa</option>
            <option value="tindakan">Perlu tindakan Anda</option>
            <option value="terlambat">Ada yang terlambat</option>
            <option value="belum">Belum lengkap</option>
          </select>
        </label>
        <label>
          Cari desa
          <input
            type="search"
            aria-label="Cari desa"
            placeholder="Nama desa atau kecamatan"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <KPIs
        items={[
          ["Desa", rows.length, `${new Set(visible.map((v) => v.district)).size} kecamatan`],
          [
            "Laporan terverifikasi",
            `${slots.filter((s) => s.status === "Terverifikasi").length}/${slots.length}`,
            `${stages.length} langkah per desa`,
          ],
          [
            "Menunggu verifikasi",
            slots.filter((s) => s.status === "Dilaporkan").length,
            "Laporan yang diperiksa Kepala PD pembina",
          ],
          [
            "Desa terlambat",
            rows.filter((r) => r.slots.some((s) => s.late && !reported(s))).length,
            "Melewati tenggat, belum dilaporkan",
          ],
        ]}
      />
      <section className="panel village-panel">
        <div className="panel-heading">
          <div>
            <h2>Progres per desa</h2>
            <p>
              TA {year} · klik satu kotak untuk mencatat, membuka bukti, atau
              memverifikasi laporannya.
            </p>
          </div>
        </div>
        {rows.length ? (
          <div className="table-scroll">
            <table className="village-matrix">
              <thead>
                <tr>
                  <th>Desa</th>
                  {stages.map((stage) => {
                    const tally = villageTally(state, stage, year, visible, today);
                    return (
                      <th key={stage.id} title={stage.name}>
                        {villageStep(stage.id)?.short ?? stage.name}
                        <small>
                          {tally.deadline ? `≤ ${date(tally.deadline)}` : "Sesuai jadwal"}
                        </small>
                        <small>
                          {tally.reported}/{tally.total} desa
                        </small>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ village, slots }) => (
                  <tr key={village.id}>
                    <td>
                      <strong>{village.name}</strong>
                      <small>Kec. {village.district}</small>
                      {!own && <small>{opdShort(village.opdId)}</small>}
                    </td>
                    {slots.map((slot) => (
                      <td key={slot.stage.id}>
                        <VillageCell
                          slot={slot}
                          mine={actionable(session, slot)}
                          onOpen={() =>
                            setOpen({ villageId: village.id, stageId: slot.stage.id })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty village-empty">
            {state.villages.length ? (
              <p>Tidak ada desa yang sesuai dengan filter.</p>
            ) : controller ? (
              <>
                <p>Daftar desa belum diisi. Tambahkan desa dan PD pembinanya untuk mulai memantau.</p>
                <button className="btn primary" onClick={() => setManaging(true)}>
                  <Plus size={15} />
                  Isi daftar desa
                </button>
              </>
            ) : own ? (
              <p>
                Perangkat daerah Anda belum membina desa. Administrator menetapkan PD
                pembina pada daftar desa.
              </p>
            ) : (
              <p>Daftar desa belum diisi oleh Administrator.</p>
            )}
          </div>
        )}
      </section>
      <details className="panel village-guide">
        <summary>
          <ChevronDown size={16} />
          Uraian langkah menurut pedoman
        </summary>
        <Table
          headers={[
            "Rujukan",
            "Tahapan Pelaksanaan",
            "Uraian Kegiatan",
            "Waktu Pelaksanaan",
            "Output/Hasil",
            "Penanggung Jawab",
            "Keterangan",
          ]}
        >
          {stages.map((stage) => (
            <tr key={stage.id}>
              <td>{stage.reference}</td>
              <td className="wrap">
                <strong>{stage.name}</strong>
              </td>
              <td className="wrap">{villageStep(stage.id)?.activity}</td>
              <td className="wrap">{stageTiming(stage)}</td>
              <td className="wrap">{stage.output}</td>
              <td className="wrap">{villageStep(stage.id)?.pic}</td>
              <td className="wrap">{stage.dueNote}</td>
            </tr>
          ))}
        </Table>
      </details>
      <p className="helper">
        Langkah dicatat berurutan pada setiap desa. Keterlambatan dihitung dari tanggal
        pelaksanaan, bukan tanggal pencatatan. Tenggat mengikuti Kalender KSKK dan dapat
        diatur Administrator.
      </p>
      {selected && (
        <ProgressModal
          key={`${selected.village.id}-${selected.stage.id}`}
          slot={selected}
          onClose={() => setOpen(null)}
        />
      )}
      {managing && <VillageListModal onClose={() => setManaging(false)} />}
    </>
  );
}

function duty(session: Profile, villages: Village[]) {
  if (session.role === "Admin KSKK")
    return "Anda mengelola daftar desa dan PD pembinanya, serta memantau progres seluruh desa.";
  const mine = villages.filter((v) => v.opdId === session.opdId).length;
  if (!crossOpd(session) && !mine)
    return "Perangkat daerah Anda belum ditetapkan sebagai pembina desa.";
  if (session.role === "Kepala OPD")
    return `Anda memverifikasi laporan ${mine} desa binaan setelah bukti dokumennya diunggah.`;
  if (session.role === "Operator OPD")
    return `Anda mencatat hasil Musdes, RKPDes, dan APBDes ${mine} desa binaan beserta bukti dokumennya.`;
  return "Anda memantau progres desa; pencatatan dilakukan perangkat daerah pembinanya.";
}

function VillageCell({
  slot,
  mine,
  onOpen,
}: {
  slot: VillageSlot;
  mine: boolean;
  onOpen: () => void;
}) {
  const { status, progress, late, days, stage, village } = slot;
  const overdue = late && !reported(slot);
  return (
    <button
      type="button"
      className={`village-cell ${mine ? "mine" : ""}`}
      aria-label={`Desa ${village.name}, ${stage.name}: ${status}${overdue ? ", terlambat" : ""}`}
      onClick={onOpen}
    >
      {progress ? (
        <Status value={status} />
      ) : status === "Terkunci" ? (
        <span className="village-wait">
          <Lock size={11} />
          Menunggu
        </span>
      ) : mine ? (
        <span className="village-add">
          <Plus size={12} />
          Catat
        </span>
      ) : (
        <span className="village-wait">Belum</span>
      )}
      {progress && <small>{date(progress.completedOn)}</small>}
      {overdue && status !== "Terkunci" && (
        <small className="late">{-days!} hari terlambat</small>
      )}
      {late && reported(slot) && <small className="late">Lewat tenggat</small>}
    </button>
  );
}

/** Laporan satu langkah di satu desa: dicatat, dilengkapi bukti, lalu diverifikasi. */
function ProgressModal({ slot, onClose }: { slot: VillageSlot; onClose: () => void }) {
  const { state, session } = useStore();
  const { stage, village, year, status, progress, deadline, late } = slot;
  const missing = stage.prerequisites.flatMap((id) => {
    const reportedBefore = state.villageProgress.some(
      (p) => p.villageId === village.id && p.stageId === id && p.year === year,
    );
    return reportedBefore ? [] : [state.stages.find((s) => s.id === id)?.name ?? id];
  });
  return (
    <Modal
      title={`${stage.name} · Desa ${village.name} · TA ${year}`}
      onClose={onClose}
      medium
    >
      <dl className="doc-facts">
        <div>
          <dt>Keluaran</dt>
          <dd>{stage.output}</dd>
        </div>
        <div>
          <dt>Batas waktu</dt>
          <dd>
            {deadline ? date(deadline) : "Sesuai jadwal"}
            {late && (
              <span className="countdown late">
                {reported(slot) ? "Dilaksanakan lewat tenggat" : "Terlambat"}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Kecamatan</dt>
          <dd>{village.district}</dd>
        </div>
        <div>
          <dt>PD pembina</dt>
          <dd>{state.opd.find((o) => o.id === village.opdId)?.short ?? village.opdId}</dd>
        </div>
        {stage.dueNote && <p>{stage.dueNote}</p>}
      </dl>
      {progress ? (
        <ProgressPanel slot={slot} progress={progress} />
      ) : status === "Terkunci" ? (
        <div className="info-banner locked-banner">
          <Lock size={20} />
          <div>
            <strong>Langkah ini belum bisa dicatat</strong>
            <p>Catat langkah sebelumnya pada desa ini terlebih dahulu:</p>
            <ul>
              {missing.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : canReportVillage(session, stage, village) ? (
        <NewReport slot={slot} />
      ) : (
        <Guide
          tone="wait"
          icon={Hourglass}
          title="Menunggu laporan perangkat daerah pembina"
        >
          <p>Tidak ada yang perlu Anda lakukan pada langkah ini.</p>
        </Guide>
      )}
    </Modal>
  );
}

const reportFields = (form: HTMLFormElement) => {
  const f = new FormData(form);
  return {
    completedOn: String(f.get("completedOn")),
    documentNumber: String(f.get("documentNumber")).trim(),
    note: String(f.get("note")),
  };
};
function ReportFields({ progress }: { progress?: VillageProgress }) {
  return (
    <>
      <div className="form-grid">
        <Field label="Tanggal pelaksanaan / penetapan">
          <input
            name="completedOn"
            type="date"
            required
            max={todayWita()}
            defaultValue={progress?.completedOn}
          />
        </Field>
        <Field label="Nomor dokumen (bila ada)">
          <input
            name="documentNumber"
            maxLength={200}
            defaultValue={progress?.documentNumber}
          />
        </Field>
      </div>
      <Field label="Catatan (boleh dikosongkan)">
        <textarea name="note" maxLength={2000} defaultValue={progress?.note} />
      </Field>
    </>
  );
}

function NewReport({ slot: { stage, village, year } }: { slot: VillageSlot }) {
  const { state, run, notify } = useStore();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const record: VillageProgress = {
          id: crypto.randomUUID(),
          villageId: village.id,
          stageId: stage.id,
          year,
          ...reportFields(e.currentTarget),
          status: "Dilaporkan",
          reviewNote: "",
          history: [],
          evidence: [],
        };
        setBusy(true);
        // Laporan harus tersimpan dulu: metadata berkas merujuk kepadanya.
        let failure: unknown = null;
        const ok = await run(async () => {
          await persistState(state, {
            ...state,
            villageProgress: [...state.villageProgress, record],
          });
          if (file)
            await uploadEvidence(file, { villageProgressId: record.id }).catch(
              (error) => {
                failure = error;
              },
            );
        });
        setBusy(false);
        if (ok)
          notify(
            failure
              ? `Laporan tersimpan, tetapi bukti gagal diunggah. Silakan unggah lagi. (${errorMessage(failure)})`
              : "Laporan desa tersimpan.",
          );
      }}
    >
      <fieldset className="backend-fieldset" disabled={busy}>
        <ReportFields />
        <h3 className="detail-spacing">Bukti dokumen</h3>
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
            title={`Pilih berkas ${stage.output}`}
            label="Bukti dokumen desa"
            compact
            uploading={busy ? file?.name : null}
            onPick={setFile}
          />
        )}
        <p className="helper">
          Bukti dapat menyusul, tetapi Kepala PD baru bisa memverifikasi setelah
          buktinya diunggah.
        </p>
        <div className="form-actions">
          <button className="btn primary">
            <Upload size={15} />
            Simpan laporan
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function ProgressPanel({
  slot: { stage, village },
  progress,
}: {
  slot: VillageSlot;
  progress: VillageProgress;
}) {
  const { state, session, setState, notify, saving } = useStore();
  const [returning, setReturning] = useState(false);
  const author = canReportVillage(session, stage, village);
  const approver = canVerifyVillage(session, stage, village);
  const verified = progress.status === "Terverifikasi";
  const files = progress.evidence.length;
  const following = followingProgress(state, progress);
  const unverified = stage.prerequisites.flatMap((id) => {
    const before = state.villageProgress.find(
      (p) =>
        p.villageId === village.id && p.year === progress.year && p.stageId === id,
    );
    return before?.status === "Terverifikasi"
      ? []
      : [state.stages.find((s) => s.id === id)?.name ?? id];
  });
  const save = (patch: Partial<VillageProgress>, message: string) =>
    setState((s) => ({
      ...s,
      villageProgress: s.villageProgress.map((p) =>
        p.id === progress.id ? { ...p, ...patch } : p,
      ),
    })).then((ok) => {
      if (ok) notify(message);
      return ok;
    });
  return (
    <>
      {verified ? (
        <Guide tone="done" icon={CircleCheck} title="Laporan sudah diverifikasi">
          <p>Langkah ini selesai untuk Desa {village.name}.</p>
        </Guide>
      ) : progress.status === "Dikembalikan" ? (
        <Guide tone="fix" icon={PenLine} title="Laporan perlu diperbaiki">
          <blockquote>{progress.reviewNote}</blockquote>
          <p>
            {author
              ? "Perbaiki isi atau buktinya, lalu laporkan kembali."
              : "Menunggu perangkat daerah pembina memperbaiki laporan ini."}
          </p>
        </Guide>
      ) : approver ? (
        <Guide tone="todo" icon={FileCheck2} title="Laporan ini menunggu verifikasi Anda">
          <p>
            {!files
              ? "Bukti dokumen belum diunggah, sehingga laporan belum dapat diverifikasi."
              : unverified.length
                ? `Verifikasi langkah sebelumnya terlebih dahulu: ${unverified.join(", ")}.`
                : "Periksa tanggal dan buktinya, lalu tekan Verifikasi."}
          </p>
        </Guide>
      ) : (
        <Guide
          tone={files ? "wait" : "todo"}
          icon={files ? Hourglass : Upload}
          title={files ? "Menunggu verifikasi Kepala PD" : "Bukti dokumen belum diunggah"}
        >
          <p>
            {files
              ? "Tidak ada yang perlu Anda lakukan saat ini."
              : "Laporan dapat diverifikasi setelah bukti dokumennya diunggah."}
          </p>
        </Guide>
      )}
      <dl className="doc-facts">
        <div>
          <dt>Tanggal pelaksanaan / penetapan</dt>
          <dd>{date(progress.completedOn)}</dd>
        </div>
        <div>
          <dt>Nomor dokumen</dt>
          <dd>{progress.documentNumber || "—"}</dd>
        </div>
        {progress.note && <p>{progress.note}</p>}
      </dl>
      <h3 className="detail-spacing">Bukti dokumen</h3>
      <EvidenceFiles
        files={progress.evidence}
        target={{ villageProgressId: progress.id }}
        editable={author && !verified}
        label={`Pilih berkas ${stage.output}`}
        empty="Belum ada bukti dokumen."
      />
      {author && !verified && (
        <details className="doc-more" open={progress.status === "Dikembalikan"}>
          <summary>
            <ChevronDown size={16} />
            Ubah isi laporan{progress.status === "Dilaporkan" ? " atau hapus" : ""}
          </summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await save(
                { ...reportFields(e.currentTarget), status: "Dilaporkan" },
                progress.status === "Dikembalikan"
                  ? "Laporan dikirim kembali untuk diverifikasi."
                  : "Laporan desa disimpan.",
              );
            }}
          >
            <ReportFields progress={progress} />
            {(files > 0 || following.length > 0) && (
              <p className="helper">
                {following.length
                  ? "Laporan tidak dapat dihapus karena langkah berikutnya sudah dicatat."
                  : "Laporan bisa dihapus setelah semua buktinya dihapus."}
              </p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="btn danger"
                disabled={saving || files > 0 || following.length > 0}
                onClick={async () => {
                  if (
                    await setState((s) => ({
                      ...s,
                      villageProgress: s.villageProgress.filter(
                        (p) => p.id !== progress.id,
                      ),
                    }))
                  )
                    notify("Laporan desa dihapus.");
                }}
              >
                <Trash2 size={15} />
                Hapus laporan
              </button>
              <button className="btn primary" disabled={saving}>
                {progress.status === "Dikembalikan" ? "Laporkan kembali" : "Simpan perubahan"}
              </button>
            </div>
          </form>
        </details>
      )}
      {approver && progress.status !== "Dikembalikan" && (
        <div className="doc-actions">
          <button
            className="btn"
            disabled={saving || following.some((p) => p.status === "Terverifikasi")}
            title={
              following.some((p) => p.status === "Terverifikasi")
                ? "Kembalikan laporan langkah berikutnya terlebih dahulu"
                : undefined
            }
            onClick={() => setReturning(true)}
          >
            {verified ? "Batalkan verifikasi" : "Kembalikan"}
          </button>
          {!verified && (
            <button
              className="btn primary"
              disabled={saving || !files || unverified.length > 0}
              onClick={() =>
                void save({ status: "Terverifikasi" }, "Laporan desa diverifikasi.")
              }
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
          Riwayat laporan
        </summary>
        <div>
          <History entries={progress.history} />
        </div>
      </details>
      {returning && (
        <Modal
          title={verified ? "Batalkan verifikasi" : "Kembalikan laporan"}
          onClose={() => setReturning(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const reviewNote = String(new FormData(e.currentTarget).get("note"));
              if (
                await save(
                  { status: "Dikembalikan", reviewNote },
                  "Laporan dikembalikan kepada PD pembina.",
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

/** Master desa: ditempel sekaligus dari Excel atau ditambah satu per satu oleh Administrator. */
function VillageListModal({ onClose }: { onClose: () => void }) {
  const { state, setState, notify, saving } = useStore();
  const [text, setText] = useState("");
  const [unit, setUnit] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Village | null>(null);
  const [removing, setRemoving] = useState<Village | null>(null);
  const parsed = parseVillages(text, state.villages);
  // Satu penyimpanan atomik memuat paling banyak 500 perubahan.
  const batch = parsed.rows.slice(0, 500);
  const list = state.villages.filter((v) =>
    `${v.name} ${v.district}`.toLowerCase().includes(query.toLowerCase()),
  );
  const used = new Set(state.villageProgress.map((p) => p.villageId));
  const opdOptions = state.opd.map((o) => (
    <option key={o.id} value={o.id}>
      {o.short}
    </option>
  ));
  return (
    <Modal title="Daftar desa" onClose={onClose} wide>
      <form
        className="village-import"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!batch.length) return;
          if (
            await setState((s) => ({
              ...s,
              villages: [
                ...s.villages,
                ...batch.map((row) => ({ id: crypto.randomUUID(), ...row, opdId: unit })),
              ],
            }))
          ) {
            notify(`${batch.length} desa ditambahkan.`);
            setText("");
          }
        }}
      >
        <h3>Tambah desa</h3>
        <p className="helper">
          Tempel dari Excel atau ketik satu desa per baris: <b>Nama desa, Kecamatan</b>.
          Semua desa yang ditempel mendapat PD pembina yang sama.
        </p>
        <Field label="Daftar desa yang ditambahkan">
          <textarea
            rows={5}
            value={text}
            placeholder={"Nama desa, Kecamatan\nNama desa, Kecamatan"}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <div className="form-grid">
          <Field label="PD pembina">
            <select required value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="">Pilih perangkat daerah</option>
              {opdOptions}
            </select>
          </Field>
        </div>
        {text.trim() && (
          <p className="helper" role="status">
            {parsed.rows.length} desa siap ditambahkan
            {parsed.rows.length > batch.length && ` (disimpan ${batch.length} per kali)`}
            {parsed.duplicates > 0 && ` · ${parsed.duplicates} sudah ada dan dilewati`}
            {parsed.invalid.length > 0 &&
              ` · ${parsed.invalid.length} baris belum sesuai format: ${parsed.invalid.slice(0, 3).join(" | ")}`}
          </p>
        )}
        <div className="form-actions">
          <button className="btn primary" disabled={saving || !batch.length}>
            <Plus size={15} />
            Tambahkan{batch.length ? ` ${batch.length} desa` : ""}
          </button>
        </div>
      </form>
      <div className="village-list-head">
        <h3>
          Desa terdaftar <span className="count-pill">{state.villages.length}</span>
        </h3>
        <input
          type="search"
          aria-label="Cari pada daftar desa"
          placeholder="Cari desa"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <Table headers={["Kecamatan", "Desa", "PD Pembina", "Aksi"]}>
        {list.map((v) => (
          <tr key={v.id}>
            <td>{v.district}</td>
            <td>
              <strong>{v.name}</strong>
            </td>
            <td>{state.opd.find((o) => o.id === v.opdId)?.short ?? v.opdId}</td>
            <td>
              <div className="row-actions">
                <button
                  className="text-btn"
                  aria-label={`Ubah desa ${v.name}`}
                  onClick={() => setEditing(v)}
                >
                  <Pencil size={13} />
                  Ubah
                </button>
                <button
                  className="text-btn"
                  aria-label={`Hapus desa ${v.name}`}
                  disabled={used.has(v.id)}
                  title={used.has(v.id) ? "Desa yang sudah memiliki laporan tidak dapat dihapus" : undefined}
                  onClick={() => setRemoving(v)}
                >
                  <Trash2 size={13} />
                  Hapus
                </button>
              </div>
            </td>
          </tr>
        ))}
        {!list.length && (
          <tr>
            <td colSpan={4} className="empty">
              {state.villages.length ? "Desa tidak ditemukan." : "Belum ada desa terdaftar."}
            </td>
          </tr>
        )}
      </Table>
      {editing && (
        <Modal title={`Ubah desa ${editing.name}`} onClose={() => setEditing(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const next = {
                name: villageName(String(f.get("name"))),
                district: districtName(String(f.get("district"))),
                opdId: String(f.get("opdId")),
              };
              if (
                state.villages.some(
                  (v) =>
                    v.id !== editing.id &&
                    v.name.toLowerCase() === next.name.toLowerCase() &&
                    v.district.toLowerCase() === next.district.toLowerCase(),
                )
              ) {
                notify("Desa dengan nama dan kecamatan tersebut sudah terdaftar.");
                return;
              }
              if (
                await setState((s) => ({
                  ...s,
                  villages: s.villages.map((v) =>
                    v.id === editing.id ? { ...v, ...next } : v,
                  ),
                }))
              ) {
                notify("Data desa disimpan.");
                setEditing(null);
              }
            }}
          >
            <Field label="Nama desa">
              <input name="name" required maxLength={120} defaultValue={editing.name} />
            </Field>
            <Field label="Kecamatan">
              <input
                name="district"
                required
                maxLength={120}
                defaultValue={editing.district}
              />
            </Field>
            <Field label="PD pembina">
              <select name="opdId" required defaultValue={editing.opdId}>
                {opdOptions}
              </select>
            </Field>
            <p className="helper">
              Bila PD pembina diganti, laporan desa ini berpindah ke PD yang baru.
            </p>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                Batal
              </button>
              <button className="btn primary" disabled={saving}>
                Simpan
              </button>
            </div>
          </form>
        </Modal>
      )}
      {removing && (
        <Modal title="Hapus desa" onClose={() => setRemoving(null)}>
          <p>
            Desa <strong>{removing.name}</strong> (Kec. {removing.district}) akan dihapus
            dari daftar.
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
                if (
                  await setState((s) => ({
                    ...s,
                    villages: s.villages.filter((v) => v.id !== removing.id),
                  }))
                ) {
                  notify("Desa dihapus.");
                  setRemoving(null);
                }
              }}
            >
              Ya, hapus desa
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
