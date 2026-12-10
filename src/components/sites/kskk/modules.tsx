"use client";
import { useState, type ReactNode } from "react";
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
import { organizationScores } from "@/lib/supabase/repository";
import { EvidenceFiles } from "./evidence";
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
    "Rencanakan output, anggaran, dan tahapan pelaksanaan kegiatan.",
  ],
  monitoring: [
    "MONITORING & PENGENDALIAN",
    "Monitoring Kegiatan",
    "Pantau progres pelaksanaan dan tindak lanjuti deviasi kegiatan.",
  ],
  pengadaan: [
    "PENGADAAN BARANG & JASA",
    "Pengadaan / PBJ",
    "Kendalikan setiap tahapan pengadaan, dari perencanaan hingga serah terima.",
  ],
  "early-warning": [
    "DETEKSI DINI & TINDAK LANJUT",
    "Early Warning Center",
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
    "KSKK Scorecard",
    "Pandangan menyeluruh atas capaian output dan kepatuhan prosedural.",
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
export function ModulePage({ module }: { module: string }) {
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
  unit,
  setUnit,
  status,
  setStatus,
  month,
  setMonth,
  options = statuses,
}: {
  query: string;
  setQuery: (v: string) => void;
  unit: string;
  setUnit: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  month?: string;
  setMonth?: (v: string) => void;
  options?: string[];
}) {
  const { opd } = useOrganizations();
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
        <select
          aria-label="OPD"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          <option value="">Semua OPD</option>
          {opd.map((o) => (
            <option key={o.id} value={o.id}>
              {o.short}
            </option>
          ))}
        </select>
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
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {setMonth && (
        <label>
          Bulan deadline
          <select
            aria-label="Bulan deadline"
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
  const editable =
    session?.role !== "Pimpinan Daerah" && session?.role !== "Inspektorat/APIP";
  const params = useSearchParams();
  const planning = module === "perencanaan";
  const [query, setQuery] = useState(params.get("q") || ""),
    [unit, setUnit] = useState(""),
    [status, setStatus] = useState(""),
    [month, setMonth] = useState(""),
    [page, setPage] = useState(1),
    [detail, setDetail] = useState<string | null>(null),
    [adding, setAdding] = useState(false);
  const filtered = state.activities.filter(
    (a) =>
      (!unit || a.opdId === unit) &&
      (!status || a.status === status) &&
      (!month || a.deadline.slice(5, 7) === month) &&
      (a.name + " " + a.code + " " + getOPD(a.opdId).short)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * 10, current * 10);
  const selected = state.activities.find((a) => a.id === detail);
  return (
    <>
      <Heading
        module={module}
        actions={
          planning &&
          editable && (
            <button className="btn primary" onClick={() => setAdding(true)}>
              <Plus size={15} />
              Tambah ROK
            </button>
          )
        }
      />
      {planning && (
        <KPIs
          items={[
            ["Jumlah ROK", state.activities.length],
            [
              "ROK Aktif",
              state.activities.filter((a) => a.physical < 100).length,
            ],
            [
              "Selesai",
              state.activities.filter((a) => a.physical >= 100).length,
            ],
            [
              "Bermasalah",
              state.activities.filter((a) => a.status !== "On Track").length,
            ],
          ]}
        />
      )}
      <Filters
        {...{ query, unit, status, month }}
        setQuery={(v) => {
          setQuery(v);
          setPage(1);
        }}
        setUnit={(v) => {
          setUnit(v);
          setPage(1);
        }}
        setStatus={(v) => {
          setStatus(v);
          setPage(1);
        }}
        setMonth={(v) => {
          setMonth(v);
          setPage(1);
        }}
      />
      <section className="panel">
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
                  "Progress",
                  "Status",
                  "Aksi",
                ]
              : [
                  "Kegiatan / OPD",
                  "PIC",
                  "Target",
                  "Aktual",
                  "Keuangan",
                  "Deviasi",
                  "Deadline",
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
                  <td>
                    <strong>{a.name}</strong>
                    <small>{a.program}</small>
                  </td>
                  <td>{money(a.budget)}</td>
                  <td>{date(a.start)}</td>
                  <td>{date(a.deadline)}</td>
                  <td>
                    {percent(a.physical)}
                    <Progress value={a.physical} />
                  </td>
                </>
              ) : (
                <>
                  <td>
                    <strong>{a.name}</strong>
                    <small>{getOPD(a.opdId).short}</small>
                  </td>
                  <td>{a.pic}</td>
                  <td>{percent(a.target)}</td>
                  <td>
                    {percent(a.physical)}
                    <Progress value={a.physical} />
                  </td>
                  <td>{percent(a.financial)}</td>
                  <td
                    className={a.physical < a.target ? "negative" : "positive"}
                  >
                    {percent(a.physical - a.target)}
                  </td>
                  <td>{date(a.deadline)}</td>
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
  const { opd, getOPD } = useOrganizations();
  const { state, setState, notify, saving } = useStore();
  return (
    <Modal
      title={activity ? "Edit ROK" : "Tambah Rencana Operasional Kegiatan"}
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
          <Field label="PIC / Penanggung Jawab">
            <input name="pic" defaultValue={activity?.pic} />
          </Field>
          <Field label="Target Output">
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
  const editable =
    session?.role !== "Pimpinan Daerah" && session?.role !== "Inspektorat/APIP";
  const [tab, setTab] = useState("Ringkasan"),
    [edit, setEdit] = useState(false);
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
          "Milestone",
          "Update Progres",
          "Evidence",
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
              ["Target Output", a.output],
              ["PIC", a.pic],
              ["Mulai", date(a.start)],
              ["Deadline", date(a.deadline)],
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
          <div className="form-actions">
            <button
              className="btn"
              disabled={!editable || saving}
              onClick={() => setEdit(true)}
            >
              <Pencil size={15} />
              Edit ROK
            </button>
          </div>
        </>
      )}
      {tab === "Milestone" && (
        <Table headers={["Milestone", "Deadline", "Bobot", "Target", "Aktual"]}>
          {state.milestones
            .filter((m) => m.activityId === a.id)
            .map((m) => (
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
              </tr>
            ))}
        </Table>
      )}
      {tab === "Update Progres" && (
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
      {tab === "Evidence" && (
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
const stages = [
  "RUP",
  "KAK",
  "HPS",
  "Tender",
  "Kontrak",
  "Mobilisasi",
  "Pelaksanaan",
  "Serah Terima",
];
function ControlModule({ module }: { module: string }) {
  const { getOPD } = useOrganizations();
  const { state, setState, notify, session, saving } = useStore();
  const editable =
    session?.role !== "Pimpinan Daerah" &&
    (session?.role !== "Inspektorat/APIP" || module === "apip");
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Makassar",
  });
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || ""),
    [unit, setUnit] = useState(""),
    [status, setStatus] = useState(""),
    [detail, setDetail] = useState<string | null>(null);
  const warning = module === "early-warning",
    apip = module === "apip";
  const selectedWarning = state.warnings.find((x) => x.id === detail),
    selectedPackage = state.procurement.find((x) => x.id === detail),
    selectedLhp = state.lhp.find((x) => x.id === detail);
  const active = state.warnings.filter((w) => !w.resolved);
  const counts = warning
    ? [
        ["Total Warning Aktif", active.length],
        ...["Warning", "At Risk", "Critical", "Overdue"].map((s) => [
          s,
          active.filter((w) => w.status === s).length,
        ]),
      ]
    : apip
      ? [
          ["Total Temuan", state.lhp.length],
          ["Open", state.lhp.filter((l) => l.status === "Open").length],
          [
            "Dalam Proses",
            state.lhp.filter((l) => l.status === "Dalam Proses").length,
          ],
          ["Selesai", state.lhp.filter((l) => l.status === "Selesai").length],
          [
            "Overdue",
            state.lhp.filter(
              (l) => l.status !== "Selesai" && l.deadline < today,
            ).length,
          ],
        ]
      : [
          ["Total Paket", state.procurement.length],
          ["Belum Tender", state.procurement.filter((p) => p.stage < 3).length],
          ["Proses", state.procurement.filter((p) => p.stage === 3).length],
          ["Kontrak", state.procurement.filter((p) => p.stage >= 4).length],
          [
            "Terlambat",
            state.procurement.filter((p) => p.stage < 7 && p.deadline < today)
              .length,
          ],
        ];
  const activity = (id: string) =>
    state.activities.find((a) => a.id === id) ?? {
      name: "Kegiatan tidak tersedia",
      opdId: "",
      id,
    };
  const matches = (text: string, opdId: string, s: string) =>
    text.toLowerCase().includes(query.toLowerCase()) &&
    (!unit || opdId === unit) &&
    (!status || s === status);
  const warnings = state.warnings.filter((w) =>
    matches(
      w.id + " " + w.type + " " + activity(w.activityId).name,
      activity(w.activityId).opdId,
      w.resolved ? "Selesai" : w.status,
    ),
  );
  const packages = state.procurement.filter((p) =>
    matches(
      p.id + " " + p.name,
      activity(p.activityId).opdId,
      p.stage < 6 ? "Warning" : "On Track",
    ),
  );
  const findings = state.lhp.filter((l) =>
    matches(
      l.id + " " + l.finding + " " + getOPD(l.opdId).short,
      l.opdId,
      l.status,
    ),
  );
  return (
    <>
      <Heading module={module} />
      <div className="five-kpis">
        <KPIs items={counts} />
      </div>
      {warning && (
        <div className="info-banner">
          <ShieldCheck size={20} />
          <div>
            <strong>Pengendalian berbasis prioritas</strong>
            <p>
              Peringatan yang ditutup tetap tercatat di riwayat. Penyelesaian
              warning tidak otomatis mengubah realisasi kegiatan.
            </p>
          </div>
        </div>
      )}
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
            Tenggat mengikuti tanggal pada masing-masing temuan. Countdown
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
            "Monitoring dan Evaluasi",
          ].map((s, i) => (
            <div key={s}>
              <span>0{i + 1}</span>
              {s}
            </div>
          ))}
        </div>
      )}
      <Filters
        {...{ query, setQuery, unit, setUnit, status, setStatus }}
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
                  "Deadline",
                  "Keterlambatan",
                  "Status",
                  "PIC",
                  "Aksi",
                ]
              : apip
                ? [
                    "Nomor LHP / OPD",
                    "Jenis Temuan",
                    "Tanggal",
                    "Deadline",
                    "Countdown",
                    "Status",
                    "Nilai TGR",
                    "Aksi",
                  ]
                : [
                    "Paket / OPD",
                    "Pagu",
                    "Metode",
                    "Tahapan",
                    "Deadline",
                    "Progress",
                    "Warning",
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
                      <small>{w.type}</small>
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
                            : "Monitoring dan Evaluasi"}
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
          title={`Detail Warning · ${selectedWarning.id}`}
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
              <strong>{selectedWarning.type}</strong>
            </div>
            <div>
              <span>PIC</span>
              <strong>{selectedWarning.pic}</strong>
            </div>
            <div>
              <span>Deadline</span>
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
              const action = String(
                new FormData(e.currentTarget).get("action"),
              );
              if (
                !(await setState((s) => ({
                  ...s,
                  warnings: s.warnings.map((w) =>
                    w.id === detail ? { ...w, action } : w,
                  ),
                })))
              )
                return;
              notify("Tindak lanjut berhasil disimpan.");
            }}
          >
            <Field label="Tindakan Korektif">
              <textarea
                name="action"
                defaultValue={selectedWarning.action}
                required
              />
            </Field>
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
                  notify("Warning dieskalasi kepada Tim Pengendali.");
                }}
                disabled={selectedWarning.escalated || !editable || saving}
              >
                {selectedWarning.escalated ? "Sudah Dieskalasi" : "Eskalasi"}
              </button>
              <button className="btn primary" disabled={!editable || saving}>
                Simpan Tindak Lanjut
              </button>
              <button
                type="button"
                className="btn"
                disabled={!editable || saving}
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
                  notify("Status warning diperbarui.");
                }}
              >
                {selectedWarning.resolved ? "Buka Kembali" : "Tandai Selesai"}
              </button>
            </div>
          </form>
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
              <span>Deadline</span>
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
            <Field label="Deadline">
              <input
                type="date"
                name="deadline"
                defaultValue={selectedPackage.deadline}
                required
              />
            </Field>
            <div className="form-actions">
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
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <div className="form-actions">
              <button className="btn primary" disabled={!editable || saving}>
                Simpan Tindak Lanjut
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
function Organizations({ module }: { module: string }) {
  const { opd } = useOrganizations();
  const { state } = useStore(),
    params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || ""),
    [selected, setSelected] = useState<string | null>(null);
  const orgs = opd
    .filter((o) =>
      (o.name + " " + o.short).toLowerCase().includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        score(b, state.settings.weights) - score(a, state.settings.weights),
    );
  const isScore = module === "scorecard",
    current = opd.find((o) => o.id === selected);
  const aspect = [
    "Realisasi Anggaran",
    "Realisasi Fisik",
    "Ketepatan Waktu",
    "Kepatuhan Evidence",
  ];
  return (
    <>
      <Heading module={module} />
      {isScore && (
        <>
          <div className="score-banner">
            <div>
              <span className="eyebrow">INDEKS KINERJA DAERAH</span>
              <h2>
                {(
                  opd.reduce(
                    (s, o) => s + score(o, state.settings.weights),
                    0,
                  ) / (opd.length || 1)
                ).toFixed(1)}
                <small>/ 100</small>
              </h2>
              <p>Rata-rata nilai KSKK · 8 perangkat daerah</p>
            </div>
            <div className="weight-grid">
              {aspect.map((s, i) => (
                <div key={s}>
                  <b>{state.settings.weights[i]}%</b>
                  <span>{s}</span>
                  <small>{i < 2 ? "ASPEK OUTPUT" : "ASPEK PROSEDURAL"}</small>
                </div>
              ))}
            </div>
          </div>
          <p className="helper">
            Bobot bersifat simulasi dan dapat dikonfigurasi sesuai kebijakan Tim
            Pengendali KSKK. Nilai aspek dan tren di halaman ini adalah dataset
            simulasi penilaian tersendiri.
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
        <span className="muted">{orgs.length} perangkat daerah</span>
      </div>
      {isScore ? (
        <section className="panel">
          <Table
            headers={[
              "Rank",
              "OPD",
              "Anggaran",
              "Fisik",
              "Waktu",
              "Evidence",
              "Nilai KSKK",
              "Status",
              "Trend",
              "",
            ]}
          >
            {orgs.map((o, i) => {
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
                      {s}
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
                  <td className="positive">+3</td>
                  <td>
                    <button
                      className="text-btn"
                      onClick={() => setSelected(o.id)}
                    >
                      Breakdown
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
              real = acts.reduce((s, a) => s + a.financial, 0) / acts.length;
            return (
              <button
                className="panel org-card"
                key={o.id}
                onClick={() => setSelected(o.id)}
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
                <Progress value={real} />
                <small>
                  Realisasi {percent(real)} · {money((o.budget * real) / 100)}
                </small>
                <div className="org-stats">
                  {[
                    [1, "Program"],
                    [acts.length, "Kegiatan"],
                    [
                      state.warnings.filter(
                        (w) =>
                          acts.some((a) => a.id === w.activityId) &&
                          !w.resolved,
                      ).length,
                      "Warning",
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
          title={isScore ? `Breakdown KSKK · ${current.short}` : current.name}
          onClose={() => setSelected(null)}
          wide
        >
          <p className="muted">{current.head}</p>
          <div className="admin-detail-grid">
            {aspect.map((s, i) => (
              <div key={s}>
                <span>
                  {s} · Bobot {state.settings.weights[i]}%
                </span>
                <strong>{current.scores[i]} / 100</strong>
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
  const { opd, getOPD } = useOrganizations();
  const { state, notify } = useStore();
  const [year, setYear] = useState(state.settings.year),
    [quarter, setQuarter] = useState(""),
    [unit, setUnit] = useState(""),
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
        a.status,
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
      title: "Laporan Early Warning",
      description: "Daftar risiko serta perkembangan tindak lanjut.",
      headers: ["Kode", "Kegiatan", "Jenis", "Status", "Tindak Lanjut"],
      rows: state.warnings
        .filter((w) => activityIds.has(w.activityId))
        .map((w) => [
          w.id,
          state.activities.find((a) => a.id === w.activityId)?.name || "",
          w.type,
          w.resolved ? "Selesai" : w.status,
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
        .map((l) => [l.id, getOPD(l.opdId).short, l.finding, l.status, l.tgr]),
    },
    {
      title: "Laporan Scorecard",
      description: "Penilaian output dan kepatuhan setiap OPD.",
      headers: ["OPD", "Anggaran", "Fisik", "Waktu", "Evidence", "KSKK"],
      rows: organizationScores(opd, activities)
        .filter((o) => !unit || o.id === unit)
        .map((o) => [
          o.short,
          ...o.scores,
          score(o, state.settings.weights).toFixed(1),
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
          Periode deadline
          <select
            aria-label="Periode deadline"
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
          <select
            aria-label="OPD"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          >
            <option value="">Semua OPD</option>
            {opd.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="report-grid">
        {reports.map((r, i) => (
          <article className="panel report-card" key={r.title}>
            <div className="card-top">
              <span className="report-icon">
                <FileText size={25} />
              </span>
              <span className="report-number">0{i + 1}</span>
            </div>
            <h3>{r.title}</h3>
            <p>{r.description}</p>
            <small>{r.rows.length} baris data sesuai filter</small>
            <div className="report-actions">
              <button className="btn primary" onClick={() => setPreview(i)}>
                <Eye size={15} />
                Preview
              </button>
              <button
                className="icon-btn"
                title="Export Excel (CSV)"
                aria-label={`Export CSV ${r.title}`}
                onClick={() => download(i)}
              >
                <Download size={17} />
              </button>
              <button
                className="icon-btn"
                title="Export PDF"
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
        Export Excel menghasilkan CSV. Export PDF menggunakan dialog cetak
        browser → Simpan sebagai PDF. Nilai Scorecard dihitung dari kegiatan
        yang sesuai filter periode deadline.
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
              Export Excel (CSV)
            </button>
            <button className="btn primary" onClick={() => window.print()}>
              Export PDF / Cetak
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Preferences() {
  const { state, setState, session, updateProfile, saving, notify, refresh } =
    useStore();
  const admin = session?.role === "Admin KSKK";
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
          <Field label="Role">
            <input value={session?.role ?? ""} readOnly />
          </Field>
          <p className="helper">Role dan OPD ditetapkan oleh administrator.</p>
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
            if (weights.reduce((a, b) => a + b, 0) !== 100) {
              notify("Total bobot harus tepat 100%.");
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
                },
              }))
            )
              notify("Pengaturan berhasil disimpan.");
          }}
        >
          <h2>Identitas Daerah & Bobot KSKK</h2>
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
            {[
              "Realisasi Anggaran",
              "Realisasi Fisik",
              "Ketepatan Waktu",
              "Kepatuhan Evidence",
            ].map((label, i) => (
              <Field key={label} label={label + " (%)"}>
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
            <button className="btn primary">Simpan Pengaturan</button>
          </fieldset>
          {!admin && (
            <p className="helper">
              Pengaturan daerah hanya dapat diubah Admin KSKK.
            </p>
          )}
        </form>
      </div>
      <div className="info-banner">
        <ShieldCheck size={20} />
        <div>
          <strong>Terhubung ke Supabase</strong>
          <p>
            Data disimpan di PostgreSQL. Akses dibatasi berdasarkan role dan OPD
            Anda.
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
