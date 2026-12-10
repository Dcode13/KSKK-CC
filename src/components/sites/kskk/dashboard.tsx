"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChartColumn,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  ShieldAlert,
  TrendingUp,
  TriangleAlert,
  Trophy,
} from "lucide-react";
import { useStore, money, percent, score, date } from "./store";
import { ActionSummary } from "./workflow";
export function TrendChart() {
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
export function Dashboard() {
  const { state } = useStore();
  const activities = state.activities.filter(
    (a) => a.year === state.settings.year,
  );
  const orgs = state.opd;
  const total = activities.reduce((sum, a) => sum + a.budget, 0);
  const financial = total
    ? activities.reduce((sum, a) => sum + a.budget * a.financial, 0) / total
    : 0;
  const physical = activities.length
    ? activities.reduce((sum, a) => sum + a.physical, 0) / activities.length
    : 0;
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Makassar",
  });
  const timeCompliance = activities.length
    ? (activities.filter((a) => a.deadline >= today || a.physical >= 100)
        .length /
        activities.length) *
      100
    : 0;
  const documents = activities.length
    ? (activities.filter((a) => a.evidence.length > 0).length /
        activities.length) *
      100
    : 0;
  const index = [financial, physical, timeCompliance, documents].reduce(
    (sum, value, i) => sum + (value * state.settings.weights[i]) / 100,
    0,
  );
  const metrics = [
    {
      title: "Nilai KSKK",
      value: index.toLocaleString("id-ID", { maximumFractionDigits: 2 }),
      note: "Berdasarkan bobot yang ditetapkan",
      color: "green",
      icon: ChartColumn,
    },
    {
      title: "Realisasi Anggaran",
      value: percent(financial),
      note: "dari " + money(total),
      color: "blue",
      icon: Coins,
    },
    {
      title: "Realisasi Fisik",
      value: percent(physical),
      note: `dari ${activities.length} kegiatan`,
      color: "orange",
      icon: TrendingUp,
    },
    {
      title: "Capaian Syarat Kecepatan",
      value: percent(timeCompliance),
      note: "Kegiatan belum terlambat atau selesai",
      color: "purple",
      icon: Clock,
    },
    {
      title: "Capaian Syarat Ketepatan",
      value: percent(documents),
      note: "Kegiatan dengan berkas pendukung",
      color: "teal",
      icon: FileText,
    },
  ];
  const ranking = orgs
    .map((o) => ({ name: o.short, value: score(o, state.settings.weights) }))
    .sort((a, b) => b.value - a.value);
  const category = (n: number) =>
    n >= 90
      ? "Sangat Baik"
      : n >= 75
        ? "Baik"
        : n >= 60
          ? "Perlu Perhatian"
          : "Deviasi";
  const ranked = (rows: typeof ranking) =>
    rows.map((o) => [
      o.name,
      o.value.toLocaleString("id-ID", { maximumFractionDigits: 2 }),
      category(o.value),
    ]);
  const highest = ranked(ranking.slice(0, 5)),
    lowest = ranked([...ranking].reverse().slice(0, 5));
  const good = ranking.filter((o) => o.value >= 75).length,
    caution = ranking.filter((o) => o.value >= 60 && o.value < 75).length;
  const green = (good / (ranking.length || 1)) * 100,
    yellow = ((good + caution) / (ranking.length || 1)) * 100;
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
  const agenda = [...activities]
    .filter((a) => a.physical < 100)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 5)
    .map((a) => [date(a.deadline), a.name]);
  const [slide, setSlide] = useState(0),
    [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setSlide((s) => (s + 1) % 3), 5000);
    const clock = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, []);
  return (
    <div className="dashboard-v2">
      <section className="dashboard-v2-hero">
        <div className="dashboard-v2-slider" aria-hidden="true">
          <div
            className="dashboard-v2-slider-track"
            style={{ transform: `translateX(-${slide * 100}%)` }}
          >
            {["banner.png", "banner1.png", "banner2.png"].map((file) => (
              <div className="dashboard-v2-slide" key={file}>
                <img
                  src={"/sites/kskk/" + file}
                  alt=""
                  className="dashboard-v2-slide-image"
                />
              </div>
            ))}
          </div>
        </div>
        <div className="dashboard-v2-hero-overlay" />
        <div className="dashboard-v2-hero-content">
          <div className="dashboard-v2-hero-left">
            <h1>Selamat Datang di SI-KSKK</h1>
            <h2>
              Sistem Informasi Kecepatan dan Ketepatan · {state.settings.region}
            </h2>
            <p>“Cepat Waktunya, Tepat Prosesnya, Terukur Hasilnya”</p>
          </div>
          <div className="dashboard-v2-hero-right">
            <div className="dashboard-v2-date dashboard-v2-live-clock">
              {now ? (
                <>
                  <span>
                    {now.toLocaleDateString("id-ID", {
                      timeZone: "Asia/Makassar",
                      weekday: "long",
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                  <strong>
                    {now.toLocaleTimeString("id-ID", {
                      timeZone: "Asia/Makassar",
                      hour12: false,
                    })}{" "}
                    WITA
                  </strong>
                </>
              ) : (
                <span>Memuat waktu...</span>
              )}
            </div>
          </div>
        </div>
        <div className="dashboard-v2-slider-dots">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              className={slide === i ? "active" : ""}
              aria-label={`Tampilkan banner ${i + 1}`}
              onClick={() => setSlide(i)}
            />
          ))}
        </div>
      </section>
      <section className="dashboard-v2-metrics">
        {metrics.map((m) => (
          <article key={m.title} className={`dashboard-v2-metric ${m.color}`}>
            <div className="dashboard-v2-metric-icon">
              <m.icon size={29} />
            </div>
            <div className="dashboard-v2-metric-body">
              <h3>{m.title}</h3>
              <strong>{m.value}</strong>
              <small>{m.note}</small>
            </div>
          </article>
        ))}
      </section>
      <section className="dashboard-v2-grid dashboard-v2-grid-actions">
        <ActionSummary />
        <article className="dashboard-v2-card">
          <div className="dashboard-v2-card-head between">
            <h3>
              <ShieldAlert size={18} />
              Warning Critical & Overdue
            </h3>
            <Link href="/early-warning" className="dashboard-v2-linkbtn">
              Early Warning Center →
            </Link>
          </div>
          <div className="dashboard-v2-agenda">
            {critical.slice(0, 5).map((w) => (
              <Link
                className="dashboard-v2-agenda-item"
                key={w.id}
                href={`/early-warning?q=${encodeURIComponent(w.id)}`}
              >
                <strong>{w.status}</strong>
                <span>
                  {activityName(w.activityId)} · {w.type}
                </span>
              </Link>
            ))}
            {!critical.length && (
              <p className="muted">Tidak ada warning Critical atau Overdue.</p>
            )}
          </div>
        </article>
      </section>
      <section className="dashboard-v2-grid dashboard-v2-grid-top">
        <article className="dashboard-v2-card">
          <div className="dashboard-v2-card-head">
            <h3>
              <CheckCircle2 size={18} />
              Status Kinerja OPD
            </h3>
          </div>
          <div className="dashboard-v2-status-content">
            <div className="dashboard-v2-donut-wrap">
              <div
                className="dashboard-v2-donut"
                style={{
                  background: `conic-gradient(#22c55e 0 ${green}%, #facc15 ${green}% ${yellow}%, #ef4444 ${yellow}% 100%)`,
                }}
              >
                <div className="dashboard-v2-donut-center">
                  <strong>{orgs.length}</strong>
                  <span>OPD</span>
                </div>
              </div>
            </div>
            <div className="dashboard-v2-legend">
              {[
                ["Sesuai Rencana", good, "#22c55e"],
                ["Perlu Perhatian", caution, "#facc15"],
                ["Deviasi", ranking.length - good - caution, "#ef4444"],
              ].map(([label, n, color]) => (
                <div className="dashboard-v2-legend-item" key={label}>
                  <span
                    className="color"
                    style={{ background: String(color) }}
                  />
                  <span className="label">{label}</span>
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
          </div>
        </article>
        <article className="dashboard-v2-card">
          <div className="dashboard-v2-card-head between">
            <h3>
              <ChartColumn size={18} />
              Realisasi Anggaran dan Fisik per OPD
            </h3>
            <Link
              href="/laporan?section=realisasi"
              className="dashboard-v2-chip"
            >
              Tahun {state.settings.year}
            </Link>
          </div>
          <TrendChart />
        </article>
        <article className="dashboard-v2-card dashboard-v2-warning-card">
          <div className="dashboard-v2-card-head between">
            <h3>
              <TriangleAlert size={18} />
              Early Warning
            </h3>
            <Link
              href="/early-warning?section=semua-warning"
              className="dashboard-v2-linkbtn"
            >
              Lihat Semua →
            </Link>
          </div>
          <div className="dashboard-v2-warning-list">
            {[
              [
                activities.filter(
                  (a) =>
                    a.physical < 100 &&
                    a.deadline >= today &&
                    (Date.parse(a.deadline) - Date.parse(today)) / 86400000 <=
                      state.settings.warningDays,
                ).length,
                `Kegiatan dengan deadline ≤ ${state.settings.warningDays} hari`,
              ],
              [
                activities.filter((a) => a.deadline < today && a.physical < 100)
                  .length,
                "Kegiatan terlambat",
              ],
              [
                activities.filter((a) => !a.evidence.length).length,
                "Kegiatan tanpa evidence",
              ],
              [
                activities.filter((a) => a.target - a.physical > 10).length,
                "Deviasi fisik > 10%",
              ],
              [
                activities.filter((a) => a.financialTarget - a.financial > 10)
                  .length,
                "Deviasi anggaran > 10%",
              ],
            ].map(([n, s]) => (
              <div key={s} className="dashboard-v2-warning-item">
                <strong>{n}</strong>
                <span>{s}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
      <section className="dashboard-v2-grid dashboard-v2-grid-bottom">
        {[highest, lowest].map((rows, i) => (
          <article className="dashboard-v2-card" key={i}>
            <div className="dashboard-v2-card-head between">
              <h3>
                {i ? <ShieldAlert size={18} /> : <Trophy size={18} />}5 OPD
                dengan Nilai KSKK {i ? "Terendah" : "Tertinggi"}
              </h3>
              <Link href="/scorecard" className="dashboard-v2-linkbtn">
                Lihat Semua →
              </Link>
            </div>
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
                  {rows.map(([name, value, status], n) => (
                    <tr key={name}>
                      <td>{n + 1}</td>
                      <td>{name}</td>
                      <td>{value}</td>
                      <td>
                        <span
                          className={`dashboard-v2-badge ${status === "Sangat Baik" ? "good" : status === "Baik" ? "good-lite" : status === "Deviasi" ? "danger" : "warn"}`}
                        >
                          {status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
        <article className="dashboard-v2-card">
          <div className="dashboard-v2-card-head between">
            <h3>
              <CalendarDays size={18} />
              Agenda & Tenggat KSKK
            </h3>
            <Link href="/perencanaan" className="dashboard-v2-linkbtn">
              Lihat Semua →
            </Link>
          </div>
          <div className="dashboard-v2-agenda">
            {agenda.map(([date, text]) => (
              <div className="dashboard-v2-agenda-item" key={date + text}>
                <strong>{date}</strong>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
      <div className="dashboard-v2-footer">
        <span>
          © {state.settings.year} {state.settings.region}
        </span>
        <span>|</span>
        <span>SI-KSKK v1.0</span>
      </div>
    </div>
  );
}
