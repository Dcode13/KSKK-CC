"use client";
import { PdSelect, usePdFilter } from "./pd-filter";
import { useState, type FormEvent as ReactFormEvent } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Award, ChevronRight, Gavel, Plus, Send } from "lucide-react";
import { useStore, date, percent } from "./store";
import { reviewerDimension } from "./menu";
import { EvidenceFiles } from "./evidence";
import { History } from "./workflow";
import { Field, KPIs, Modal, PageHeader, Status, Table } from "./shared";
import {
  categoryFor,
  hasStageRole,
  isController,
  monthNames,
  periodLabel,
  previousPeriod,
  reportDueDate,
  reportIndicators,
  workSlots,
  todayWita,
  type Indicators,
} from "@/lib/kskk/workflow";
import type {
  KskkDecision,
  KskkReport,
  Organization,
  ReportCategory,
} from "@/lib/supabase/types";

const tabs = [
  ["laporan", "Laporan KSKK PD"],
  ["peringkat", "Evaluasi & Peringkat"],
  ["keputusan", "Penghargaan & Sanksi"],
  ["tren", "Tren KSKK"],
  ["rekap", "Rekap Instrumen Monev"],
] as const;
// Rekapnya membawa isi 173 langkah instrumen, sehingga dimuat hanya saat tab-nya dibuka.
const InstrumentRecap = dynamic(() => import("./recap"), {
  loading: () => <p className="muted">Memuat rekap instrumen…</p>,
});
const categories: ReportCategory[] = ["Sesuai Rencana", "Perlu Perhatian", "Deviasi"];
const show = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(Number(n)) ? "—" : percent(Number(n));
const showValue = (n: number | null | undefined) =>
  n === null || n === undefined
    ? "—"
    : Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 });
/** Nilai tombol yang mengirim form, untuk form dengan beberapa tindakan. */
const intentOf = (e: ReactFormEvent<HTMLFormElement>) =>
  ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)
    ?.value;
export const aspects = [
  "Realisasi Anggaran",
  "Realisasi Fisik",
  "Capaian Syarat Kecepatan",
  "Capaian Syarat Ketepatan",
];
export const aspectNotes = [
  "Rata-rata realisasi keuangan tertimbang pagu",
  "Rata-rata realisasi fisik kegiatan",
  "Kegiatan selesai atau belum melewati tenggat",
  "Kegiatan dengan bukti dukung",
];

