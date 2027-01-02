"use client";
import { useMemo, useRef, useState } from "react";
import { ChartColumn, ChartNoAxesColumnIncreasing, ChartPie, ChevronDown, FolderOpen, ListChecks } from "lucide-react";
import { dimensions } from "@/lib/kskk/monev-catalog";
import type { Reviewer } from "@/lib/kskk/reviewers";
import { groupUnits, monthlySubmissions, submissions, tally, type Submission } from "@/lib/kskk/submissions";
import { todayWita } from "@/lib/kskk/workflow";
import type { Profile } from "@/lib/supabase/types";
import { EvidenceFiles } from "./evidence";
import { Status } from "./shared";
import { date, useStore } from "./store";
import { Approvals, DeliveryChart, PhaseSelect, phasesFor, YearSelect } from "./submission-dashboard";
import { UnitDocumentsChart } from "./unit-documents";
import shared from "./submission-dashboard.module.css";
import styles from "./reviewer-dashboard.module.css";

const states = [
  { id: "selesai", label: "Selesai diperiksa" },
  { id: "proses", label: "Menunggu pemeriksaan" },
  { id: "perbaikan", label: "Perlu perbaikan" },
] as const;
type Unit = { id: string; short: string; name: string; items: Submission[] };
const month = (id: string, style: "short" | "long") =>
  new Date(id + "-01T00:00:00").toLocaleDateString("id-ID", { month: style, ...(style === "long" && { year: "numeric" }) });

