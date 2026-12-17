"use client";
import { PdSelect, usePdFilter } from "./pd-filter";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  useStore,
  useOrganizations,
  money,
  percent,
  date,
  score,
  type Activity,
} from "./store";
import { organizationScores, runDailyEws } from "@/lib/supabase/repository";
import type { Profile } from "@/lib/supabase/types";
import {
  calendarHref,
  crossOpd,
  cycleFor,
  cycleLabel,
  daysBetween,
  gateFor,
  isController,
  periodLabel,
  planningDocumentsHref,
  roleLabel,
  slotsFor,
  villagesHref,
  villageStages,
  villageTally,
  workSlots,
  todayWita,
} from "@/lib/kskk/workflow";
import { statusLabel, warningTypeLabel } from "@/lib/kskk/labels";
import { EvidenceFiles } from "./evidence";
import { CalendarPage, InboxPage, WorkflowPage } from "./workflow";
import { EvaluationPage, aspects } from "./evaluation";
import {
  FindingForm,
  MilestoneForm,
  PackageForm,
  ownActivities,
  packageStages as stages,
} from "./entries";
import {
  Field,
  KPIs,
  Modal,
  PageHeader,
  Progress,
  Status,
  Table,
  exportCSV,
} from "./shared";
const months = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const statuses = ["On Track", "Warning", "At Risk", "Critical", "Overdue"];
const descriptions: Record<string, [string, string, string]> = {
  perencanaan: [
    "RENCANA OPERASIONAL KEGIATAN",
    "Perencanaan & ROK",
    "Rencanakan keluaran, anggaran, dan tahapan pelaksanaan kegiatan.",
  ],
  monitoring: [
    "PEMANTAUAN & PENGENDALIAN",
    "Pemantauan Kegiatan",
    "Pantau progres pelaksanaan dan tindak lanjuti deviasi kegiatan.",
  ],
  pengadaan: [
    "PENGADAAN BARANG & JASA",
    "Pengadaan / PBJ",
    "Kendalikan setiap tahapan pengadaan, dari perencanaan hingga serah terima.",
  ],
  "early-warning": [
    "DETEKSI DINI & TINDAK LANJUT",
    "Pusat Peringatan Dini",
    "Identifikasi deviasi lebih awal. Kendalikan risiko dengan tindakan yang tepat.",
  ],
  apip: [
    "INSPEKTORAT / APIP",
    "Tindak Lanjut Hasil Pemeriksaan",
    "Pastikan setiap rekomendasi ditindaklanjuti secara terukur dan tepat waktu.",
  ],
  opd: [
    "DIREKTORI ORGANISASI",
    "Perangkat Daerah",
    "Satu pandangan untuk kinerja seluruh perangkat daerah.",
  ],
  scorecard: [
    "KINERJA & AKUNTABILITAS",
    "Kartu Skor KSKK",
    "Pandangan menyeluruh atas capaian keluaran dan kepatuhan prosedural.",
  ],
  laporan: [
    "PUSAT PELAPORAN",
    "Laporan & Analisis",
    "Siapkan ringkasan kinerja untuk rapat pengendalian dan pengambilan keputusan.",
  ],
  pengaturan: [
    "KONFIGURASI SISTEM",
    "Pengaturan",
    "Sesuaikan identitas daerah, profil pengguna, dan bobot penilaian KSKK.",
  ],
};
function Heading({ module, actions }: { module: string; actions?: ReactNode }) {
  const [eyebrow, title, description] = descriptions[module];
  return <PageHeader {...{ eyebrow, title, description, actions }} />;
}
/** Role yang mengubah data operasional (kegiatan, PBJ, warning) sesuai matriks PRD 9. */
const operational = (profile: Profile | null) =>
  !!profile &&
  ["Admin KSKK", "Kepala OPD", "Operator OPD"].includes(
    profile.role,
  );