export function EvaluationPage() {
  const { state, session } = useStore();
  const dimension = reviewerDimension(session?.role);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = tabs.some(([id]) => id === params.get("tab"))
    ? params.get("tab")!
    : "laporan";
  // Evaluasi hanya untuk tahun anggaran aktif: periode bawaan adalah bulan lalu, dibatasi ke
  // Januari–Desember tahun aktif. Periode dari tautan (mis. laporan Desember tahun lalu yang
  // ditagih kotak masuk pada Januari) tetap dibuka.
  const active = state.settings.year;
  const fallback = previousPeriod();
  const [period, setPeriod] = useState(
    params.get("period") ??
      (fallback > `${active}-12`
        ? `${active}-12`
        : fallback < `${active}-01`
          ? `${active}-01`
          : fallback),
  );
  const year = period.slice(0, 4);
  const years = [...new Set([active, year, ...state.reports.map((r) => r.period.slice(0, 4))])].sort();
  return (
    <>
      {dimension ? (
        <PageHeader
          eyebrow={`INSTRUMEN MONEV · DIMENSI ${dimension.no}`}
          description={tab === "rekap" ? "Pilih unit untuk memeriksa bukti dan menetapkan nilai." : dimension.title}
          title={tab === "rekap" ? `Penilaian · ${dimension.title}` : tabs.find(([id]) => id === tab)![1]}
        />
      ) : (
        <>
          <PageHeader
            eyebrow="EVALUASI & AKUNTABILITAS · PEDOMAN 10.1"
            title="Evaluasi KSKK, Penghargaan & Sanksi"
            description="Kepala PD mengirim Laporan KSKK PD, Pemeriksa Pelaporan mengevaluasi, dan Bupati menetapkan penghargaan atau sanksi dengan Keputusan Bupati."
          />
          <div className="tabs" role="tablist">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? "active" : ""}
                onClick={() =>
                  router.replace(`${pathname}?tab=${id}&period=${period}`, {
                    scroll: false,
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {tab === "keputusan" && (
        <div className="filters">
          <label>Perangkat Daerah<PdSelect /></label>
        </div>
      )}
      {tab !== "keputusan" && tab !== "rekap" && (
        <div className="filters">
          <label>
            Tahun
            <select
              aria-label="Tahun"
              value={year}
              onChange={(e) => setPeriod(`${e.target.value}-${period.slice(5)}`)}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          {tab !== "tren" && (
            <label>
              Periode
              <select
                aria-label="Periode"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                {monthNames.map((m, i) => {
                  const value = `${year}-${String(i + 1).padStart(2, "0")}`;
                  return (
                    <option key={value} value={value}>
                      {m} {year}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
          <label>Perangkat Daerah<PdSelect /></label>
          <span className="muted">
            Batas kirim: tanggal {state.settings.reportDueDay} bulan berikutnya
          </span>
        </div>
      )}
      {tab === "laporan" && <Reports period={period} />}
      {tab === "peringkat" && <Ranking period={period} />}
      {tab === "keputusan" && <Decisions />}
      {tab === "tren" && <Trend year={year} />}
      {tab === "rekap" && <InstrumentRecap />}
    </>
  );
}

function IndicatorGrid({ values, live }: { values: Indicators; live: boolean }) {
  const list = [values.budget, values.physical, values.speed, values.accuracy];
  return (
    <>
      <div className="admin-detail-grid indicator-grid">
        {aspects.map((a, i) => (
          <div key={a}>
            <span>{a}</span>
            <strong>{show(list[i])}</strong>
            <small className="muted">{aspectNotes[i]}</small>
          </div>
        ))}
        <div>
          <span>Nilai KSKK</span>
          <strong>{showValue(values.value)}</strong>
          <small className="muted">
            {values.activities} kegiatan ·{" "}
            {live ? "dihitung langsung (belum dikirim)" : "tersimpan saat dikirim"}
          </small>
        </div>
      </div>
    </>
  );
}

function Reports({ period }: { period: string }) {
  const { state, session, setState, notify, saving } = useStore();
  const params = useSearchParams();
  const [open, setOpen] = useState<string | null>(() =>
    state.reports.find((r) => r.id === params.get("report") && r.period === period)?.opdId ?? null,
  );
  const today = todayWita();
  const { opd: units, setUnit } = usePdFilter();
  const openReport = (id: string) => {
    setUnit(id);
    setOpen(id);
  };
  const rows = units.map((opd) => {
    const report = state.reports.find(
      (r) => r.opdId === opd.id && r.period === period,
    );
    return { opd, report, values: reportIndicators(state, opd, report) };
  });
  const due = reportDueDate(period, state.settings.reportDueDay);
  const selected = rows.find((r) => r.opd.id === open);
  return (
    <>
      <KPIs
        items={[
          ["Perangkat daerah", rows.length, periodLabel(period)],
          [
            "Dikirim",
            rows.filter((r) => r.report && r.report.status !== "Draf").length,
          ],
          [
            "Dievaluasi",
            rows.filter((r) => r.report?.status === "Dievaluasi").length,
          ],
          [
            "Belum dikirim",
            rows.filter((r) => !r.report || r.report.status === "Draf").length,
            due < today ? `Batas ${date(due)} terlewati` : `Batas ${date(due)}`,
          ],
        ]}
      />
      <section className="panel record-cards report-list">
        <Table
          headers={[
            "Perangkat Daerah",
            "Status",
            "Anggaran",
            "Fisik",
            "Kecepatan",
            "Ketepatan",
            "Nilai KSKK",
            "Kategori",
            "Aksi",
          ]}
        >
          {rows.map(({ opd, report, values }) => {
            const sent = report?.submittedAt?.slice(0, 10);
            return (
              <tr key={opd.id}>
                <td>
                  <strong>{opd.short}</strong>
                  <small>
                    {sent
                      ? `Dikirim ${date(sent)}${sent > (report?.dueDate ?? due) ? " · terlambat" : ""}`
                      : due < today
                        ? "Belum dikirim · lewat batas"
                        : "Belum dikirim"}
                  </small>
                </td>
                <td>
                  <Status value={report?.status ?? "Belum disusun"} />
                </td>
                <td data-label="Anggaran">{show(values.budget)}</td>
                <td data-label="Fisik">{show(values.physical)}</td>
                <td data-label="Kecepatan">{show(values.speed)}</td>
                <td data-label="Ketepatan">{show(values.accuracy)}</td>
                <td data-label="Nilai KSKK">
                  <span className="score-number">{showValue(values.value)}</span>
                  {report?.status !== "Dikirim" &&
                    report?.status !== "Dievaluasi" && <small>berjalan</small>}
                </td>
                <td data-label="Kategori">{report?.category ? <Status value={report.category} /> : "—"}</td>
                <td>
                  {report ? (
                    <button className="text-btn" onClick={() => openReport(opd.id)}>
                      Buka
                      <ChevronRight size={13} />
                    </button>
                  ) : hasStageRole(session, "OPD", opd.id) ? (
                    <button
                      className="text-btn"
                      disabled={saving}
                      onClick={async () => {
                        const draft: KskkReport = {
                          id: crypto.randomUUID(),
                          opdId: opd.id,
                          period,
                          status: "Draf",
                          note: "",
                          category: null,
                          recommendation: "",
                          history: [],
                          evidence: [],
                        };
                        if (
                          await setState((s) => ({
                            ...s,
                            reports: [...s.reports, draft],
                          }))
                        ) {
                          notify("Draf Laporan KSKK PD dibuat.");
                          openReport(opd.id);
                        }
                      }}
                    >
                      <Plus size={13} />
                      Susun laporan
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      </section>
      <p className="helper">
        Indikator diambil dari data kegiatan saat Kepala PD mengirim laporan dan
        tidak dapat diubah setelahnya. Capaian Syarat Kecepatan memakai
        ketepatan waktu kegiatan; Capaian Syarat Ketepatan memakai kelengkapan
        bukti dukung sampai definisi resmi ditetapkan Pemeriksa Pelaporan.
      </p>
      {selected?.report && (
        <ReportModal
          opd={selected.opd}
          report={selected.report}
          values={selected.values}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function ReportModal({
  opd,
  report,
  values,
  onClose,
}: {
  opd: Organization;
  report: KskkReport;
  values: Indicators;
  onClose: () => void;
}) {
  const { session, setState, notify, saving } = useStore();
  const author = hasStageRole(session, "OPD", opd.id);
  const head = hasStageRole(session, "KEPALA_OPD", opd.id);
  const controller = hasStageRole(session, "D09", null);
  const save = (patch: Partial<KskkReport>, message: string) =>
    setState((s) => ({
      ...s,
      reports: s.reports.map((r) => (r.id === report.id ? { ...r, ...patch } : r)),
    })).then((ok) => {
      if (ok) notify(message);
      return ok;
    });
  return (
    <Modal
      title={`Laporan KSKK PD · ${opd.short} · ${periodLabel(report.period)}`}
      onClose={onClose}
      wide
    >
      <div className="document-status">
        <Status value={report.status} />
        {report.dueDate && (
          <span className="muted">Batas kirim {date(report.dueDate)}</span>
        )}
        {report.category && <Status value={report.category} />}
      </div>
      <IndicatorGrid values={values} live={report.status === "Draf"} />
      {report.recommendation && (
        <div className="info-banner">
          <div>
            <strong>
              {report.status === "Draf"
                ? "Dikembalikan Pemeriksa Pelaporan"
                : "Rekomendasi Pemeriksa Pelaporan"}
            </strong>
            <p>{report.recommendation}</p>
          </div>
        </div>
      )}
      {report.status === "Draf" && author ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await save(
              { note: String(new FormData(e.currentTarget).get("note")) },
              "Catatan laporan disimpan.",
            );
          }}
        >
          <Field label="Kendala dan tindak lanjut PD">
            <textarea name="note" maxLength={4000} defaultValue={report.note} />
          </Field>
          <div className="form-actions">
            <button
              type="button"
              className="btn"
              disabled={saving || report.evidence.length > 0}
              onClick={async () => {
                if (
                  await setState((s) => ({
                    ...s,
                    reports: s.reports.filter((r) => r.id !== report.id),
                  }))
                ) {
                  notify("Draf laporan dihapus.");
                  onClose();
                }
              }}
            >
              Hapus draf
            </button>
            <button className="btn" disabled={saving}>
              Simpan catatan
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={saving || !head}
              title={head ? "" : "Laporan dikirim oleh Kepala PD"}
              onClick={() =>
                void save({ status: "Dikirim" }, "Laporan dikirim ke Pemeriksa Pelaporan.")
              }
            >
              <Send size={15} />
              Kirim ke Pemeriksa Pelaporan
            </button>
          </div>
          {!head && (
            <p className="helper">
              Operator menyiapkan draf; Kepala PD mengirim laporan.
            </p>
          )}
        </form>
      ) : (
        report.note && (
          <div className="admin-detail-box">
            <span>Kendala dan tindak lanjut PD</span>
            <p>{report.note}</p>
          </div>
        )
      )}
      <h3 className="detail-spacing">Salinan digital laporan</h3>
      <EvidenceFiles
        files={report.evidence}
        target={{ reportId: report.id }}
        editable={report.status === "Draf" && author}
        hint="Laporan bertanda tangan Kepala PD · PDF atau gambar · maks. 10 MB"
      />
      {report.status === "Dikirim" && controller && (
        <form
          className="transition-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const recommendation = String(f.get("recommendation"));
            const returning = intentOf(e) === "return";
            if (returning && !recommendation.trim()) {
              notify("Tuliskan alasan pengembalian laporan.");
              return;
            }
            const ok = returning
              ? await save(
                  { status: "Draf", recommendation },
                  "Laporan dikembalikan ke perangkat daerah.",
                )
              : await save(
                  {
                    status: "Dievaluasi",
                    category: String(f.get("category")) as ReportCategory,
                    recommendation,
                  },
                  "Evaluasi laporan disimpan.",
                );
            if (ok) onClose();
          }}
        >
          <h3>Evaluasi Pemeriksa Pelaporan</h3>
          <Field label="Kategori">
            <select
              name="category"
              defaultValue={values.value === null ? "Deviasi" : categoryFor(values.value)}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Rekomendasi (wajib bila laporan dikembalikan)">
            <textarea name="recommendation" maxLength={4000} />
          </Field>
          <div className="form-actions">
            <button className="btn orange" disabled={saving} value="return">
              Kembalikan ke PD
            </button>
            <button className="btn primary" disabled={saving} value="evaluate">
              Simpan evaluasi
            </button>
          </div>
        </form>
      )}
      <h3 className="detail-spacing">Riwayat</h3>
      <History entries={report.history} />
    </Modal>
  );
}

function Ranking({ period }: { period: string }) {
  const { state, session } = useStore();
  const [proposal, setProposal] = useState<Partial<KskkDecision> | null>(null);
  const today = todayWita();
  const year = Number(state.settings.year);
  const controller = isController(session);
  const { unit } = usePdFilter();
  const rows = state.opd
    .map((opd) => {
      const report = state.reports.find(
        (r) => r.opdId === opd.id && r.period === period,
      );
      const values = reportIndicators(state, opd, report);
      const activityIds = new Set(
        state.activities.filter((a) => a.opdId === opd.id).map((a) => a.id),
      );
      const warnings = state.warnings.filter(
        (w) =>
          activityIds.has(w.activityId) &&
          !w.resolved &&
          ["Critical", "Overdue"].includes(w.status),
      ).length;
      const findings = state.lhp.filter(
        (l) => l.opdId === opd.id && l.status !== "Selesai",
      );
      const lhpLate = findings.filter((l) => l.deadline < today).length;
      // Tahapan yang tenggatnya jatuh pada tahun kerja aktif dan berikutnya.
      const stages = [String(year), String(year + 1)].flatMap((y) =>
        workSlots(
          { ...state, stages: state.stages.filter((s) => s.scope === "opd") },
          y,
          [opd.id],
          today,
        ),
      );
      const late = stages.filter(
        (s) => !s.stage.workspace && s.late && s.status !== "Ditetapkan",
      ).length;
      const category =
        report?.category ?? (values.value === null ? null : categoryFor(values.value));
      return { opd, report, values, warnings, findings, lhpLate, late, category };
    })
    .sort((a, b) => (b.values.value ?? -1) - (a.values.value ?? -1))
    .map((row, index) => ({ ...row, rank: index + 1 }))
    .filter((r) => !unit || r.opd.id === unit);
  const basis = (r: (typeof rows)[number]) =>
    `Nilai KSKK ${showValue(r.values.value)} (${r.category ?? "belum dinilai"}) periode ${periodLabel(period)}; ` +
    `${r.warnings} peringatan Kritis/Terlambat aktif; ${r.lhpLate} temuan LHP melewati tenggat; ${r.late} tahapan terlambat.`;
  return (
    <>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Peringkat perangkat daerah · {periodLabel(period)}</h2>
            <p>
              Nilai dari laporan yang dikirim; PD yang belum mengirim memakai nilai
              berjalan. Tindak lanjut LHP, peringatan, dan tahapan terlambat menjadi
              pertimbangan evaluasi (FR-62).
            </p>
          </div>
        </div>
        <Table
          headers={[
            "Peringkat",
            "Perangkat Daerah",
            "Nilai KSKK",
            "Kategori",
            "Peringatan kritis",
            "Temuan LHP",
            "Tahapan terlambat",
            "Laporan",
            controller ? "Usulan" : "",
          ]}
        >
          {rows.map((r) => (
            <tr key={r.opd.id}>
              <td>
                <span className={"rank rank-" + (r.rank - 1)}>{r.rank}</span>
              </td>
              <td>
                <strong>{r.opd.short}</strong>
                <small>{r.opd.head}</small>
              </td>
              <td>
                <span className="score-number">{showValue(r.values.value)}</span>
              </td>
              <td>{r.category ? <Status value={r.category} /> : "—"}</td>
              <td className={r.warnings ? "negative" : ""}>{r.warnings}</td>
              <td>
                {r.findings.length} terbuka
                {r.lhpLate > 0 && <small className="negative">{r.lhpLate} lewat tenggat</small>}
              </td>
              <td className={r.late ? "negative" : ""}>{r.late}</td>
              <td>
                <Status value={r.report?.status ?? "Belum disusun"} />
              </td>
              <td>
                {controller && (
                  <div className="row-actions">
                    <button
                      className="text-btn"
                      onClick={() =>
                        setProposal({
                          kind: "Penghargaan",
                          opdId: r.opd.id,
                          period,
                          recipient: r.opd.head,
                          basis: basis(r),
                        })
                      }
                    >
                      <Award size={13} />
                      Penghargaan
                    </button>
                    <button
                      className="text-btn"
                      onClick={() =>
                        setProposal({
                          kind: "Sanksi",
                          opdId: r.opd.id,
                          period,
                          recipient: r.opd.head,
                          basis: basis(r),
                        })
                      }
                    >
                      <Gavel size={13} />
                      Sanksi
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </section>
      {proposal && (
        <DecisionForm initial={proposal} onClose={() => setProposal(null)} />
      )}
    </>
  );
}

function DecisionForm({
  initial,
  onClose,
}: {
  initial: Partial<KskkDecision>;
  onClose: () => void;
}) {
  const { setState, notify, saving } = useStore();
  const { opd } = usePdFilter();
  return (
    <Modal
      title={initial.id ? "Ubah usulan" : "Usulan penghargaan / sanksi"}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const record = {
            kind: String(f.get("kind")) as KskkDecision["kind"],
            opdId: String(f.get("opdId")),
            period: String(f.get("period")),
            recipient: String(f.get("recipient")),
            basis: String(f.get("basis")),
          };
          const ok = await setState((s) => ({
            ...s,
            decisions: initial.id
              ? s.decisions.map((d) => (d.id === initial.id ? { ...d, ...record } : d))
              : [
                  ...s.decisions,
                  {
                    id: crypto.randomUUID(),
                    ...record,
                    status: "Diusulkan",
                    decreeNumber: "",
                    decisionNote: "",
                    history: [],
                    evidence: [],
                  },
                ],
          }));
          if (ok) {
            notify("Usulan disimpan dan diteruskan ke Bupati.");
            onClose();
          }
        }}
      >
        <div className="form-grid">
          <Field label="Jenis">
            <select name="kind" defaultValue={initial.kind ?? "Penghargaan"}>
              <option>Penghargaan</option>
              <option>Sanksi</option>
            </select>
          </Field>
          <Field label="Perangkat Daerah">
            <select name="opdId" defaultValue={initial.opdId}>
              {opd.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.short}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Periode">
            <input
              name="period"
              required
              maxLength={40}
              defaultValue={initial.period ?? previousPeriod()}
            />
          </Field>
          <Field label="Pejabat penerima (opsional)">
            <input name="recipient" maxLength={200} defaultValue={initial.recipient} />
          </Field>
        </div>
        <Field label="Dasar usulan">
          <textarea name="basis" required maxLength={2000} defaultValue={initial.basis} />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" disabled={saving}>
            Simpan usulan
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Decisions() {
  const { state, session } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<KskkDecision> | null>(null);
  const controller = isController(session);
  const unit = (id: string) => state.opd.find((o) => o.id === id)?.short ?? id;
  const { unit: pd } = usePdFilter();
  const list = state.decisions.filter((d) => !pd || d.opdId === pd).sort((a, b) =>
    (b.proposedAt ?? "").localeCompare(a.proposedAt ?? ""),
  );
  const selected = list.find((d) => d.id === open);
  return (
    <>
      <KPIs
        items={[
          ["Diusulkan", list.filter((d) => d.status === "Diusulkan").length, "Menunggu keputusan Bupati"],
          ["Penghargaan ditetapkan", list.filter((d) => d.status === "Ditetapkan" && d.kind === "Penghargaan").length],
          ["Sanksi ditetapkan", list.filter((d) => d.status === "Ditetapkan" && d.kind === "Sanksi").length],
          ["Ditolak", list.filter((d) => d.status === "Ditolak").length],
        ]}
      />
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              Penghargaan & sanksi <span className="count-pill">{list.length}</span>
            </h2>
            <p>
              Berlaku setelah Bupati menetapkan dan mengunggah Keputusan Bupati
              (Pasal 38–39).
            </p>
          </div>
          {controller && (
            <button className="btn primary" onClick={() => setForm({})}>
              <Plus size={15} />
              Usulan baru
            </button>
          )}
        </div>
        <Table headers={["Jenis", "Perangkat Daerah", "Periode", "Dasar", "Status", "Keputusan", "Aksi"]}>
          {list.map((d) => (
            <tr key={d.id}>
              <td>
                <Status value={d.kind} />
              </td>
              <td>
                <strong>{unit(d.opdId)}</strong>
                {d.recipient && <small>{d.recipient}</small>}
              </td>
              <td>{d.period}</td>
              <td className="wrap">{d.basis}</td>
              <td>
                <Status value={d.status} />
              </td>
              <td>{d.decreeNumber || "—"}</td>
              <td>
                <button className="text-btn" onClick={() => setOpen(d.id)}>
                  Buka
                  <ChevronRight size={13} />
                </button>
              </td>
            </tr>
          ))}
          {!list.length && (
            <tr>
              <td colSpan={7} className="empty">
                Belum ada usulan. Administrator mengusulkan dari tab Evaluasi &
                Peringkat.
              </td>
            </tr>
          )}
        </Table>
      </section>
      {selected && (
        <DecisionModal
          decision={selected}
          onEdit={() => {
            setOpen(null);
            setForm(selected);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {form && <DecisionForm initial={form} onClose={() => setForm(null)} />}
    </>
  );
}

function DecisionModal({
  decision,
  onEdit,
  onClose,
}: {
  decision: KskkDecision;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { state, session, setState, notify, saving } = useStore();
  const controller = isController(session);
  const bupati = hasStageRole(session, "BUPATI", null);
  const pending = decision.status === "Diusulkan";
  const save = (patch: Partial<KskkDecision>, message: string) =>
    setState((s) => ({
      ...s,
      decisions: s.decisions.map((d) => (d.id === decision.id ? { ...d, ...patch } : d)),
    })).then((ok) => {
      if (ok) notify(message);
      return ok;
    });
  return (
    <Modal
      title={`${decision.kind} · ${state.opd.find((o) => o.id === decision.opdId)?.short ?? decision.opdId}`}
      onClose={onClose}
      wide
    >
      <div className="document-status">
        <Status value={decision.status} />
        <span className="muted">Periode {decision.period}</span>
        {decision.decreeNumber && (
          <span className="muted">Keputusan Bupati {decision.decreeNumber}</span>
        )}
      </div>
      <div className="admin-detail-box">
        <span>Dasar usulan</span>
        <p>{decision.basis}</p>
        {decision.recipient && <small className="muted">Pejabat: {decision.recipient}</small>}
      </div>
      {decision.decisionNote && (
        <div className="info-banner">
          <div>
            <strong>Catatan Bupati</strong>
            <p>{decision.decisionNote}</p>
          </div>
        </div>
      )}
      <h3 className="detail-spacing">Keputusan Bupati</h3>
      <EvidenceFiles
        files={decision.evidence}
        target={{ decisionId: decision.id }}
        editable={pending && (bupati || controller)}
        hint="Unggah Keputusan Bupati yang telah ditandatangani · PDF · maks. 10 MB"
      />
      {pending && controller && (
        <div className="form-actions">
          <button
            className="btn"
            disabled={saving || decision.evidence.length > 0}
            onClick={async () => {
              if (
                await setState((s) => ({
                  ...s,
                  decisions: s.decisions.filter((d) => d.id !== decision.id),
                }))
              ) {
                notify("Usulan dihapus.");
                onClose();
              }
            }}
          >
            Hapus usulan
          </button>
          <button className="btn" onClick={onEdit}>
            Ubah usulan
          </button>
        </div>
      )}
      {pending && bupati && (
        <form
          className="transition-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const rejecting = intentOf(e) === "reject";
            if (rejecting && !String(f.get("note")).trim()) {
              notify("Tuliskan alasan penolakan.");
              return;
            }
            if (!rejecting && !String(f.get("decree")).trim()) {
              notify("Isi nomor Keputusan Bupati.");
              return;
            }
            const ok = rejecting
              ? await save(
                  { status: "Ditolak", decisionNote: String(f.get("note")) },
                  "Usulan tidak disetujui.",
                )
              : await save(
                  {
                    status: "Ditetapkan",
                    decreeNumber: String(f.get("decree")),
                    decisionNote: String(f.get("note")),
                  },
                  `${decision.kind} ditetapkan.`,
                );
            if (ok) onClose();
          }}
        >
          <h3>Keputusan</h3>
          <Field label="Nomor Keputusan Bupati (wajib untuk menetapkan)">
            <input name="decree" maxLength={200} />
          </Field>
          <Field label="Catatan (wajib bila usulan ditolak)">
            <textarea name="note" maxLength={2000} />
          </Field>
          <div className="form-actions">
            <button className="btn orange" disabled={saving} value="reject">
              Tolak usulan
            </button>
            <button
              className="btn primary"
              disabled={saving || !decision.evidence.length}
              title={decision.evidence.length ? "" : "Unggah Keputusan Bupati terlebih dahulu"}
              value="approve"
            >
              <Gavel size={15} />
              Tetapkan
            </button>
          </div>
        </form>
      )}
      <h3 className="detail-spacing">Riwayat</h3>
      <History entries={decision.history} />
    </Modal>
  );
}

function Trend({ year }: { year: string }) {
  const { state } = useStore();
  const periods = monthNames.map(
    (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`,
  );
  const value = (opdId: string, period: string) => {
    const r = state.reports.find(
      (x) => x.opdId === opdId && x.period === period && x.status !== "Draf",
    );
    return r?.value ?? null;
  };
  const { opd, unit } = usePdFilter();
  const series = opd.map((o) => {
    const values = periods.map((p) => value(o.id, p));
    const filled = values.filter((v): v is number => v !== null);
    return {
      opd: o,
      values,
      delta: filled.length > 1 ? filled.at(-1)! - filled.at(-2)! : null,
    };
  });
  const average = periods.map((_, i) => {
    const list = series.map((s) => s.values[i]).filter((v): v is number => v !== null);
    return list.length ? list.reduce((a, b) => a + Number(b), 0) / list.length : null;
  });
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Tren Nilai KSKK {year}</h2>
          <p>Dari Laporan KSKK PD yang telah dikirim (FR-55).</p>
        </div>
      </div>
      <Table headers={["Perangkat Daerah", ...monthNames.map((m) => m.slice(0, 3)), "Δ"]}>
        {series.map((s) => (
          <tr key={s.opd.id}>
            <td>
              <strong>{s.opd.short}</strong>
            </td>
            {s.values.map((v, i) => (
              <td key={i}>{showValue(v)}</td>
            ))}
            <td className={s.delta === null ? "" : s.delta >= 0 ? "positive" : "negative"}>
              {s.delta === null ? "—" : (s.delta >= 0 ? "+" : "") + showValue(s.delta)}
            </td>
          </tr>
        ))}
        {!unit && (
          <tr className="total-row">
            <td>
              <strong>Kabupaten</strong>
            </td>
            {average.map((v, i) => (
              <td key={i}>{showValue(v)}</td>
            ))}
            <td />
          </tr>
        )}
      </Table>
    </section>
  );
}
