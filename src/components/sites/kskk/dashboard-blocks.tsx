"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Gauge,
  ChartColumn,
  Check,
  Clock,
  Coins,
  FileText,
  ListChecks,
  Lock,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useStore, money, percent, score, date } from "./store";
import { usePdFilter } from "./pd-filter";
import { PerformanceChart } from "./performance-chart";
import { DashboardTracks } from "./timeline";
import { Modal, Progress, Status } from "./shared";
import {
  crossOpd,
  instrumentHref,
  mainBudgetStages,
  periodLabel,
  previousPeriod,
  renjaSteps,
  renjaYear,
  reportDueDate,
  roleLabel,
  slotFor,
  stageHref,
  stageRoleLabels,
  todayWita,
} from "@/lib/kskk/workflow";
import { statusLabel, warningTypeLabel } from "@/lib/kskk/labels";

/** Indikator KSKK dari kegiatan tahun anggaran aktif yang dapat dibaca pengguna (RLS membatasi OPD). */
export function useIndicators() {
  const { state } = useStore();
  const { unit } = usePdFilter();
  const today = todayWita();
  const activities = state.activities.filter(
    (a) => a.year === state.settings.year && (!unit || a.opdId === unit),
  );
  const total = activities.reduce((sum, a) => sum + a.budget, 0);
  const share = (n: number) =>
    activities.length ? (n / activities.length) * 100 : 0;
  const byBudget = (field: "financial" | "financialTarget") => total
    ? activities.reduce((sum, a) => sum + a.budget * a[field], 0) / total
    : 0;
  const average = (field: "physical" | "target") => activities.length
    ? activities.reduce((sum, a) => sum + a[field], 0) / activities.length
    : 0;
  const financial = byBudget("financial");
  const physical = average("physical");
  const speed = share(
    activities.filter((a) => a.deadline >= today || a.physical >= 100).length,
  );
  const accuracy = share(activities.filter((a) => a.evidence.length).length);
  const index = [financial, physical, speed, accuracy].reduce(
    (sum, value, i) => sum + (value * state.settings.weights[i]) / 100,
    0,
  );
  return {
    activities, today, total, financial, physical, speed, accuracy, index,
    financialTarget: byBudget("financialTarget"), physicalTarget: average("target"),
  };
}

function Card({
  icon: Icon,
  title,
  link,
  action,
  className = "",
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  link?: { href: string; label: string };
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article className={`dashboard-v2-card ${className}`}>
      <div className="dashboard-v2-card-head between">
        <h3>
          <Icon size={18} />
          {title}
        </h3>
        {action}
        {link && (
          <Link href={link.href} className="dashboard-v2-linkbtn">
            {link.label} →
          </Link>
        )}
      </div>
      {children}
    </article>
  );
}

