"use client";
import { useState } from "react";
import { ChartColumn, ChartPie } from "lucide-react";
import { percent, useStore } from "./store";
import styles from "./performance-chart.module.css";

type Indicator = {
  title: string;
  color: string;
  value: number;
  comparison?: { label: string; target: number | null };
};

export function PerformanceChart({ count, indicators }: { count: number; indicators: Indicator[] }) {
  const { state: { settings } } = useStore();
  const [showWeights, setShowWeights] = useState(false);
  const weights = !count || showWeights;
  const Icon = weights ? ChartPie : ChartColumn;
  const title = weights ? "Bobot indikator KSKK" : "Target dan realisasi";
  return (
    <section className={`dashboard-v2-card ${styles.chart}`} aria-label={title}>
      <div className="dashboard-v2-card-head between">
        <h3><Icon size={18} />{title}</h3>
        {count > 0 && (
          <div className={styles.toggle} role="group" aria-label="Tampilan grafik">
            <button type="button" aria-pressed={!weights} onClick={() => setShowWeights(false)}>Capaian</button>
            <button type="button" aria-pressed={weights} onClick={() => setShowWeights(true)}>Bobot</button>
          </div>
        )}
      </div>
      {weights ? (
        <div className={styles.distribution}>
          <div className={styles.ring} aria-hidden="true">
            <svg viewBox="0 0 120 120">
              {indicators.map(({ color }, i) => (
                <circle key={color} className={color} cx="60" cy="60" r="51" pathLength="100"
                  strokeDasharray={`${settings.weights[i]} 100`}
                  strokeDashoffset={-settings.weights.slice(0, i).reduce((sum, n) => sum + n, 0)} />
              ))}
            </svg>
            <div>
              <strong>{percent(settings.weights.reduce((sum, n) => sum + n, 0))}</strong>
              <span>Total bobot</span>
            </div>
          </div>
          <ul>
            {indicators.map(({ title, color }, i) => (
              <li className={color} key={color}>
                <i />{title}<b>{percent(settings.weights[i])}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className={styles.legend} aria-hidden="true">
            <span><i className={styles.target} />Target</span>
            <span><i className={styles.actual} />Realisasi</span>
          </div>
          <div className={styles.plot}>
            {[0, 25, 50, 75, 100].map((v) => (
              <div key={v} className={styles.tick} aria-hidden="true" style={{ bottom: v + "%" }}>
                <span>{v}%</span>
              </div>
            ))}
            {indicators.map(({ comparison, value }) => {
              if (!comparison) return null;
              const { label, target } = comparison;
              return (
                <div key={label} className={styles.group} role="img"
                  aria-label={target === null ? `${label} tanpa pagu`
                    : `${label}, target ${percent(target)}, realisasi ${percent(value)}`}>
                  {target === null ? <span>Tanpa pagu</span> : (
                    <>
                      <div className={styles.target} style={{ height: target + "%" }}><b>{percent(target)}</b></div>
                      <div className={styles.actual} style={{ height: value + "%" }}><b>{percent(value)}</b></div>
                    </>
                  )}
                  <strong>{label}</strong>
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className={styles.note}>
        {!count ? `Grafik target dan realisasi akan tampil setelah kegiatan TA ${settings.year} dicatat.`
          : weights ? "Nilai KSKK dihitung dari capaian setiap indikator dikalikan bobotnya."
            : `${count} kegiatan · Anggaran dihitung menurut pagu, fisik dirata-ratakan per kegiatan.`}
      </p>
    </section>
  );
}