/** Gerbang ROK (FR-14): OPD membuat ROK setelah Renja PD ditetapkan atau dibuka Administrator. */
function useRokGate() {
  const { state, session } = useStore();
  return (opdId: string, year: string) => {
    const stage = state.stages.find((s) => s.id === "rok");
    if (!stage || crossOpd(session)) return true;
    return gateFor(state, stage, year, opdId).open;
  };
}
export function ModulePage({ module }: { module: string }) {
  if (module === "kotak-masuk") return <InboxPage />;
  if (module === "alur-kerja") return <WorkflowPage />;
  if (module === "kalender") return <CalendarPage />;
  if (module === "evaluasi") return <EvaluationPage />;
  if (module === "perencanaan" || module === "monitoring")
    return <Activities module={module} />;
  if (["pengadaan", "early-warning", "apip"].includes(module))
    return <ControlModule module={module} />;
  if (module === "opd" || module === "scorecard")
    return <Organizations module={module} />;
  if (module === "laporan") return <Reports />;
  return <Preferences />;
}
function Filters({
  query,
  setQuery,
  onUnitChange,
  status,
  setStatus,
  month,
  setMonth,
  options = statuses,
}: {
  query: string;
  setQuery: (v: string) => void;
  onUnitChange?: () => void;
  status: string;
  setStatus: (v: string) => void;
  month?: string;
  setMonth?: (v: string) => void;
  options?: string[];
}) {
  return (
    <div className="filters">
      <div className="table-search">
        <Search size={16} />
        <input
          aria-label="Cari kegiatan"
          placeholder="Cari kegiatan atau kode ROK…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <label>
        OPD
        <PdSelect label="OPD" all="Semua OPD" onChange={onUnitChange} />
      </label>
      <label>
        Status
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Semua Status</option>
          {options.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </label>
      {setMonth && (
        <label>
          Bulan tenggat
          <select
            aria-label="Bulan tenggat"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            <option value="">Semua Bulan</option>
            {months.map((m, i) => (
              <option key={m} value={String(i + 1).padStart(2, "0")}>
                {m}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
function Activities({ module }: { module: string }) {
  const { getOPD } = useOrganizations();
  const { state, session } = useStore();
  const editable = operational(session);
  const rokOpen = useRokGate()(session?.opdId ?? "", state.settings.year);
  const params = useSearchParams();
  const planning = module === "perencanaan";
  const { unit } = usePdFilter();
  const [query, setQuery] = useState(params.get("q") || ""),
    [status, setStatus] = useState(""),
    [month, setMonth] = useState(""),
    [page, setPage] = useState(1),
    [detail, setDetail] = useState<string | null>(null),
    [adding, setAdding] = useState(false);
  const activities = state.activities.filter((a) => !unit || a.opdId === unit);
  const filtered = activities.filter(
    (a) =>
      (!status || a.status === status) &&
      (!month || a.deadline.slice(5, 7) === month) &&
      (a.name + " " + a.code + " " + getOPD(a.opdId).short)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * 10, current * 10);
  const selected = activities.find((a) => a.id === detail);
  return (
    <>
      <Heading
        module={module}
        actions={
          planning &&
          editable && (
            <button
              className="btn primary"
              disabled={!rokOpen}
              title={rokOpen ? "" : "Menunggu Renja PD ditetapkan"}
              onClick={() => setAdding(true)}
            >
              <Plus size={15} />
              Tambah ROK
            </button>
          )
        }
      />
      {planning && editable && !rokOpen && (
        <div className="info-banner locked-banner">
          <Lock size={20} />
          <div>
            <strong>Ruang kerja ROK TA {state.settings.year} masih terkunci</strong>
            <p>
              ROK dan tonggak capaian diturunkan dari Renja PD yang telah ditetapkan
              Bupati. Pantau tahapannya di{" "}
              <Link href={planningDocumentsHref}>Dokumen Perencanaan</Link>
              .
            </p>
          </div>
        </div>
      )}
      {planning && (
        <KPIs
          items={[
            ["Jumlah ROK", activities.length],
            [
              "ROK Aktif",
              activities.filter((a) => a.physical < 100).length,
            ],
            [
              "Selesai",
              activities.filter((a) => a.physical >= 100).length,
            ],
            [
              "Bermasalah",
              activities.filter((a) => a.status !== "On Track").length,
            ],
          ]}
        />
      )}
      <Filters
        {...{ query, status, month }}
        setQuery={(v) => {
          setQuery(v);
          setPage(1);
        }}
        onUnitChange={() => setPage(1)}
        setStatus={(v) => {
          setStatus(v);
          setPage(1);
        }}
        setMonth={(v) => {
          setMonth(v);
          setPage(1);
        }}
      />
      <section className="panel record-cards activities-list">
        <div className="panel-heading">
          <h2>
            {planning ? "Daftar Rencana Operasional" : "Seluruh Kegiatan"}{" "}
            <span className="count-pill">{filtered.length}</span>
          </h2>
          <span>Tahun Anggaran {state.settings.year}</span>
        </div>
        <Table
          headers={
            planning
              ? [
                  "Kode / OPD",
                  "Program / Kegiatan",
                  "Pagu",
                  "Mulai",
                  "Selesai",
                  "Progres",
                  "Status",
                  "Aksi",
                ]
              : [
                  "Kegiatan / OPD",
                  "Penanggung Jawab",
                  "Target",
                  "Aktual",
                  "Keuangan",
                  "Deviasi",
                  "Tenggat",
                  "Status",
                  "Aksi",
                ]
          }
        >
          {visible.map((a) => (
            <tr key={a.id}>
              {planning ? (
                <>
                  <td>
                    <strong>{a.code}</strong>
                    <small>{getOPD(a.opdId).short}</small>
                  </td>
                  <td className="record-wide">
                    <strong>{a.name}</strong>
                    <small>{a.program}</small>
                  </td>
                  <td data-label="Pagu">{money(a.budget)}</td>
                  <td data-label="Mulai">{date(a.start)}</td>
                  <td data-label="Selesai">{date(a.deadline)}</td>
                  <td data-label="Progres">
                    {percent(a.physical)}
                    <Progress value={a.physical} />
                  </td>
                </>
              ) : (
                <>
                  <td className="record-wide">
                    <strong>{a.name}</strong>
                    <small>{getOPD(a.opdId).short}</small>
                  </td>
                  <td className="record-wide" data-label="Penanggung jawab">{a.pic}</td>
                  <td data-label="Target">{percent(a.target)}</td>
                  <td data-label="Aktual">
                    {percent(a.physical)}
                    <Progress value={a.physical} />
                  </td>
                  <td data-label="Keuangan">{percent(a.financial)}</td>
                  <td data-label="Deviasi"
                    className={a.physical < a.target ? "negative" : "positive"}
                  >
                    {percent(a.physical - a.target)}
                  </td>
                  <td data-label="Tenggat">{date(a.deadline)}</td>
                </>
              )}
              <td>
                <Status value={a.status} />
              </td>
              <td>
                <button className="detail-btn" onClick={() => setDetail(a.id)}>
                  Detail
                  <ChevronRight size={13} />
                </button>
              </td>
            </tr>
          ))}
          {!visible.length && (
            <tr>
              <td colSpan={planning ? 8 : 9} className="empty">
                Tidak ada data sesuai filter.
              </td>
            </tr>
          )}
        </Table>
      </section>
      <div className="pagination">
        <span>
          Menampilkan {filtered.length ? (current - 1) * 10 + 1 : 0}–
          {Math.min(current * 10, filtered.length)} dari {filtered.length}{" "}
          kegiatan
        </span>
        <div>
          <button
            aria-label="Halaman sebelumnya"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {current} / {pages}
          </span>
          <button
            aria-label="Halaman berikutnya"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {selected && (
        <ActivityDetail activity={selected} onClose={() => setDetail(null)} />
      )}{" "}
      {adding && <ActivityForm onClose={() => setAdding(false)} />}
    </>
  );
}
function ActivityForm({
  activity,
  onClose,
}: {
  activity?: Activity;
  onClose: () => void;
}) {
  const { getOPD } = useOrganizations();
  const { opd } = usePdFilter();
  const { state, setState, notify, saving } = useStore();
  const rokOpen = useRokGate();
  return (
    <Modal
      title={activity ? "Ubah ROK" : "Tambah Rencana Operasional Kegiatan"}
      onClose={onClose}
      wide
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const op = String(f.get("opdId"));
          const entry: Activity = {
            id: activity?.id ?? crypto.randomUUID(),
            code:
              activity?.code ??
              `ROK-${String(f.get("start")).slice(0, 4)}-${crypto.randomUUID().slice(0, 8)}`,
            name: String(f.get("name")),
            program: String(f.get("program")),
            opdId: op,
            budget: Number(f.get("budget")),
            start: String(f.get("start")),
            deadline: String(f.get("deadline")),
            pic: String(f.get("pic")) || getOPD(op).head,
            output: String(f.get("output")),
            sub:
              activity?.sub ?? "Pelaksanaan dan peningkatan layanan masyarakat",
            target: activity?.target ?? 70,
            physical: activity?.physical ?? 0,
            financial: activity?.financial ?? 0,
            financialTarget: activity?.financialTarget ?? 65,
            status: activity?.status ?? "On Track",
            note: String(f.get("note")),
            evidence: activity?.evidence ?? [],
            history: activity?.history ?? [],
            obstacle: activity?.obstacle ?? "",
            solution: activity?.solution ?? "",
            year: String(f.get("start")).slice(0, 4),
          };
          if (entry.deadline < entry.start) {
            notify("Tanggal selesai harus setelah tanggal mulai.");
            return;
          }
          if (!activity && !rokOpen(entry.opdId, entry.year)) {
            notify(
              `ROK TA ${entry.year} dapat dibuat setelah Renja PD ditetapkan Bupati atau dibuka Administrator.`,
            );
            return;
          }
          if (
            !(await setState((s) => ({
              ...s,
              activities: activity
                ? s.activities.map((a) =>
                    a.id === activity.id
                      ? {
                          ...a,
                          ...entry,
                          physical: a.physical,
                          financial: a.financial,
                          evidence: a.evidence,
                        }
                      : a,
                  )
                : [entry, ...s.activities],
            })))
          )
            return;
          notify("Rencana operasional berhasil disimpan.");
          onClose();
        }}
      >
        <div className="form-grid">
          <Field label="Nama Kegiatan">
            <input name="name" required defaultValue={activity?.name} />
          </Field>
          <Field label="Program">
            <input name="program" required defaultValue={activity?.program} />
          </Field>
          <Field label="Perangkat Daerah">
            <select name="opdId" defaultValue={activity?.opdId}>
              {opd.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.short}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Pagu Anggaran (Rp)">
            <input
              type="number"
              name="budget"
              min="0"
              required
              defaultValue={activity?.budget}
            />
          </Field>
          <Field label="Tanggal Mulai">
            <input
              name="start"
              type="date"
              required
              defaultValue={activity?.start ?? `${state.settings.year}-01-01`}
            />
          </Field>
          <Field label="Tanggal Selesai">
            <input
              name="deadline"
              type="date"
              required
              defaultValue={
                activity?.deadline ?? `${state.settings.year}-12-31`
              }
            />
          </Field>
          <Field label="Penanggung Jawab">
            <input name="pic" defaultValue={activity?.pic} />
          </Field>
          <Field label="Target Keluaran">
            <input name="output" required defaultValue={activity?.output} />
          </Field>
        </div>
        <Field label="Catatan">
          <textarea name="note" defaultValue={activity?.note} />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" disabled={saving}>
            Simpan ROK
          </button>
        </div>
      </form>
    </Modal>
  );
}
function ActivityDetail({
  activity: a,
  onClose,
}: {
  activity: Activity;
  onClose: () => void;
}) {
  const { getOPD } = useOrganizations();
  const { state, setState, notify, session, saving } = useStore();
  const editable = operational(session);
  const [tab, setTab] = useState("Ringkasan"),
    [edit, setEdit] = useState(false),
    // Tonggak yang sedang diisi: "baru" atau ID tonggak yang diubah.
    [milestone, setMilestone] = useState<string | null>(null);
  const milestones = state.milestones.filter((m) => m.activityId === a.id);
  if (edit) return <ActivityForm activity={a} onClose={() => setEdit(false)} />;
  const update = (patch: Partial<Activity>) =>
    setState((s) => ({
      ...s,
      activities: s.activities.map((x) =>
        x.id === a.id ? { ...x, ...patch } : x,
      ),
    }));
  return (
    <Modal title={a.name} onClose={onClose} wide>
      <p className="muted">
        {a.code} · {getOPD(a.opdId).short}
      </p>
      <div className="tabs">
        {[
          "Ringkasan",
          "Tonggak Capaian",
          "Perbarui Progres",
          "Bukti Dukung",
          "Kendala & Solusi",
          "Riwayat",
        ].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            key={t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Ringkasan" && (
        <>
          <div className="admin-detail-grid">
            {[
              ["Program", a.program],
              ["Pagu Anggaran", money(a.budget)],
              ["Target Keluaran", a.output],
              ["Penanggung Jawab", a.pic],
              ["Mulai", date(a.start)],
              ["Tenggat", date(a.deadline)],
              ["Realisasi Fisik", percent(a.physical)],
              ["Realisasi Keuangan", percent(a.financial)],
            ].map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <p>{a.note}</p>
          <Status value={a.status} />
          <p className="helper">
            Status dihitung otomatis oleh mesin peringatan dini dari deviasi
            fisik dan keuangan, sisa waktu, serta kelengkapan bukti dukung.
          </p>
          <div className="form-actions">
            <button
              className="btn"
              disabled={!editable || saving}
              onClick={() => setEdit(true)}
            >
              <Pencil size={15} />
              Ubah ROK
            </button>
          </div>
        </>
      )}
      {tab === "Tonggak Capaian" && (
        <>
          <div className="village-list-head">
            <h3>
              Total bobot {percent(milestones.reduce((sum, m) => sum + m.weight, 0))}
            </h3>
            {editable && (
              <button className="btn primary" onClick={() => setMilestone("baru")}>
                <Plus size={15} />
                Tambah tonggak
              </button>
            )}
          </div>
          <Table headers={["Tonggak Capaian", "Tenggat", "Bobot", "Target", "Aktual", ""]}>
            {milestones.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{date(m.deadline)}</td>
                <td>{m.weight}%</td>
                <td>{m.target}%</td>
                <td>
                  <input
                    aria-label={`Aktual ${m.name}`}
                    type="number"
                    className="mini-input"
                    disabled={!editable || saving}
                    min="0"
                    max="100"
                    key={m.id + ":" + m.actual}
                    defaultValue={m.actual}
                    onBlur={async (e) => {
                      const actual = Math.min(
                        100,
                        Math.max(0, Number(e.target.value)),
                      );
                      if (
                        !(await setState((s) => ({
                          ...s,
                          milestones: s.milestones.map((x) =>
                            x.id === m.id ? { ...x, actual } : x,
                          ),
                        })))
                      )
                        return;
                    }}
                  />
                  %
                </td>
                <td>
                  {editable && (
                    <button
                      className="text-btn"
                      aria-label={`Ubah tonggak ${m.name}`}
                      onClick={() => setMilestone(m.id)}
                    >
                      <Pencil size={12} />
                      Ubah
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!milestones.length && (
              <tr>
                <td colSpan={6} className="empty">
                  Belum ada tonggak capaian untuk kegiatan ini.
                </td>
              </tr>
            )}
          </Table>
          {milestone && (
            <MilestoneForm
              activity={a}
              item={milestones.find((m) => m.id === milestone)}
              onClose={() => setMilestone(null)}
            />
          )}
        </>
      )}
      {tab === "Perbarui Progres" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              !(await update({
                physical: Number(f.get("physical")),
                financial: Number(f.get("financial")),
                history: [
                  ...a.history,
                  {
                    date: new Date().toISOString().slice(0, 10),
                    text:
                      String(f.get("note")) || "Progres kegiatan diperbarui.",
                  },
                ],
              }))
            )
              return;
            notify("Progres kegiatan berhasil diperbarui.");
          }}
        >
          <div className="form-grid">
            <Field label="Realisasi Fisik (%)">
              <input
                name="physical"
                type="number"
                min="0"
                max="100"
                step="0.01"
                required
                defaultValue={a.physical}
              />
            </Field>
            <Field label="Realisasi Keuangan (%)">
              <input
                name="financial"
                type="number"
                min="0"
                max="100"
                step="0.01"
                required
                defaultValue={a.financial}
              />
            </Field>
          </div>
          <Field label="Catatan Perkembangan">
            <textarea name="note" />
          </Field>
          <div className="form-actions">
            <button className="btn primary" disabled={!editable || saving}>
              Simpan Progres
            </button>
          </div>
        </form>
      )}
      {tab === "Bukti Dukung" && (
        <EvidenceFiles files={a.evidence} target={{ activityId: a.id }} />
      )}
      {tab === "Kendala & Solusi" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              !(await update({
                obstacle: String(f.get("obstacle")),
                solution: String(f.get("solution")),
              }))
            )
              return;
            notify("Kendala dan solusi berhasil disimpan.");
          }}
        >
          <Field label="Kendala Pelaksanaan">
            <textarea name="obstacle" defaultValue={a.obstacle} />
          </Field>
          <Field label="Rencana Tindakan Korektif">
            <textarea name="solution" defaultValue={a.solution} />
          </Field>
          <div className="form-actions">
            <button className="btn primary" disabled={!editable || saving}>
              Simpan Tindakan
            </button>
          </div>
        </form>
      )}
      {tab === "Riwayat" && (
        <div className="timeline">
          {a.history.map((h, i) => (
            <div key={i}>
              <small>{date(h.date)}</small>
              <p>{h.text}</p>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
function ControlModule({ module }: { module: string }) {
  const { getOPD } = useOrganizations();
  const { state, setState, notify, session, saving } = useStore();
  const editable =
    operational(session) ||
    (session?.role === "Inspektorat/APIP" && module === "apip");
  const controller = isController(session);
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Makassar",
  });
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || ""),
    [status, setStatus] = useState(""),
    [detail, setDetail] = useState<string | null>(null),
    [form, setForm] = useState<"baru" | "ubah" | null>(null);
  const { unit } = usePdFilter();
  const warning = module === "early-warning",
    apip = module === "apip";
  const activityIds = new Set(state.activities.filter((a) => a.opdId === unit).map((a) => a.id));
  const unitWarnings = state.warnings.filter((w) => !unit || activityIds.has(w.activityId));
  const unitPackages = state.procurement.filter((p) => !unit || activityIds.has(p.activityId));
  const unitFindings = state.lhp.filter((l) => !unit || l.opdId === unit);
  const active = unitWarnings.filter((w) => !w.resolved);
  const selectedWarning = unitWarnings.find((x) => x.id === detail),
    selectedPackage = unitPackages.find((x) => x.id === detail),
    selectedLhp = unitFindings.find((x) => x.id === detail);
  // Temuan hanya dibuat dan diubah Inspektorat atau Administrator (private.guard_lhp).
  const findingAuthor = ["Admin KSKK", "Inspektorat/APIP"].includes(session?.role ?? "");
  const canAdd = apip ? findingAuthor : !warning && operational(session);
  const noActivity = !apip && !ownActivities(state, session).some((a) => !unit || a.opdId === unit);
  const counts = warning
    ? [
        ["Total Peringatan Aktif", active.length],
        ...["Warning", "At Risk", "Critical", "Overdue"].map((s) => [
          statusLabel(s),
          active.filter((w) => w.status === s).length,
        ]),
      ]
    : apip
      ? [
          ["Total Temuan", unitFindings.length],
          ["Terbuka", unitFindings.filter((l) => l.status === "Open").length],
          [
            "Dalam Proses",
            unitFindings.filter((l) => l.status === "Dalam Proses").length,
          ],
          ["Selesai", unitFindings.filter((l) => l.status === "Selesai").length],
          [
            "Terlambat",
            unitFindings.filter(
              (l) => l.status !== "Selesai" && l.deadline < today,
            ).length,
          ],
        ]
      : [
          ["Total Paket", unitPackages.length],
          ["Belum Tender", unitPackages.filter((p) => p.stage < 3).length],
          ["Proses", unitPackages.filter((p) => p.stage === 3).length],
          ["Kontrak", unitPackages.filter((p) => p.stage >= 4).length],
          [
            "Terlambat",
            unitPackages.filter((p) => p.stage < 7 && p.deadline < today)
              .length,
          ],
        ];
  const activity = (id: string) =>
    state.activities.find((a) => a.id === id) ?? {
      name: "Kegiatan tidak tersedia",
      opdId: "",
      id,
    };
  const matches = (text: string, s: string) =>
    text.toLowerCase().includes(query.toLowerCase()) && (!status || s === status);
  const warnings = unitWarnings.filter((w) =>
    matches(
      w.id + " " + warningTypeLabel(w.type) + " " + activity(w.activityId).name,
      w.resolved ? "Selesai" : w.status,
    ),
  );
  const packages = unitPackages.filter((p) =>
    matches(p.id + " " + p.name, p.stage < 6 ? "Warning" : "On Track"),
  );
  const findings = unitFindings.filter((l) =>
    matches(l.id + " " + l.finding + " " + getOPD(l.opdId).short, l.status),
  );
  return (
    <>
      <Heading
        module={module}
        actions={
          canAdd && (
            <button
              className="btn primary"
              disabled={noActivity}
              title={noActivity ? "Buat ROK kegiatannya dahulu di Perencanaan" : ""}
              onClick={() => setForm("baru")}
            >
              <Plus size={15} />
              {apip ? "Tambah temuan" : "Tambah paket"}
            </button>
          )
        }
      />
      <div className="five-kpis">
        <KPIs items={counts} />
      </div>
      {warning && (
        <div className="info-banner">
          <ShieldCheck size={20} />
          <div>
            <strong>Pengendalian berbasis prioritas</strong>
            <p>
              Mesin EWS mengevaluasi setiap pembaruan progres dan sekali sehari:
              Peringatan → Berisiko → Kritis → Terlambat (ambang{" "}
              {state.settings.ewsThresholds.join("/")}%, tenggat ≤{" "}
              {state.settings.warningDays} hari). OPD mengisi tindakan
              korektif; Administrator menutup peringatan setelah
              memverifikasinya. Riwayat tetap tersimpan.
            </p>
          </div>
        </div>
      )}
      {warning && <StageDeadlines />}
      {apip && (
        <>
          <div className="rule-grid">
            {[
              ["10", "Hari Kerja", "Rencana Aksi"],
              ["30", "Hari Kalender", "Penyelesaian Administratif"],
              ["60", "Hari Kalender", "Penyelesaian / Penyetoran TGR"],
            ].map(([n, t, s]) => (
              <div className="panel rule-card" key={n}>
                <strong>{n}</strong>
                <span>{t}</span>
                <p>{s}</p>
              </div>
            ))}
          </div>
          <p className="helper">
            Tenggat mengikuti tanggal pada masing-masing temuan. Sisa waktu
            dihitung berdasarkan tanggal hari ini (WITA).
          </p>
        </>
      )}
      {!warning && !apip && (
        <div className="phase-grid">
          {[
            "Pra-Fase",
            "Dokumen Teknis",
            "Eksekusi & Kontrak",
            "Pemantauan dan Evaluasi",
          ].map((s, i) => (
            <div key={s}>
              <span>0{i + 1}</span>
              {s}
            </div>
          ))}
        </div>
      )}
      <Filters
        {...{ query, setQuery, status, setStatus }}
        options={
          apip
            ? ["Open", "Dalam Proses", "Selesai"]
            : warning
              ? [...statuses.filter((s) => s !== "On Track"), "Selesai"]
              : ["On Track", "Warning"]
        }
      />
      <section className="panel">
        <Table
          headers={
            warning
              ? [
                  "Kode / OPD",
                  "Kegiatan / Jenis Deviasi",
                  "Besaran",
                  "Tenggat",
                  "Keterlambatan",
                  "Status",
                  "Penanggung Jawab",
                  "Aksi",
                ]
              : apip
                ? [
                    "Nomor LHP / OPD",
                    "Jenis Temuan",
                    "Tanggal",
                    "Tenggat",
                    "Sisa Waktu",
                    "Status",
                    "Nilai TGR",
                    "Aksi",
                  ]
                : [
                    "Paket / OPD",
                    "Pagu",
                    "Metode",
                    "Tahapan",
                    "Tenggat",
                    "Progres",
                    "Peringatan",
                    "Aksi",
                  ]
          }
        >
          {warning
            ? warnings.map((w) => {
                const a = activity(w.activityId);
                return (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.id}</strong>
                      <small>{getOPD(a.opdId).short}</small>
                    </td>
                    <td>
                      <strong>{a.name}</strong>
                      <small>{warningTypeLabel(w.type)}</small>
                    </td>
                    <td className="negative">
                      {w.deviation ? percent(w.deviation) : "—"}
                    </td>
                    <td>{date(w.deadline)}</td>
                    <td>
                      {Math.max(
                        0,
                        Math.ceil(
                          (new Date(today).getTime() -
                            new Date(w.deadline).getTime()) /
                            86400000,
                        ),
                      )}{" "}
                      hari
                    </td>
                    <td>
                      <Status value={w.resolved ? "Selesai" : w.status} />
                    </td>
                    <td>{w.pic}</td>
                    <td>
                      <button
                        className="text-btn"
                        onClick={() => setDetail(w.id)}
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })
            : apip
              ? findings.map((l) => {
                  const days = Math.ceil(
                    (new Date(l.deadline).getTime() -
                      new Date(today).getTime()) /
                      86400000,
                  );
                  return (
                    <tr key={l.id}>
                      <td>
                        <strong>{l.id}</strong>
                        <small>{getOPD(l.opdId).short}</small>
                      </td>
                      <td>{l.type}</td>
                      <td>{date(l.date)}</td>
                      <td>{date(l.deadline)}</td>
                      <td
                        className={`countdown ${days < 0 ? "late" : days < 10 ? "near" : "safe"}`}
                      >
                        {Math.abs(days)} hari {days < 0 ? "lewat" : "lagi"}
                      </td>
                      <td>
                        <Status value={l.status} />
                      </td>
                      <td>
                        {l.tgr.toLocaleString("id-ID", {
                          style: "currency",
                          currency: "IDR",
                          maximumFractionDigits: 0,
                        })}
                      </td>
                      <td>
                        <button
                          className="text-btn"
                          onClick={() => setDetail(l.id)}
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })
              : packages.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <small>
                        {getOPD(activity(p.activityId).opdId).short} · {p.id}
                      </small>
                    </td>
                    <td>{money(p.budget)}</td>
                    <td>{p.method}</td>
                    <td>
                      {p.stage < 1
                        ? "Pra-Fase"
                        : p.stage < 3
                          ? "Dokumen Teknis"
                          : p.stage < 6
                            ? "Eksekusi & Kontrak"
                            : "Pemantauan dan Evaluasi"}
                      <small>{stages[p.stage]}</small>
                    </td>
                    <td>{date(p.deadline)}</td>
                    <td>
                      {Math.round((p.stage / 7) * 100)}%
                      <Progress value={(p.stage / 7) * 100} />
                    </td>
                    <td>
                      <Status value={p.stage < 6 ? "Warning" : "On Track"} />
                    </td>
                    <td>
                      <button
                        className="text-btn"
                        onClick={() => setDetail(p.id)}
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
          {(warning
            ? !warnings.length
            : apip
              ? !findings.length
              : !packages.length) && (
            <tr>
              <td colSpan={8} className="empty">
                Tidak ada data sesuai filter.
              </td>
            </tr>
          )}
        </Table>
      </section>
      {selectedWarning && (
        <Modal
          title={`Detail Peringatan · ${selectedWarning.id}`}
          wide
          onClose={() => setDetail(null)}
        >
          <h3>{activity(selectedWarning.activityId).name}</h3>
          <Status
            value={
              selectedWarning.resolved ? "Selesai" : selectedWarning.status
            }
          />
          <div className="admin-detail-grid">
            <div>
              <span>Jenis Deviasi</span>
              <strong>{warningTypeLabel(selectedWarning.type)}</strong>
            </div>
            <div>
              <span>Penanggung Jawab</span>
              <strong>{selectedWarning.pic}</strong>
            </div>
            <div>
              <span>Tenggat</span>
              <strong>{date(selectedWarning.deadline)}</strong>
            </div>
            <div>
              <span>Penyebab</span>
              <strong>{selectedWarning.cause}</strong>
            </div>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const action = String(f.get("action"));
              const cause = String(f.get("cause"));
              if (
                !(await setState((s) => ({
                  ...s,
                  warnings: s.warnings.map((w) =>
                    w.id === detail ? { ...w, action, cause } : w,
                  ),
                })))
              )
                return;
              notify("Tindak lanjut berhasil disimpan.");
            }}
          >
            <Field label="Penyebab / Kendala">
              <textarea name="cause" defaultValue={selectedWarning.cause} />
            </Field>
            <Field label="Tindakan Korektif">
              <textarea
                name="action"
                defaultValue={selectedWarning.action}
                required
              />
            </Field>
            {!controller && !selectedWarning.resolved && (
              <p className="helper">
                Peringatan ditutup oleh Administrator setelah tindakan
                korektif diverifikasi.
              </p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  if (
                    !(await setState((s) => ({
                      ...s,
                      warnings: s.warnings.map((w) =>
                        w.id === detail ? { ...w, escalated: true } : w,
                      ),
                    })))
                  )
                    return;
                  notify("Peringatan dieskalasi kepada Administrator.");
                }}
                disabled={selectedWarning.escalated || !editable || saving}
              >
                {selectedWarning.escalated ? "Sudah Dieskalasi" : "Eskalasi"}
              </button>
              <button className="btn primary" disabled={!editable || saving}>
                Simpan Tindak Lanjut
              </button>
              {controller && (
                <button
                  type="button"
                  className="btn"
                  disabled={
                    saving ||
                    (!selectedWarning.resolved && !selectedWarning.action.trim())
                  }
                  title={
                    selectedWarning.action.trim()
                      ? ""
                      : "Simpan tindakan korektif terlebih dahulu"
                  }
                  onClick={async () => {
                    if (
                      !(await setState((s) => ({
                        ...s,
                        warnings: s.warnings.map((w) =>
                          w.id === detail ? { ...w, resolved: !w.resolved } : w,
                        ),
                      })))
                    )
                      return;
                    notify("Status peringatan diperbarui.");
                  }}
                >
                  {selectedWarning.resolved
                    ? "Buka Kembali"
                    : "Verifikasi & Tutup Peringatan"}
                </button>
              )}
            </div>
          </form>
          <h3 className="detail-spacing">Riwayat</h3>
          <div className="timeline">
            {selectedWarning.history.map((h, i) => (
              <div key={i}>
                <small>{date(h.date)}</small>
                <p>{h.text}</p>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {selectedPackage && (
        <Modal
          title={`Detail Paket · ${selectedPackage.id}`}
          onClose={() => setDetail(null)}
          wide
        >
          <h3>{selectedPackage.name}</h3>
          <div className="admin-detail-grid">
            <div>
              <span>Pagu</span>
              <strong>{money(selectedPackage.budget)}</strong>
            </div>
            <div>
              <span>Metode</span>
              <strong>{selectedPackage.method}</strong>
            </div>
            <div>
              <span>Tenggat</span>
              <strong>{date(selectedPackage.deadline)}</strong>
            </div>
            <div>
              <span>OPD</span>
              <strong>
                {getOPD(activity(selectedPackage.activityId).opdId).short}
              </strong>
            </div>
          </div>
          <form
            key={selectedPackage.version}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                !(await setState((s) => ({
                  ...s,
                  procurement: s.procurement.map((p) =>
                    p.id === detail
                      ? {
                          ...p,
                          stage: Number(f.get("stage")),
                          deadline: String(f.get("deadline")),
                        }
                      : p,
                  ),
                })))
              )
                return;
              notify("Tahapan pengadaan berhasil diperbarui.");
            }}
          >
            <Field label="Tahapan Pengadaan">
              <select name="stage" defaultValue={selectedPackage.stage}>
                {stages.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tenggat">
              <input
                type="date"
                name="deadline"
                defaultValue={selectedPackage.deadline}
                required
              />
            </Field>
            <div className="form-actions">
              {canAdd && (
                <button type="button" className="btn" onClick={() => setForm("ubah")}>
                  <Pencil size={15} />
                  Ubah data paket
                </button>
              )}
              <button className="btn primary" disabled={!editable || saving}>
                Simpan Tahapan
              </button>
            </div>
          </form>
        </Modal>
      )}
      {selectedLhp && (
        <Modal
          title={`Detail Temuan · ${selectedLhp.id}`}
          onClose={() => setDetail(null)}
          wide
        >
          <div className="admin-detail-grid">
            <div>
              <span>Perangkat Daerah</span>
              <strong>{getOPD(selectedLhp.opdId).short}</strong>
            </div>
            <div>
              <span>Jenis Temuan</span>
              <strong>{selectedLhp.type}</strong>
            </div>
          </div>
          <EvidenceFiles
            files={selectedLhp.evidence}
            target={{ lhpId: selectedLhp.id }}
          />
          <h3>Temuan Pemeriksaan</h3>
          <p>{selectedLhp.finding}</p>
          <h3 className="detail-spacing">Rekomendasi</h3>
          <p>{selectedLhp.recommendation}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                !(await setState((s) => ({
                  ...s,
                  lhp: s.lhp.map((l) =>
                    l.id === detail
                      ? {
                          ...l,
                          action: String(f.get("action")),
                          status: String(f.get("status")),
                        }
                      : l,
                  ),
                })))
              )
                return;
              notify("Tindak lanjut LHP berhasil disimpan.");
            }}
          >
            <Field label="Rencana Aksi / Tindak Lanjut">
              <textarea
                name="action"
                defaultValue={selectedLhp.action}
                required
              />
            </Field>
            <Field label="Status">
              <select name="status" defaultValue={selectedLhp.status}>
                {["Open", "Dalam Proses", "Selesai"].map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-actions">
              {findingAuthor && (
                <button type="button" className="btn" onClick={() => setForm("ubah")}>
                  <Pencil size={15} />
                  Ubah data temuan
                </button>
              )}
              <button className="btn primary" disabled={!editable || saving}>
                Simpan Tindak Lanjut
              </button>
            </div>
          </form>
        </Modal>
      )}
      {form &&
        (apip ? (
          <FindingForm
            item={form === "ubah" ? selectedLhp : undefined}
            onClose={() => setForm(null)}
          />
        ) : (
          <PackageForm
            item={form === "ubah" ? selectedPackage : undefined}
            onClose={() => setForm(null)}
          />
        ))}
    </>
  );
}
/** BR-03: tahapan yang tenggatnya ≤ batas warning atau terlambat dan belum ditetapkan. */
function StageDeadlines() {
  const { state } = useStore();
  const today = todayWita();
  const year = Number(state.settings.year);
  const { opd } = usePdFilter();
  const opdIds = opd.map((o) => o.id);
  if (!state.stages.length) return null;
  const unit = (id: string | null) =>
    id ? (state.opd.find((o) => o.id === id)?.short ?? id) : "Kabupaten";
  const villages = state.villages.filter((v) => opdIds.includes(v.opdId));
  const due = [String(year), String(year + 1)]
    .flatMap((work) => [
      ...workSlots(state, work, opdIds, today)
        .filter((s) => !s.stage.workspace && s.status !== "Ditetapkan")
        .map((s) => ({
          key: `${s.stage.id}-${s.year}-${s.opdId}`,
          name: s.stage.name,
          cycle: cycleLabel(s.stage, s.year),
          scope: unit(s.opdId),
          deadline: s.deadline,
          status: s.status as string,
          href: "",
        })),
      // Tahapan desa diringkas: satu baris per langkah, bukan per desa.
      ...villageStages(state.stages).flatMap((stage) => {
        const cycle = cycleFor(stage, work);
        const tally = villageTally(state, stage, cycle, villages, today);
        return tally.missing
          ? [
              {
                key: `${stage.id}-${cycle}`,
                name: stage.name,
                cycle: cycleLabel(stage, cycle),
                scope: `${tally.missing} dari ${tally.total} desa`,
                deadline: tally.deadline,
                status: "Belum dilaporkan",
                href: villagesHref(cycle),
              },
            ]
          : [];
      }),
    ])
    .flatMap(({ deadline, ...row }) => {
      const days = deadline ? daysBetween(today, deadline) : null;
      return deadline &&
        days !== null &&
        days <= state.settings.warningDays &&
        days >= -60
        ? [{ ...row, deadline, days }]
        : [];
    })
    .sort((a, b) => a.days - b.days);
  return (
    <section className="panel stage-deadlines">
      <div className="panel-heading">
        <div>
          <h2>
            Tenggat tahapan KSKK{" "}
            <span className="count-pill">{due.length}</span>
          </h2>
          <p>
            Tahapan dengan sisa waktu ≤ {state.settings.warningDays} hari atau
            terlambat (60 hari terakhir) dan belum ditetapkan.
          </p>
        </div>
        <Link className="text-btn" href={calendarHref}>
          Kalender KSKK
          <ChevronRight size={13} />
        </Link>
      </div>
      <Table headers={["Tahapan", "Cakupan", "Tenggat", "Sisa waktu", "Status"]}>
        {due.slice(0, 12).map((s) => (
          <tr key={s.key}>
            <td>
              <strong>{s.name}</strong>
              <small>{s.cycle}</small>
            </td>
            <td>{s.href ? <Link href={s.href}>{s.scope}</Link> : s.scope}</td>
            <td>{date(s.deadline)}</td>
            <td>
              <span className={`countdown ${s.days < 0 ? "late" : "near"}`}>
                {s.days < 0 ? `${-s.days} hari terlambat` : `${s.days} hari lagi`}
              </span>
            </td>
            <td>
              <Status value={s.status} />
            </td>
          </tr>
        ))}
        {!due.length && (
          <tr>
            <td colSpan={5} className="empty">
              Tidak ada tahapan yang mendekati tenggat.
            </td>
          </tr>
        )}
      </Table>
    </section>
  );
}
function Organizations({ module }: { module: string }) {
  const { opd, unit, setUnit } = usePdFilter();
  const { state } = useStore(),
    params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || ""),
    [selected, setSelected] = useState<string | null>(null);
  const ranked = state.opd.slice()
    .sort(
      (a, b) =>
        score(b, state.settings.weights) - score(a, state.settings.weights),
    );
  const isScore = module === "scorecard";
  const orgs = ranked.filter((o) =>
    (!unit || o.id === unit) &&
    (o.name + " " + o.short).toLowerCase().includes(query.toLowerCase()),
  );
  const current = opd.find((o) => o.id === selected);
  const openOrganization = (id: string) => {
    setUnit(id);
    setSelected(id);
  };
  const aspect = aspects;
  const trend = (opdId: string) => {
    const values = state.reports
      .filter((r) => r.opdId === opdId && r.status !== "Draf" && r.value != null)
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((r) => Number(r.value));
    return values.length > 1 ? values.at(-1)! - values.at(-2)! : null;
  };
  return (
    <>
      <Heading module={module} />
      {isScore && (
        <>
          <div className="score-banner">
            <div>
              <span className="eyebrow">{unit ? opd[0]?.short : "INDEKS KINERJA DAERAH"}</span>
              <h2>
                {(
                  opd.reduce(
                    (s, o) => s + score(o, state.settings.weights),
                    0,
                  ) / (opd.length || 1)
                ).toFixed(1)}
                <small>/ 100</small>
              </h2>
              <p>{unit ? "Nilai KSKK" : `Rata-rata nilai KSKK · ${opd.length} perangkat daerah`}</p>
            </div>
            <div className="weight-grid">
              {aspect.map((s, i) => (
                <div key={s}>
                  <b>{state.settings.weights[i]}%</b>
                  <span>{s}</span>
                  <small>{i < 2 ? "ASPEK KELUARAN" : "ASPEK PROSEDURAL"}</small>
                </div>
              ))}
            </div>
          </div>
          <p className="helper">
            Bobot diatur Administrator di Pengaturan. Nilai dihitung dari
            kegiatan tahun anggaran aktif; Capaian Syarat Kecepatan memakai
            ketepatan waktu kegiatan dan Capaian Syarat Ketepatan memakai
            kelengkapan bukti dukung (Pedoman 10.1). Tren membandingkan dua Laporan
            KSKK PD terakhir yang dikirim.
          </p>
        </>
      )}
      <div className="filters">
        <input
          className="input filter-input"
          placeholder="Cari perangkat daerah…"
          aria-label="Cari perangkat daerah"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {isScore && <label>Perangkat Daerah<PdSelect /></label>}
        <span className="muted">{orgs.length} perangkat daerah</span>
      </div>
      {isScore ? (
        <section className="panel">
          <Table
            headers={[
              "Peringkat",
              "OPD",
              "Anggaran",
              "Fisik",
              "Kecepatan",
              "Ketepatan",
              "Nilai KSKK",
              "Status",
              "Tren",
              "",
            ]}
          >
            {orgs.map((o) => {
              const i = ranked.indexOf(o);
              const value = score(o, state.settings.weights);
              return (
                <tr key={o.id}>
                  <td>
                    <span className={"rank rank-" + i}>{i + 1}</span>
                  </td>
                  <td>
                    <strong>{o.short}</strong>
                    <small>{o.head}</small>
                  </td>
                  {o.scores.map((s, i) => (
                    <td key={i}>
                      {percent(s)}
                      <Progress value={s} />
                    </td>
                  ))}
                  <td>
                    <span className="score-number">{value.toFixed(1)}</span>
                  </td>
                  <td>
                    <Status
                      value={
                        value >= 90
                          ? "Sangat Baik"
                          : value >= 75
                            ? "Baik"
                            : value >= 60
                              ? "Perlu Perhatian"
                              : "Perlu Tindakan"
                      }
                    />
                  </td>
                  <td
                    className={
                      (trend(o.id) ?? 0) >= 0 ? "positive" : "negative"
                    }
                  >
                    {trend(o.id) === null
                      ? "—"
                      : `${trend(o.id)! >= 0 ? "+" : ""}${trend(o.id)!.toFixed(1)}`}
                  </td>
                  <td>
                    <button
                      className="text-btn"
                      onClick={() => openOrganization(o.id)}
                    >
                      Rincian
                      <ArrowUpRight size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </Table>
        </section>
      ) : (
        <div className="org-grid">
          {orgs.map((o) => {
            const acts = state.activities.filter((a) => a.opdId === o.id),
              // BR-07: tanpa kegiatan, realisasi ditampilkan "—", bukan NaN.
              real = acts.length
                ? acts.reduce((s, a) => s + a.financial, 0) / acts.length
                : null;
            return (
              <button
                className="panel org-card"
                key={o.id}
                onClick={() => openOrganization(o.id)}
              >
                <div className="card-top">
                  <span className="org-icon">
                    <Building2 size={22} />
                  </span>
                  <ArrowUpRight size={18} />
                </div>
                <h3>{o.short}</h3>
                <p>{o.head}</p>
                <div className="org-budget">
                  <span>Total Anggaran</span>
                  <strong>{money(o.budget)}</strong>
                </div>
                <Progress value={real ?? 0} />
                <small>
                  {real === null
                    ? "Realisasi —"
                    : `Realisasi ${percent(real)} · ${money((o.budget * real) / 100)}`}
                </small>
                <div className="org-stats">
                  {[
                    [new Set(acts.map((a) => a.program)).size, "Program"],
                    [acts.length, "Kegiatan"],
                    [
                      state.warnings.filter(
                        (w) =>
                          acts.some((a) => a.id === w.activityId) &&
                          !w.resolved,
                      ).length,
                      "Peringatan",
                    ],
                    [score(o, state.settings.weights).toFixed(1), "Nilai KSKK"],
                  ].map(([n, s]) => (
                    <div key={s}>
                      <strong>{n}</strong>
                      <span>{s}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
      {current && (
        <Modal
          title={isScore ? `Rincian KSKK · ${current.short}` : current.name}
          onClose={() => setSelected(null)}
          wide
        >
          <p className="muted">{current.head}</p>
          <div className="monev-links">
            <Link className="btn" href={`/monitoring?opd=${encodeURIComponent(current.id)}`}>Monitoring</Link>
            <Link className="btn" href={`/evaluasi?tab=laporan&opd=${encodeURIComponent(current.id)}`}>Evaluasi</Link>
          </div>
          <div className="admin-detail-grid">
            {aspect.map((s, i) => (
              <div key={s}>
                <span>
                  {s} · Bobot {state.settings.weights[i]}%
                </span>
                <strong>{percent(current.scores[i])}</strong>
                <Progress value={current.scores[i]} />
              </div>
            ))}
          </div>
          <h3>
            Nilai KSKK: {score(current, state.settings.weights).toFixed(1)}
          </h3>
          <Table headers={["Kegiatan", "Fisik", "Keuangan", "Status"]}>
            {state.activities
              .filter((a) => a.opdId === current.id)
              .map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{percent(a.physical)}</td>
                  <td>{percent(a.financial)}</td>
                  <td>
                    <Status value={a.status} />
                  </td>
                </tr>
              ))}
          </Table>
        </Modal>
      )}
    </>
  );
}
function Reports() {
  const { opd, unit } = usePdFilter();
  const { getOPD } = useOrganizations();
  const { state, notify } = useStore();
  const [year, setYear] = useState(state.settings.year),
    [quarter, setQuarter] = useState(""),
    [preview, setPreview] = useState<number | null>(null);
  const activities = state.activities.filter(
    (a) =>
      a.year === year &&
      (!unit || a.opdId === unit) &&
      (!quarter ||
        Math.ceil(Number(a.deadline.slice(5, 7)) / 3) === Number(quarter)),
  );
  const activityIds = new Set(activities.map((a) => a.id));
  const reports = [
    {
      title: "Laporan Kinerja",
      description: "Ringkasan capaian dan status seluruh kegiatan.",
      headers: ["Kode", "Kegiatan", "OPD", "Target", "Aktual", "Status"],
      rows: activities.map((a) => [
        a.code,
        a.name,
        getOPD(a.opdId).short,
        percent(a.target),
        percent(a.physical),
        statusLabel(a.status),
      ]),
    },
    {
      title: "Laporan Realisasi",
      description: "Penyerapan anggaran dan realisasi fisik.",
      headers: ["Kode", "Kegiatan", "Pagu", "Fisik", "Keuangan"],
      rows: activities.map((a) => [
        a.code,
        a.name,
        a.budget,
        percent(a.physical),
        percent(a.financial),
      ]),
    },
    {
      title: "Laporan Peringatan Dini",
      description: "Daftar risiko serta perkembangan tindak lanjut.",
      headers: ["Kode", "Kegiatan", "Jenis", "Status", "Tindak Lanjut"],
      rows: state.warnings
        .filter((w) => activityIds.has(w.activityId))
        .map((w) => [
          w.id,
          state.activities.find((a) => a.id === w.activityId)?.name || "",
          warningTypeLabel(w.type),
          w.resolved ? "Selesai" : statusLabel(w.status),
          w.action,
        ]),
    },
    {
      title: "Laporan PBJ",
      description: "Capaian tahapan paket pengadaan barang dan jasa.",
      headers: ["Kode", "Paket", "Pagu", "Metode", "Tahapan"],
      rows: state.procurement
        .filter((p) => activityIds.has(p.activityId))
        .map((p) => [p.id, p.name, p.budget, p.method, stages[p.stage]]),
    },
    {
      title: "Laporan LHP",
      description: "Status temuan dan tindak lanjut pemeriksaan.",
      headers: ["Nomor LHP", "OPD", "Temuan", "Status", "Nilai TGR"],
      rows: state.lhp
        .filter(
          (l) =>
            l.date.slice(0, 4) === year &&
            (!unit || l.opdId === unit) &&
            (!quarter ||
              Math.ceil(Number(l.deadline.slice(5, 7)) / 3) ===
                Number(quarter)),
        )
        .map((l) => [
          l.id,
          getOPD(l.opdId).short,
          l.finding,
          statusLabel(l.status),
          l.tgr,
        ]),
    },
    {
      title: "Laporan Kartu Skor",
      description: "Penilaian keluaran dan kepatuhan setiap OPD.",
      headers: ["OPD", ...aspects, "KSKK"],
      rows: organizationScores(opd, activities)
        .filter((o) => !unit || o.id === unit)
        .map((o) => [
          o.short,
          ...o.scores.map((v) => v.toFixed(2)),
          score(o, state.settings.weights).toFixed(1),
        ]),
    },
    {
      title: "Rekap Laporan KSKK PD",
      description: "Laporan periodik PD beserta hasil evaluasi Pemeriksa Pelaporan.",
      headers: ["Periode", "OPD", "Status", ...aspects, "Nilai", "Kategori", "Rekomendasi"],
      rows: state.reports
        .filter(
          (r) =>
            r.period.startsWith(year) &&
            (!unit || r.opdId === unit) &&
            (!quarter ||
              Math.ceil(Number(r.period.slice(5, 7)) / 3) === Number(quarter)),
        )
        .sort((a, b) => a.period.localeCompare(b.period))
        .map((r) => [
          periodLabel(r.period),
          getOPD(r.opdId).short,
          r.status,
          ...[r.budget, r.physical, r.speed, r.accuracy, r.value].map((v) =>
            v == null ? "—" : Number(v).toFixed(2),
          ),
          r.category ?? "—",
          r.recommendation,
        ]),
    },
    {
      title: "Status Tahapan KSKK",
      description:
        "Kalender tahapan pedoman, tenggat, dan status dokumen. Progres desa diekspor dari Musdes & APBDes.",
      headers: ["Rujukan", "Tahapan", "Cakupan", "Tenggat", "Status", "Terlambat", "Nomor penetapan"],
      rows: slotsFor(
        state,
        year,
        unit ? [unit] : opd.map((o) => o.id),
      )
        .filter((s) => !s.stage.workspace)
        .map((s) => [
          s.stage.reference,
          s.stage.name,
          s.opdId ? getOPD(s.opdId).short : "Kabupaten",
          s.deadline ?? "Sesuai jadwal",
          s.status,
          s.late ? "Ya" : "Tidak",
          s.document?.decreeNumber ?? "",
        ]),
    },
  ];
  const download = (i: number) => {
    exportCSV(
      reports[i].title + "-" + year,
      reports[i].headers,
      reports[i].rows,
    );
    notify("Laporan CSV berhasil diunduh.");
  };
  return (
    <>
      <Heading module="laporan" />
      <div className="filters">
        <label>
          Tahun
          <select
            aria-label="Tahun"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            {[
              ...new Set([
                state.settings.year,
                ...state.activities.map((a) => a.year),
                ...state.lhp.map((l) => l.date.slice(0, 4)),
              ]),
            ]
              .sort()
              .reverse()
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </label>
        <label>
          Periode tenggat
          <select
            aria-label="Periode tenggat"
            value={quarter}
            onChange={(e) => setQuarter(e.target.value)}
          >
            <option value="">Semua Periode</option>
            {[1, 2, 3, 4].map((q) => (
              <option key={q} value={q}>
                Triwulan {q}
              </option>
            ))}
          </select>
        </label>
        <label>
          OPD
          <PdSelect label="OPD" all="Semua OPD" />
        </label>
      </div>
      <div className="report-grid">
        {reports.map((r, i) => (
          <article className="panel report-card" key={r.title}>
            <div className="card-top">
              <span className="report-icon">
                <FileText size={25} />
              </span>
              <span className="report-number">
                {String(i + 1).padStart(2, "0")}
              </span>
            </div>
            <h3>{r.title}</h3>
            <p>{r.description}</p>
            <small>{r.rows.length} baris data sesuai filter</small>
            <div className="report-actions">
              <button className="btn primary" onClick={() => setPreview(i)}>
                <Eye size={15} />
                Pratinjau
              </button>
              <button
                className="icon-btn"
                title="Ekspor Excel (CSV)"
                aria-label={`Ekspor CSV ${r.title}`}
                onClick={() => download(i)}
              >
                <Download size={17} />
              </button>
              <button
                className="icon-btn"
                title="Ekspor PDF"
                aria-label={`Cetak ${r.title}`}
                onClick={() => setPreview(i)}
              >
                <FileText size={17} />
              </button>
            </div>
          </article>
        ))}
      </div>
      <p className="helper">
        Ekspor Excel menghasilkan CSV. Ekspor PDF menggunakan dialog cetak
        peramban → Simpan sebagai PDF. Nilai Kartu Skor dihitung dari kegiatan
        yang sesuai filter periode tenggat. Status Tahapan memakai siklus
        tahun anggaran yang dipilih.
      </p>
      {preview !== null && (
        <Modal
          title={reports[preview].title}
          onClose={() => setPreview(null)}
          wide
        >
          <div className="report-preview">
            <p>
              Tahun {year} · {reports[preview].rows.length} baris data
            </p>
            <Table headers={reports[preview].headers}>
              {reports[preview].rows.map((row, i) => (
                <tr key={i}>
                  {row.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
              {!reports[preview].rows.length && (
                <tr>
                  <td colSpan={reports[preview].headers.length}>
                    Tidak ada data sesuai filter.
                  </td>
                </tr>
              )}
            </Table>
          </div>
          <div className="form-actions">
            <button className="btn" onClick={() => download(preview)}>
              <Download size={15} />
              Ekspor Excel (CSV)
            </button>
            <button className="btn primary" onClick={() => window.print()}>
              Ekspor PDF / Cetak
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Preferences() {
  const { state, setState, session, updateProfile, saving, notify, refresh, run } =
    useStore();
  const admin = isController(session);
  return (
    <>
      <Heading module="pengaturan" />
      <div className="settings-grid">
        <form
          className="panel settings-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateProfile(
              String(new FormData(e.currentTarget).get("name")),
            );
          }}
        >
          <h2>Profil Pengguna</h2>
          <Field label="Nama Pengguna">
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={session?.name}
            />
          </Field>
          <Field label="Peran">
            <input value={roleLabel(session?.role ?? "")} readOnly />
          </Field>
          <p className="helper">Peran dan OPD ditetapkan oleh administrator.</p>
          <button className="btn primary" disabled={saving}>
            Simpan Profil
          </button>
        </form>
        <form
          className="panel settings-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const weights = [0, 1, 2, 3].map((i) =>
              Number(f.get("weight-" + i)),
            );
            const ewsThresholds = [0, 1, 2].map((i) =>
              Number(f.get("threshold-" + i)),
            );
            const warningDays = Number(f.get("warningDays"));
            const criticalDays = Number(f.get("criticalDays"));
            if (weights.reduce((a, b) => a + b, 0) !== 100) {
              notify("Total bobot harus tepat 100%.");
              return;
            }
            if (
              !(
                ewsThresholds[0] > 0 &&
                ewsThresholds[0] < ewsThresholds[1] &&
                ewsThresholds[1] < ewsThresholds[2] &&
                ewsThresholds[2] <= 100
              )
            ) {
              notify("Ambang deviasi harus naik: Peringatan < Berisiko < Kritis ≤ 100.");
              return;
            }
            if (criticalDays >= warningDays) {
              notify("Batas hari Kritis harus lebih kecil dari batas Peringatan.");
              return;
            }
            if (
              await setState((s) => ({
                ...s,
                settings: {
                  ...s.settings,
                  region: String(f.get("region")),
                  year: String(f.get("year")),
                  weights,
                  ewsThresholds,
                  warningDays,
                  criticalDays,
                  reportDueDay: Number(f.get("reportDueDay")),
                  inaugurationDate: String(f.get("inaugurationDate")) || null,
                },
              }))
            )
              notify("Pengaturan berhasil disimpan.");
          }}
        >
          <h2>Identitas Daerah, Bobot KSKK & Parameter EWS</h2>
          <fieldset disabled={!admin || saving} className="backend-fieldset">
            <Field label="Nama Pemerintah Daerah">
              <input
                name="region"
                required
                defaultValue={state.settings.region}
              />
            </Field>
            <Field label="Tahun Anggaran">
              <input
                name="year"
                required
                pattern="[0-9]{4}"
                defaultValue={state.settings.year}
              />
            </Field>
            <Field label="Tanggal Pelantikan Kepala Daerah">
              <input
                type="date"
                name="inaugurationDate"
                defaultValue={state.settings.inaugurationDate ?? ""}
              />
            </Field>
            <p className="helper">
              Acuan tenggat RPJMD (6 bulan) dan Renstra PD. Dokumennya disimpan per
              masa jabatan, menurut tahun pelantikan.
            </p>
            {aspects.map((label, i) => (
              <Field key={label} label={"Bobot " + label + " (%)"}>
                <input
                  type="number"
                  name={"weight-" + i}
                  min="0"
                  max="100"
                  required
                  defaultValue={state.settings.weights[i]}
                />
              </Field>
            ))}
            <h3 className="detail-spacing">Parameter EWS</h3>
            <div className="form-grid">
              {["Peringatan", "Berisiko", "Kritis"].map((label, i) => (
                <Field key={label} label={`Deviasi ${label} jika > (%)`}>
                  <input
                    type="number"
                    name={"threshold-" + i}
                    min="0.1"
                    max="100"
                    step="0.1"
                    required
                    defaultValue={state.settings.ewsThresholds[i]}
                  />
                </Field>
              ))}
              <Field label="Peringatan bila tenggat ≤ (hari)">
                <input
                  type="number"
                  name="warningDays"
                  min="1"
                  max="90"
                  required
                  defaultValue={state.settings.warningDays}
                />
              </Field>
              <Field label="Kritis bila tenggat ≤ (hari)">
                <input
                  type="number"
                  name="criticalDays"
                  min="0"
                  max="89"
                  required
                  defaultValue={state.settings.criticalDays}
                />
              </Field>
              <Field label="Batas kirim Laporan KSKK PD (tanggal)">
                <input
                  type="number"
                  name="reportDueDay"
                  min="1"
                  max="28"
                  required
                  defaultValue={state.settings.reportDueDay}
                />
              </Field>
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void run(
                    () => runDailyEws(true).then(() => undefined),
                    "Mesin EWS selesai mengevaluasi seluruh kegiatan.",
                  )
                }
              >
                <RefreshCw size={14} />
                Jalankan EWS sekarang
              </button>
              <button className="btn primary">Simpan Pengaturan</button>
            </div>
          </fieldset>
          {!admin && (
            <p className="helper">
              Pengaturan daerah, bobot, dan Parameter EWS diubah oleh Administrator.
            </p>
          )}
        </form>
      </div>
      <div className="info-banner">
        <ShieldCheck size={20} />
        <div>
          <strong>Terhubung ke Supabase</strong>
          <p>
            Data disimpan di PostgreSQL. Akses dibatasi berdasarkan peran dan
            OPD Anda.
          </p>
        </div>
        <button
          className="btn"
          disabled={saving}
          onClick={() => void refresh()}
        >
          Muat ulang data
        </button>
      </div>
    </>
  );
}