function Counts({ items }: { items: [number, string][] }) {
  return (
    <div className="dashboard-v2-warning-list">
      {items.map(([n, label]) => (
        <div key={label} className="dashboard-v2-warning-item">
          <strong>{n}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

/** Salam singkat: peran, unit, dan tanggal hari ini, tanpa gambar latar. */
export function Hero() {
  const { state, session } = useStore();
  const unit = crossOpd(session)
    ? "Seluruh Perangkat Daerah"
    : (state.opd.find((o) => o.id === session?.opdId)?.short ?? "Perangkat Daerah");
  const today = new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Makassar", dateStyle: "full" });
  return (
    <header className="dashboard-welcome">
      <h1>Selamat Datang di SI-KSKK</h1>
      <p>
        <span className="dashboard-v2-hero-role">
          Dasbor {roleLabel(session?.role ?? "")} · {unit}
        </span>
        <span>{today}</span>
      </p>
    </header>
  );
}

export function Metrics() {
  const { state } = useStore();
  const [detail, setDetail] = useState<number | null>(null);
  const k = useIndicators();
  const count = k.activities.length;
  const indicators = [
    {
      title: "Realisasi anggaran", value: k.financial, color: "blue", icon: Coins,
      comparison: { label: "Anggaran", target: k.total ? k.financialTarget : null },
      note: "Pagu " + money(k.total),
      description: "Persentase realisasi keuangan setiap kegiatan dihitung sesuai proporsi pagunya terhadap total anggaran.",
    },
    {
      title: "Realisasi fisik", value: k.physical, color: "teal", icon: TrendingUp,
      comparison: { label: "Fisik", target: k.physicalTarget },
      note: `${count} kegiatan`,
      description: "Rata-rata persentase progres fisik seluruh kegiatan. Setiap kegiatan memiliki bobot yang sama.",
    },
    {
      title: "Kecepatan", value: k.speed, color: "orange", icon: Clock,
      note: "Tepat waktu atau selesai",
      description: "Persentase kegiatan yang belum melewati tenggat atau sudah mencapai progres fisik 100%.",
    },
    {
      title: "Ketepatan", value: k.accuracy, color: "purple", icon: FileText,
      note: "Dengan bukti pendukung",
      description: "Persentase kegiatan yang memiliki setidaknya satu berkas bukti pendukung.",
    },
  ];
  const metrics = [
    {
      title: "Nilai KSKK", value: k.index, color: "navy", icon: Gauge,
      note: "Dari 100 poin",
      description: "Nilai KSKK adalah jumlah capaian empat indikator setelah dikalikan dengan bobot masing-masing.",
    },
    ...indicators,
  ];
  const value = (i: number) => !count ? "—" : i === 0
    ? k.index.toLocaleString("id-ID", { maximumFractionDigits: 2 })
    : percent(metrics[i].value);
  const selected = detail === null ? null : metrics[detail];
  return (
    <section className="performance" aria-label="Ringkasan kinerja">
      <div className="performance-heading">
        <h2>Ringkasan kinerja</h2>
        <span>Tahun anggaran {state.settings.year}</span>
      </div>
      <div className="dashboard-v2-metrics">
        {metrics.map((m, i) => (
          <button key={m.title} className={`dashboard-v2-metric ${m.color}`}
            aria-haspopup="dialog" onClick={() => setDetail(i)}>
            <span className="metric-label"><m.icon size={17} />{m.title}</span>
            <strong>{value(i)}</strong>
            <span className="progress"><span style={{ width: `${count ? Math.min(100, m.value) : 0}%` }} /></span>
            <small>{count ? m.note : "Belum ada kegiatan"}</small>
            <ArrowUpRight className="metric-arrow" size={16} />
          </button>
        ))}
      </div>
      <div className="performance-insights">
        <PerformanceChart count={count} indicators={indicators} />
        <DashboardTracks />
      </div>
      {selected && detail !== null && (
        <Modal title={selected.title} onClose={() => setDetail(null)}>
          <div className="metric-detail">
            <strong>{value(detail)}</strong>
            <span>{count} kegiatan · TA {state.settings.year}</span>
            <p>{selected.description}</p>
            {!count ? <p>Belum ada kegiatan untuk tahun anggaran ini.</p> :
              indicators.map((item, i) => (detail === 0 || detail === i + 1) && (
                <div key={item.title}>
                  <b>{item.title}</b>
                  <span>{percent(item.value)} × bobot {percent(state.settings.weights[i])}</span>
                </div>
              ))}
          </div>
        </Modal>
      )}
    </section>
  );
}

export function CriticalWarnings() {
  const { state } = useStore();
  const critical = state.warnings
    .filter((w) => !w.resolved && ["Critical", "Overdue"].includes(w.status))
    .sort((a, b) =>
      a.status === b.status
        ? a.deadline.localeCompare(b.deadline)
        : a.status === "Overdue"
          ? -1
          : 1,
    );
  const activityName = (id: string) =>
    state.activities.find((a) => a.id === id)?.name ?? id;
  return (
    <Card
      icon={ShieldAlert}
      title="Peringatan Kritis & Terlambat"
      className="critical-list"
      link={{ href: "/early-warning", label: "Lihat semua" }}
    >
      <div className="dashboard-v2-agenda">
        {critical.slice(0, 5).map((w) => (
          <Link
            className="dashboard-v2-agenda-item"
            key={w.id}
            href={`/early-warning?q=${encodeURIComponent(w.id)}`}
          >
            <strong data-status={w.status}>{statusLabel(w.status)}</strong>
            <span>
              {activityName(w.activityId)} · {warningTypeLabel(w.type)}
            </span>
          </Link>
        ))}
        {!critical.length && (
          <p className="muted">Tidak ada peringatan Kritis atau Terlambat.</p>
        )}
      </div>
    </Card>
  );
}

const ranked = (value: number) =>
  value >= 90
    ? "Sangat Baik"
    : value >= 75
      ? "Baik"
      : value >= 60
        ? "Perlu Perhatian"
        : "Deviasi";

function TrendChart() {
  const { state } = useStore();
  const months = state.opd.map((o) => o.short.replace("Dinas ", ""));
  const budget = state.opd.map((o) => o.scores[0]);
  const physical = state.opd.map((o) => o.scores[1]);
  const denominator = Math.max(1, months.length - 1);
  return (
    <div className="dashboard-v2-chart">
      <svg
        viewBox="0 0 520 230"
        preserveAspectRatio="none"
        role="img"
        aria-label="Realisasi anggaran dan fisik per OPD"
      >
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line
              x1="0"
              x2="520"
              y1={210 - v * 2.1}
              y2={210 - v * 2.1}
              className="grid-line"
            />
            <text x="0" y={206 - v * 2.1} className="y-label">
              {v}%
            </text>
          </g>
        ))}
        {months.map((m, i) => (
          <g key={m}>
            <line
              x1={(i / denominator) * 520}
              x2={(i / denominator) * 520}
              y1="0"
              y2="210"
              className="grid-line grid-vertical"
            />
            <text
              x={(i / denominator) * 520}
              y="226"
              textAnchor="middle"
              className="x-label"
            >
              {m.length > 12 ? m.slice(0, 10) + "…" : m}
            </text>
          </g>
        ))}
        {[budget, physical].map((data, i) => (
          <g key={i}>
            <polyline
              points={data
                .map((v, n) => `${(n / denominator) * 520},${210 - v * 2.1}`)
                .join(" ")}
              className={i ? "line-physical" : "line-budget"}
            />
            {data.map((v, n) => (
              <circle
                key={n}
                cx={(n / denominator) * 520}
                cy={210 - v * 2.1}
                r="3.2"
                className={i ? "dot-physical" : "dot-budget"}
              >
                <title>
                  {months[n]}: {v}%
                </title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <div className="dashboard-v2-chart-legend">
        <span>
          <i className="budget" />
          Realisasi Anggaran
        </span>
        <span>
          <i className="physical" />
          Realisasi Fisik
        </span>
      </div>
    </div>
  );
}

export function RealisasiCard() {
  const { state } = useStore();
  return (
    <Card
      icon={ChartColumn}
      title="Realisasi Anggaran dan Fisik per OPD"
      action={
        <Link href="/laporan?section=realisasi" className="dashboard-v2-chip">
          Tahun {state.settings.year}
        </Link>
      }
    >
      <TrendChart />
    </Card>
  );
}

export function Ranking({ lowest = false }: { lowest?: boolean }) {
  const { state } = useStore();
  const rows = state.opd
    .map((o) => ({ name: o.short, value: score(o, state.settings.weights) }))
    .sort((a, b) => (lowest ? a.value - b.value : b.value - a.value))
    .slice(0, 5);
  return (
    <Card
      icon={lowest ? ShieldAlert : Trophy}
      title={`5 OPD dengan Nilai KSKK ${lowest ? "Terendah" : "Tertinggi"}`}
      link={{ href: "/scorecard", label: "Lihat Semua" }}
    >
      <div className="dashboard-v2-table-wrap">
        <table className="dashboard-v2-table">
          <thead>
            <tr>
              {["No", "OPD", "Nilai KSKK", "Kategori"].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, value }, n) => {
              const status = ranked(value);
              return (
                <tr key={name}>
                  <td>{n + 1}</td>
                  <td>{name}</td>
                  <td>
                    {value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                  </td>
                  <td>
                    <span
                      className={`dashboard-v2-badge ${status === "Sangat Baik" ? "good" : status === "Baik" ? "good-lite" : status === "Deviasi" ? "danger" : "warn"}`}
                    >
                      {status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/**
 * Daftar langkah tahapan untuk satu siklus tahun anggaran. Role lintas OPD melihat rekap seluruh PD;
 * akun perangkat daerah (Kepala, Operator, Tim Penyusun) melihat status PD-nya sendiri beserta tautan ke langkah yang sedang berjalan.
 */
function StageTrack({
  icon,
  title,
  note,
  steps,
}: {
  icon: LucideIcon;
  title: string;
  note: string;
  steps: { id: string; pic?: string }[];
}) {
  const { state, session } = useStore();
  const today = todayWita();
  // Tahapan perencanaan dan penganggaran dikerjakan pada tahun kerja aktif untuk TA berikutnya.
  const year = renjaYear(state.settings.year);
  const own = crossOpd(session) ? null : (session?.opdId ?? null);
  const opdIds = own ? [own] : state.opd.map((o) => o.id);
  const rows = steps.flatMap((step) => {
    const stage = state.stages.find((s) => s.id === step.id);
    if (!stage) return [];
    const slots =
      stage.scope === "daerah"
        ? [slotFor(state, stage, year, null, today)]
        : opdIds.map((id) => slotFor(state, stage, year, id, today));
    const pic =
      step.pic ??
      `${stageRoleLabels[stage.author]} → ${stageRoleLabels[stage.approver]}`;
    return [{ stage, pic, slots }];
  });
  const complete = (slots: (typeof rows)[number]["slots"]) =>
    slots.every((s) => s.status === "Ditetapkan");
  const active = rows.findIndex((r) => !complete(r.slots));
  return (
    <Card
      icon={icon}
      title={`${title} · TA ${year}`}
    >
      <p className="muted dashboard-v2-card-note">{note}</p>
      <ol className="stage-track">
        {rows.map((r, i) => {
          const [slot] = r.slots;
          const single = r.slots.length === 1;
          const done = complete(r.slots);
          const locked = r.slots.every((s) => s.status === "Terkunci");
          const decided = r.slots.filter((s) => s.status === "Ditetapkan").length;
          // Tahapan yang masih terkunci tertahan oleh langkah sebelumnya; keterlambatannya tidak ditandai ulang.
          const late = r.slots.filter(
            (s) => s.late && !["Ditetapkan", "Terkunci"].includes(s.status),
          ).length;
          const tone = done
            ? "done"
            : i === active
              ? "current"
              : locked
                ? "locked"
                : "open";
          // Satu dokumen: buka langsung (year = siklus TA); rekap seluruh PD: buka daftarnya.
          // Langkah Renja menuju Dokumen Perencanaan, tahapan lain menuju Kalender KSKK.
          const href = stageHref(
            r.stage.id,
            single ? { year, opdId: slot.opdId } : undefined,
          );
          return (
            <li key={r.stage.id} className={`stage-track-step ${tone}`}>
              <span className="stage-track-no" aria-hidden="true">
                {done ? <Check size={14} /> : locked ? <Lock size={12} /> : i + 1}
              </span>
              <div className="stage-track-body">
                <Link href={href}>{r.stage.name}</Link>
                <small>
                  {r.pic} ·{" "}
                  {slot.deadline
                    ? `paling lambat ${date(slot.deadline)}`
                    : "sesuai jadwal"}
                </small>
              </div>
              <div className="stage-track-status">
                {single ? (
                  <>
                    <Status value={slot.status} />
                    {late > 0 && <small className="late">Terlambat</small>}
                  </>
                ) : (
                  <>
                    <span>
                      <b>
                        {decided}/{r.slots.length}
                      </b>{" "}
                      PD ditetapkan
                    </span>
                    <Progress value={(decided / r.slots.length) * 100} />
                    {late > 0 && <small className="late">{late} terlambat</small>}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!rows.length && (
        <p className="muted">Tahapan belum tersedia. Jalankan migrasi alur kerja terbaru.</p>
      )}
    </Card>
  );
}

export function RenjaProgress() {
  const { state, session } = useStore();
  const unit = crossOpd(session)
    ? "seluruh perangkat daerah"
    : (state.opd.find((o) => o.id === session?.opdId)?.short ?? "PD Anda");
  return (
    <StageTrack
      icon={ListChecks}
      title="Tahapan Renja PD"
      note={`Rencana Kerja Perangkat Daerah sesuai pedoman KSKK · ${unit}`}
      steps={[...renjaSteps]}
    />
  );
}

export function RkpdProgress() {
  return (
    <StageTrack
      icon={ScrollText}
      title="Tahapan RKPD"
      note="Disusun Bapperida dan ditetapkan Bupati melalui Peraturan Bupati."
      steps={["sk-tim-rkpd", "rancangan-rkpd", "pokir-dprd", "musrenbang-rkpd", "perbup-rkpd"].map(
        (id) => ({ id }),
      )}
    />
  );
}

export function BudgetProgress() {
  const { state } = useStore();
  return (
    <StageTrack
      icon={Coins}
      title="Tahapan Penganggaran"
      note="SSH, KUA-PPAS, RKA, APBD, dan DPA untuk tahun anggaran berikutnya."
      steps={mainBudgetStages(state.stages).map((s) => ({ id: s.id }))}
    />
  );
}

/** Daftar ini mengikuti data yang boleh dibaca sesi saat ini, termasuk laporan lintas periode. */
export function RecentPdUpdates() {
  const { state } = useStore();
  const units = new Map(state.opd.map((o) => [o.id, o.short]));
  const steps = new Map(state.instrumentSteps.map((s) => [s.id, s]));
  const stages = new Map(state.stages.map((s) => [s.id, s.name]));
  const updates = [
    ...state.reports.map((r) => ({
      row: r,
      title: `Laporan KSKK PD · ${periodLabel(r.period)}`,
      href: "/evaluasi?" + new URLSearchParams({
        tab: "laporan", period: r.period, opd: r.opdId, report: r.id,
      }),
    })),
    ...state.stageDocuments.map((d) => ({
      row: d,
      title: `${stages.get(d.stageId) ?? d.title} · TA ${d.year}`,
      href: stageHref(d.stageId, d),
    })),
    ...state.instrumentRecords.flatMap((r) => {
      const step = steps.get(r.stepId);
      if (!r.opdId || !step || r.year !== state.settings.year) return [];
      return [{
        row: r,
        title: [step.name, r.object, r.period].filter(Boolean).join(" · "),
        href: instrumentHref(step) + "&opd=" + encodeURIComponent(r.opdId),
      }];
    }),
    ...state.activities.map((a) => ({
      row: a,
      title: `${a.name} · TA ${a.year}`,
      href: "/monitoring?" + new URLSearchParams({ opd: a.opdId, q: a.code }),
    })),
  ]
    .flatMap(({ row, title, href }) => {
      const unit = row.opdId && units.get(row.opdId);
      if (!unit || !row.updated_at) return [];
      return [{ unit, title, href, id: row.id, status: row.status, at: new Date(row.updated_at) }];
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 5);
  if (!updates.length) return null;
  return (
    <Card icon={Clock} title="Pembaruan perangkat daerah" className="pd-updates">
      {updates.map(({ id, unit, title, href, at, status }) => (
        <Link key={id} href={href}>
          <div>
            <strong>{unit}</strong>
            <span>{title}</span>
          </div>
          <time dateTime={at.toISOString()}>
            {at.toLocaleString("id-ID", {
              timeZone: "Asia/Makassar", dateStyle: "medium", timeStyle: "short",
            })} WITA
          </time>
          <Status value={status} />
        </Link>
      ))}
    </Card>
  );
}

/** Laporan KSKK PD periode terakhir: rekap untuk role lintas OPD, status sendiri untuk OPD. */
export function ReportsCard() {
  const { state, session } = useStore();
  const today = todayWita();
  const period = previousPeriod(today);
  const due = reportDueDate(period, state.settings.reportDueDay);
  const reports = state.reports.filter((r) => r.period === period);
  const href = `/evaluasi?tab=laporan&period=${period}`;
  const title = `Laporan KSKK PD · ${periodLabel(period)}`;
  if (!crossOpd(session)) {
    const own = reports.find((r) => r.opdId === session?.opdId);
    const status = own?.status ?? "Belum disusun";
    const overdue = status !== "Dikirim" && status !== "Dievaluasi" && today > due;
    return (
      <Card icon={FileText} title={title} link={{ href, label: "Buka laporan" }}>
        <div className="report-summary">
          <Status value={status} />
          <span className={overdue ? "late" : "muted"}>
            Batas kirim {date(due)}
            {overdue ? " · terlambat" : ""}
          </span>
        </div>
        {own?.value != null && (
          <p className="report-summary-value">
            Nilai KSKK <b>{own.value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</b>
            {own.category && <Status value={own.category} />}
          </p>
        )}
        {own?.status === "Draf" && own.recommendation && (
          <p className="muted">Dikembalikan Pemeriksa Pelaporan: {own.recommendation}</p>
        )}
        <p className="muted">
          {session?.role === "Kepala OPD"
            ? "Indikator diambil dari data sistem saat Anda mengirim laporan."
            : "Operator menyiapkan catatan dan berkas; Kepala PD yang mengirim laporan."}
        </p>
      </Card>
    );
  }
  const sent = reports.filter((r) => r.status === "Dikirim").length;
  const evaluated = reports.filter((r) => r.status === "Dievaluasi");
  return (
    <Card icon={FileText} title={title} link={{ href, label: "Evaluasi" }}>
      <Counts
        items={[
          [sent, "Dikirim, menunggu evaluasi Pemeriksa Pelaporan"],
          [evaluated.length, "Sudah dievaluasi"],
          [Math.max(0, state.opd.length - sent - evaluated.length), `Belum dikirim (batas ${date(due)})`],
          [evaluated.filter((r) => r.category === "Deviasi").length, "Dievaluasi dengan kategori Deviasi"],
        ]}
      />
    </Card>
  );
}

export function LhpCard() {
  const { state } = useStore();
  const today = todayWita();
  const open = state.lhp.filter((l) => l.status !== "Selesai");
  const overdue = open
    .filter((l) => l.deadline < today)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const unit = (id: string) => state.opd.find((o) => o.id === id)?.short ?? id;
  return (
    <Card icon={ShieldCheck} title="Temuan & Tindak Lanjut LHP" link={{ href: "/apip", label: "APIP & LHP" }}>
      <Counts
        items={[
          [open.length, "Temuan belum selesai ditindaklanjuti"],
          [overdue.length, "Melewati batas tindak lanjut"],
          [state.lhp.length - open.length, "Selesai ditindaklanjuti"],
        ]}
      />
      <div className="dashboard-v2-agenda">
        {overdue.slice(0, 3).map((l) => (
          <div className="dashboard-v2-agenda-item" key={l.id}>
            <strong>{date(l.deadline)}</strong>
            <span>
              {unit(l.opdId)} · {l.finding}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