/** Dasbor pemeriksa: semua angka, grafik, dan daftar bukti memakai satu daftar kiriman yang sama. */
export function ReviewerDashboard({ profile, reviewer }: { profile: Profile; reviewer: Reviewer }) {
  const { state } = useStore();
  const [year, setYear] = useState(state.settings.year);
  const [phase, setPhase] = useState("");
  const [opened, setOpened] = useState("");
  const evidence = useRef<HTMLElement>(null);
  const phases = phasesFor(state, year, reviewer);
  const selected = phases.find((p) => p.id === phase)?.id;
  const items = useMemo(() => submissions(state, year, reviewer, selected), [state, year, reviewer, selected]);
  const { submitted, missing } = groupUnits(state, items);
  const counts = tally(items);
  const units: Unit[] = [...submitted, ...missing].map(({ id, short, name }) => ({
    id, short, name, items: items.filter((item) => item.opdId === id),
  }));
  const regional = items.filter((item) => item.opdId === null);
  if (regional.length) units.push({ id: "kabupaten", short: "Kabupaten", name: "Dokumen tingkat kabupaten", items: regional });
  const groups = dimensions.find((d) => "D" + d.no === reviewer.code)!.groups.map((group) => ({
    id: group.id, label: group.title, count: items.filter((item) => item.groups.includes(group.id)).length,
  }));
  const show = (id: string) => {
    setOpened(id);
    evidence.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  return (
    <>
      <div className={shared.heading}>
        <div>
          <h1>Dasbor {reviewer.office}</h1>
          <p>Pemeriksa {reviewer.title}</p>
        </div>
        <div className={shared.filters}>
          <YearSelect value={year} onChange={(y) => { setYear(y); setPhase(""); }} />
          <PhaseSelect phases={phases} value={phase} onChange={setPhase} />
        </div>
      </div>
      <dl className={styles.tiles} aria-label="Ringkasan kiriman">
        <div><dt>Kiriman masuk</dt><dd>{items.length}</dd></div>
        {states.map(({ id, label }) => (
          <div key={id}><dt><i data-state={id} /> {label}</dt><dd>{counts[id]}</dd></div>
        ))}
      </dl>
      <section className={shared.panel} aria-label="Pengiriman data PD">
        <div className={shared.header}><h2><ChartPie size={20} /> Pengiriman data PD</h2></div>
        <DeliveryChart submitted={submitted} missing={missing} />
        <p className={shared.note}>Setiap PD dihitung sekali sejak pengiriman pertama. Draf yang belum dikirim tidak dihitung.</p>
        <UnitDocumentsChart phases={phases} phase={selected} year={year} dimension={reviewer} />
      </section>
      <div className={styles.pair}>
        <MonthlyChart items={items} />
        <GroupChart groups={groups} />
      </div>
      <UnitChart units={units.filter((unit) => unit.items.length)} onOpen={show} />
      <Approvals profile={profile} />
      <EvidenceList ref={evidence} units={units} opened={opened} setOpened={setOpened} />
    </>
  );
}

function MonthlyChart({ items }: { items: Submission[] }) {
  const months = monthlySubmissions(items, todayWita());
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <section className={shared.panel} aria-label="Kiriman per bulan">
      <div className={shared.header}>
        <h2><ChartColumn size={20} /> Kiriman per bulan</h2>
        <small>{month(months[0].id, "long")} – {month(months[11].id, "long")}</small>
      </div>
      <ol className={styles.columns}>
        {months.map(({ id, count }) => (
          <li key={id} aria-label={`${month(id, "long")}: ${count} kiriman`}>
            <span className={styles.plot} aria-hidden="true">
              <b>{count || ""}</b>
              <i style={{ height: `${(count / max) * 100}%` }} />
            </span>
            <small aria-hidden="true">{month(id, "short")}</small>
            <span className={styles.tip} aria-hidden="true"><b>{count} kiriman</b>{month(id, "long")}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function GroupChart({ groups }: { groups: { id: string; label: string; count: number }[] }) {
  const max = Math.max(1, ...groups.map((g) => g.count));
  return (
    <section className={shared.panel} aria-label="Kiriman per kelompok instrumen">
      <div className={shared.header}><h2><ChartNoAxesColumnIncreasing size={20} /> Kiriman per kelompok instrumen</h2></div>
      <ul className={styles.bars}>
        {groups.map(({ id, label, count }) => (
          <li key={id}>
            <span>{label}</span>
            <span className={styles.track} aria-hidden="true"><i data-state="selesai" style={{ width: `${(count / max) * 100}%` }} /></span>
            <b>{count}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

function UnitChart({ units, onOpen }: { units: Unit[]; onOpen: (id: string) => void }) {
  const max = Math.max(1, ...units.map((u) => u.items.length));
  const rows = [...units].sort((a, b) => b.items.length - a.items.length);
  return (
    <section className={shared.panel} aria-label="Hasil pemeriksaan per PD">
      <div className={shared.header}>
        <h2><ListChecks size={20} /> Hasil pemeriksaan per PD</h2>
        <ul className={styles.legend}>
          {states.map(({ id, label }) => <li key={id}><i data-state={id} /> {label}</li>)}
        </ul>
      </div>
      {rows.length ? (
        <ul className={styles.bars}>
          {rows.map((unit) => {
            const counts = tally(unit.items);
            const summary = states.filter(({ id }) => counts[id]).map(({ id, label }) => `${counts[id]} ${label.toLowerCase()}`);
            return (
              <li key={unit.id}>
                <button type="button" onClick={() => onOpen(unit.id)}
                  aria-label={`${unit.short}: ${summary.join(", ")}. Lihat dokumen dan bukti`}>
                  <span>{unit.short}</span>
                  <span className={styles.track}>
                    {states.map(({ id }) => counts[id] > 0 &&
                      <i key={id} data-state={id} style={{ width: `${(counts[id] / max) * 100}%` }} />)}
                  </span>
                  <b>{unit.items.length}</b>
                  <span className={styles.tip}>
                    <b>{unit.short}</b>
                    {states.map(({ id, label }) => <span key={id}><i data-state={id} /> <b>{counts[id]}</b> {label}</span>)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className={shared.empty}>Belum ada kiriman pada tahun kerja ini.</p>}
      <p className={shared.note}>Pilih satu PD untuk melihat dokumen dan buktinya.</p>
    </section>
  );
}

function EvidenceList({ ref, units, opened, setOpened }: {
  ref: React.Ref<HTMLElement>; units: Unit[]; opened: string; setOpened: (id: string) => void;
}) {
  const [presence, setPresence] = useState("");
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const has = (...texts: string[]) => texts.some((text) => text.toLowerCase().includes(search));
  const rows = units.flatMap((unit) => {
    const items = has(unit.short, unit.name) ? unit.items
      : unit.items.filter((item) => has(item.title, item.detail, ...item.files.map((f) => f.name)));
    if (!items.length && !has(unit.short, unit.name)) return [];
    if (presence && (presence === "sudah") !== !!unit.items.length) return [];
    return [{ ...unit, items: [...items].sort((a, b) => b.sentOn.localeCompare(a.sentOn)) }];
  });
  return (
    <section className={`${shared.panel} ${styles.evidence}`} aria-label="Dokumen dan bukti per PD" ref={ref}>
      <div className={shared.header}>
        <h2><FolderOpen size={20} /> Dokumen dan bukti per PD</h2>
        <div className={shared.filters}>
          <select aria-label="Status pengiriman" value={presence} onChange={(e) => setPresence(e.target.value)}>
            <option value="">Semua PD</option>
            <option value="sudah">Sudah mengirim</option>
            <option value="belum">Belum mengirim</option>
          </select>
          <input type="search" aria-label="Cari PD atau dokumen" placeholder="Cari PD atau dokumen" value={query}
            onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      {rows.map((unit) => {
        const files = unit.items.reduce((n, item) => n + item.files.length, 0);
        const heading = (
          <>
            <strong title={unit.name}>{unit.short}</strong>
            <span className={styles.sent} data-sent={unit.items.length > 0}>
              {unit.items.length ? "Sudah mengirim" : "Belum mengirim"}
            </span>
          </>
        );
        if (!unit.items.length) return <div key={unit.id} className={styles.unit}>{heading}</div>;
        const open = opened === unit.id || (!!search && rows.length === 1);
        return (
          <details key={unit.id} open={open}>
            <summary className={styles.unit} onClick={(e) => { e.preventDefault(); setOpened(open ? "" : unit.id); }}>
              {heading}
              <small>{unit.items.length} dokumen · {files} berkas · terakhir {date(unit.items[0].sentOn)}</small>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            {open && unit.items.map((item) => (
              <article key={item.key}>
                <div><strong>{item.title}</strong><Status value={item.status} /></div>
                <small>{item.detail} · dikirim {date(item.sentOn)}</small>
                {item.target ? <EvidenceFiles files={item.files} target={item.target} editable={false} empty="Tidak ada berkas terlampir." />
                  : <p className="muted">Bukti dicatat sebagai nama atau nomor dokumen, tanpa berkas.</p>}
              </article>
            ))}
          </details>
        );
      })}
      {!rows.length && <p className={shared.empty}>Tidak ada PD atau dokumen yang cocok.</p>}
    </section>
  );
}
