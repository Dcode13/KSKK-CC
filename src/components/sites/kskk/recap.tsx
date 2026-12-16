"use client";
import { usePdFilter } from "./pd-filter";
// Rekap Instrumen Monev: nilai sembilan dimensi per unit dan lembar penilaian 100/50/0 setiap dimensi. Skor
// ditetapkan pemeriksa dimensi; role lain membaca hasilnya. Modul ini dimuat saat tab-nya dibuka karena membawa isi
// 173 langkah instrumen.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, Download, ExternalLink, History as HistoryIcon, Save, Wand2 } from "lucide-react";
import { useStore } from "./store";
import { pageLabel, reviewerDimension } from "./menu";
import { exportCSV, Field, KPIs, Modal, Status, Table } from "./shared";
import { InstrumentModal, InstrumentStepForm } from "./instrument";
import { History, StageModal } from "./workflow";
import { canScore, frequencyLabels } from "@/lib/kskk/workflow";
import { dimensions, type MonevDimension, type MonevStep } from "@/lib/kskk/monev-catalog";
import stepsByGroup from "@/lib/kskk/monev-steps.json";
import {
  accuracyLabels,
  applyDrafts,
  aspectWeights,
  draftError,
  draftOf,
  emptyDraft,
  executionsOf,
  executionValue,
  indicatorBook,
  isBlank,
  isRepeated,
  recap,
  scoreCategory,
  scoreValues,
  tally,
  speedLabels,
  toleranceDays,
  wholeKey,
  type Draft,
  type Execution,
  type Indicator,
  type Recap,
  type Source,
  type Tally,
} from "@/lib/kskk/monev-score";
import type { InstrumentScore, InstrumentStep, Score } from "@/lib/supabase/types";

const steps = Object.values(stepsByGroup as Record<string, MonevStep[]>).flat();
/** Langkah se-kabupaten (RPJMD, RKPD, APBD, LKPD, dan seterusnya) dinilai sekali, di luar nilai PD. */
const regency = "kabupaten";
const shortTitles: Record<string, string> = {
  "01": "Perencanaan",
  "02": "Anggaran",
  "03": "PBJ",
  "04": "Pelayanan",
  "05": "ASN",
  "06": "BMD",
  "07": "PAD",
  "08": "APIP",
  "09": "Pelaporan",
};
const number = (value: number | null) =>
  value === null ? "—" : value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const coverage = ({ scored, total }: Tally) => `${scored}/${total}`;

export default function RecapView() {
  const { state, session } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [dirty, setDirty] = useState(false);
  const { unit: pd, setUnit, locked: own, options } = usePdFilter();
  const assigned = reviewerDimension(session?.role);
  const book = useMemo(() => indicatorBook(
    state, assigned ? steps.filter((step) => step.id.startsWith("D" + assigned.no + ".")) : steps,
  ), [state, assigned]);
  if (!session) return null;
  const unit = !own && params.get("unit") === regency && (!assigned || book(null).length > 0)
    ? regency : pd;
  const dimension = unit ? assigned ?? dimensions.find((d) => d.no === params.get("dimensi")) : undefined;
  const opdId = unit === regency ? null : unit;
  const name =
    unit === regency ? "Kabupaten" : (state.opd.find((o) => o.id === unit)?.short ?? "");
  const go = (next: { unit?: string; dimensi?: string }) => {
    const query = new URLSearchParams({ tab: "rekap" });
    const target = { unit, dimensi: dimension?.no ?? "", ...next };
    if (next.unit !== undefined) setUnit(next.unit === regency ? "" : next.unit);
    if (target.unit) query.set("unit", target.unit);
    if (target.unit && (assigned || target.dimensi)) query.set("dimensi", assigned?.no ?? target.dimensi);
    router.replace(`${pathname}?${query}`, { scroll: false });
  };
  const locked = dirty ? "Simpan atau batalkan perubahan nilai lebih dahulu" : undefined;
  return (
    <>
      <div className="filters">
        <label>
          Tahun Kerja
          <select
            aria-label="Tahun Kerja"
            value={state.settings.year}
            disabled
            title="Mengikuti tahun anggaran aktif di Pengaturan"
          >
            <option>{state.settings.year}</option>
          </select>
        </label>
        <label>
          Unit yang dinilai
          <select
            aria-label="Unit yang dinilai"
            value={unit}
            disabled={!!own || dirty}
            title={locked}
            onChange={(e) => go({ unit: e.target.value })}
          >
            {!own && <option value="">Seluruh unit (ringkasan)</option>}
            {!own && (!assigned || book(null).length > 0) && <option value={regency}>Kabupaten (langkah se-kabupaten)</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short}
              </option>
            ))}
          </select>
        </label>
        {!assigned && (
          <label>
            Dimensi
            <select
              aria-label="Dimensi"
              value={dimension?.no ?? ""}
              disabled={!unit || dirty}
              title={locked}
              onChange={(e) => go({ dimensi: e.target.value })}
            >
              <option value="">Rekap sembilan dimensi</option>
              {dimensions.map((d) => (
                <option key={d.no} value={d.no}>
                  {d.no} · {d.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!unit && assigned ? (
        <DimensionOverview book={book} dimension={assigned} onOpen={(next) => go({ unit: next })} />
      ) : !unit ? (
        <Overview book={book} onOpen={(next) => go({ unit: next, dimensi: "" })} />
      ) : dimension ? (
        <Sheet
          key={`${unit}-${dimension.no}`}
          name={name}
          opdId={opdId}
          dimension={dimension}
          indicators={book(opdId).filter((i) => i.dimension === dimension.no)}
          onDirty={setDirty}
          onBack={() => go(assigned ? { unit: "" } : { dimensi: "" })}
        />
      ) : (
        <UnitRecap
          name={name}
          result={recap(book(opdId))}
          onOpen={(no) => go({ dimensi: no })}
        />
      )}
    </>
  );
}

/** Keputusan yang belum ada di instrumen maupun pedoman; nilainya belum boleh dianggap hasil resmi. */
function PolicyNote() {
  return (
    <p className="helper">
      Kecepatan: 100 tepat waktu, 50 terlambat sampai {toleranceDays} hari kalender, 0 lebih dari itu.
      Ketepatan: 100 lengkap dan sesuai, 50 sebagian, 0 tidak ada. Bobot{" "}
      {aspectWeights.speed}:{aspectWeights.accuracy} dan metode nilai keseluruhan belum ditetapkan dalam
      instrumen, sehingga metode A dan B ditampilkan berdampingan sampai metode resmi dipilih.
      Indikator yang belum dinilai tidak dihitung nol.
    </p>
  );
}

/** Ringkasan pemeriksa menggunakan langkah dimensinya saja, termasuk pada unduhan. */
function DimensionOverview({ book, dimension, onOpen }: {
  book: (opdId: string | null) => Indicator[];
  dimension: MonevDimension;
  onOpen: (unit: string) => void;
}) {
  const { state } = useStore();
  const units = [{ id: regency, short: "Kabupaten" }, ...state.opd];
  const rows = units.flatMap(({ id, short }) => {
    const indicators = book(id === regency ? null : id);
    return indicators.length ? [{ id, short, ...tally(indicators) }] : [];
  });
  const headers = ["Unit", "Kecepatan", "Ketepatan", "Nilai", "Dinilai", "Tidak berlaku"];
  return (
    <section className="panel recap-table">
      <div className="panel-heading">
        <h2>Rekap {dimension.title} · {state.settings.year}</h2>
        <button className="btn" disabled={!rows.length} onClick={() => exportCSV(
          `Rekap-D${dimension.no}-${state.settings.year}`, headers,
          rows.map((r) => [r.short, r.speed ?? "", r.accuracy ?? "", r.value ?? "", coverage(r), r.excluded]),
        )}>
          <Download size={15} /> Unduh CSV
        </button>
      </div>
      <Table headers={[...headers, "Aksi"]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><strong>{r.short}</strong></td>
            <td>{number(r.speed)}</td>
            <td>{number(r.accuracy)}</td>
            <td>{number(r.value)}</td>
            <td>{coverage(r)}</td>
            <td>{r.excluded}</td>
            <td>
              <button className="text-btn" aria-label={`Nilai ${r.short}`} onClick={() => onOpen(r.id)}>
                Nilai <ChevronRight size={13} />
              </button>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <p className="empty">Belum ada unit yang dapat dinilai.</p>}
    </section>
  );
}

function Overview({
  book,
  onOpen,
}: {
  book: (opdId: string | null) => Indicator[];
  onOpen: (unit: string) => void;
}) {
  const { state } = useStore();
  const rows = useMemo(
    () =>
      [{ id: regency, name: "Kabupaten", opdId: null as string | null }, ...state.opd.map((o) => ({ id: o.id, name: o.short, opdId: o.id as string | null }))].map(
        (u) => ({ ...u, result: recap(book(u.opdId)) }),
      ),
    [book, state.opd],
  );
  const year = state.settings.year;
  return (
    <>
      <section className="panel recap-table">
        <div className="panel-heading">
          <div>
            <h2>Nilai dimensi per unit · tahun kerja {year}</h2>
            <p>Buka satu unit untuk melihat rekap dan lembar penilaiannya. Urutan mengikuti daftar PD, bukan peringkat.</p>
          </div>
          <button
            className="btn"
            onClick={() =>
              exportCSV(
                `Rekap-Instrumen-Monev-${year}`,
                ["Unit", ...dimensions.map((d) => `${d.no} ${d.title}`), "Metode A", "Metode B", "Dinilai", "Berlaku", "Tidak berlaku"],
                rows.map(({ name, result }) => [
                  name,
                  ...result.rows.map((r) => r.value ?? ""),
                  result.methodA ?? "",
                  result.methodB ?? "",
                  result.overall.scored,
                  result.overall.total,
                  result.overall.excluded,
                ]),
              )
            }
          >
            <Download size={15} />
            Unduh CSV
          </button>
        </div>
        <Table
          headers={["Unit", ...dimensions.map((d) => shortTitles[d.no]), "Metode A", "Metode B", "Dinilai", "Aksi"]}
        >
          {rows.map(({ id, name, result }) => (
            <tr key={id}>
              <td>
                <strong>{name}</strong>
              </td>
              {result.rows.map((r) => (
                <td key={r.dimension.no} className={r.value === null ? "muted" : r.value < 55 ? "negative" : ""}>
                  {number(r.value)}
                </td>
              ))}
              <td>
                <span className="score-number">{number(result.methodA)}</span>
              </td>
              <td>
                <span className="score-number">{number(result.methodB)}</span>
              </td>
              <td>{coverage(result.overall)}</td>
              <td>
                <button className="text-btn" aria-label={`Buka rekap ${name}`} onClick={() => onOpen(id)}>
                  Buka
                  <ChevronRight size={13} />
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </section>
      <PolicyNote />
    </>
  );
}

function UnitRecap({
  name,
  result,
  onOpen,
}: {
  name: string;
  result: Recap;
  onOpen: (dimension: string) => void;
}) {
  const { state, session } = useStore();
  const { rows, overall, methodA, methodB } = result;
  const year = state.settings.year;
  const left = overall.total - overall.scored;
  const partial = left && overall.scored ? " · sementara" : "";
  return (
    <>
      <KPIs
        items={[
          ["Nilai metode A", number(methodA), `${scoreCategory(methodA)}${partial}`],
          ["Nilai metode B", number(methodB), `${scoreCategory(methodB)}${partial}`],
          ["Indikator dinilai", coverage(overall), left ? `${left} belum dinilai` : "Lengkap"],
          ["Tidak berlaku", overall.excluded, "Dikeluarkan dari penyebut"],
        ]}
      />
      <section className="panel recap-table">
        <div className="panel-heading">
          <div>
            <h2>Rekap sembilan dimensi · {name}</h2>
            <p>
              Tahun kerja {year}
              {partial && " · nilai sementara karena belum semua indikator dinilai"}
            </p>
          </div>
          <button
            className="btn"
            onClick={() =>
              exportCSV(
                `Rekap-Instrumen-Monev-${name}-${year}`,
                ["No.", "Dimensi", "Rata-rata kecepatan", "Rata-rata ketepatan", "Nilai KSKK dimensi", "Kategori", "Dinilai", "Berlaku", "Tidak berlaku"],
                [
                  ...rows.map((r): (string | number)[] => [
                    r.dimension.no,
                    r.dimension.title,
                    r.speed ?? "",
                    r.accuracy ?? "",
                    r.value ?? "",
                    scoreCategory(r.value),
                    r.scored,
                    r.total,
                    r.excluded,
                  ]),
                  ["", "Keseluruhan, metode A (rata-rata indikator)", overall.speed ?? "", overall.accuracy ?? "", methodA ?? "", scoreCategory(methodA), overall.scored, overall.total, overall.excluded],
                  ["", "Keseluruhan, metode B (rata-rata dimensi)", "", "", methodB ?? "", scoreCategory(methodB), "", "", ""],
                ],
              )
            }
          >
            <Download size={15} />
            Unduh CSV
          </button>
        </div>
        <Table
          headers={["No.", "Dimensi", "Kecepatan", "Ketepatan", "Nilai dimensi", "Kategori", "Dinilai", "Aksi"]}
        >
          {rows.map((r) => (
            <tr key={r.dimension.no}>
              <td>{r.dimension.no}</td>
              <td className="wrap">
                <strong>{r.dimension.title}</strong>
              </td>
              <td>{number(r.speed)}</td>
              <td>{number(r.accuracy)}</td>
              <td>
                <span className="score-number">{number(r.value)}</span>
              </td>
              <td>{r.total || r.excluded ? <Status value={scoreCategory(r.value)} /> : "—"}</td>
              <td>
                {r.total || r.excluded ? coverage(r) : "Tanpa langkah"}
                {r.excluded > 0 && <small>{r.excluded} tidak berlaku</small>}
              </td>
              <td>
                {r.total + r.excluded > 0 && (
                  <button
                    className="text-btn"
                    aria-label={`${canScore(session, r.dimension.no) ? "Nilai" : "Rincian"} ${r.dimension.title}`}
                    onClick={() => onOpen(r.dimension.no)}
                  >
                    {canScore(session, r.dimension.no) ? "Nilai" : "Rincian"}
                    <ChevronRight size={13} />
                  </button>
                )}
              </td>
            </tr>
          ))}
          {(
            [
              ["A", "rata-rata seluruh indikator", methodA],
              ["B", "rata-rata dimensi yang bernilai", methodB],
            ] as const
          ).map(([method, how, value]) => (
            <tr className="recap-total" key={method}>
              <td />
              <td className="wrap">
                <strong>Keseluruhan, metode {method}</strong>
                <small>{how}</small>
              </td>
              <td>{method === "A" ? number(overall.speed) : ""}</td>
              <td>{method === "A" ? number(overall.accuracy) : ""}</td>
              <td>
                <span className="score-number">{number(value)}</span>
              </td>
              <td>
                <Status value={scoreCategory(value)} />
              </td>
              <td>{method === "A" ? coverage(overall) : ""}</td>
              <td />
            </tr>
          ))}
        </Table>
      </section>
      <PolicyNote />
    </>
  );
}

type Drafts = ReadonlyMap<string, Draft>;
/** Lembar penilaian satu dimensi untuk satu unit. Perubahan disimpan sekaligus. */
function Sheet({
  name,
  opdId,
  dimension,
  indicators,
  onDirty,
  onBack,
}: {
  name: string;
  opdId: string | null;
  dimension: MonevDimension;
  indicators: Indicator[];
  onDirty: (dirty: boolean) => void;
  onBack: () => void;
}) {
  const { state, session, setState, notify, saving } = useStore();
  const [drafts, setDrafts] = useState<Drafts>(new Map());
  const [source, setSource] = useState<Source | null>(null);
  const [history, setHistory] = useState<InstrumentScore | null>(null);
  const [excluding, setExcluding] = useState(false);
  const [checked, setChecked] = useState(false);
  const editable = canScore(session, dimension.no);
  const dirty = drafts.size > 0;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const rows = indicators.map((indicator) => {
    const key = wholeKey(indicator.step.id);
    const stored = indicator.scores.find((s) => !s.period && !s.recordId);
    const whole = drafts.has(key) ? !isBlank(drafts.get(key)!) : !!stored;
    return {
      indicator,
      whole,
      ...executionsOf(state, session, indicator, opdId, whole),
    };
  });
  const draftFor = (e: Execution) => drafts.get(e.key) ?? draftOf(e.score);
  const change = (entries: [Execution, Partial<Draft>][]) =>
    setDrafts((current) => {
      const next = new Map(current);
      for (const [execution, patch] of entries) {
        const stored = draftOf(execution.score);
        const draft = { ...(next.get(execution.key) ?? stored), ...patch };
        const same = (Object.keys(stored) as (keyof Draft)[]).every((k) => stored[k] === draft[k]);
        if (same) next.delete(execution.key);
        else next.set(execution.key, draft);
      }
      return next;
    });
  const suggested = rows
    .flatMap((r) => r.executions)
    .filter((e) => e.suggestion && isBlank(draftFor(e)));
  const open = rows.filter(
    ({ indicator, executions, whole }) =>
      !whole && indicator.status === "Belum Dinilai" && executions.every((e) => isBlank(draftFor(e))),
  );
  const invalid = rows.flatMap((r) => r.executions).filter((e) => draftError(draftFor(e)));
  const save = async () => {
    setChecked(true);
    if (invalid.length) {
      notify(`Lengkapi ${invalid.length} baris yang ditandai sebelum menyimpan.`);
      return;
    }
    const year = state.settings.year;
    if (
      await setState((s) => ({
        ...s,
        instrumentScores: applyDrafts(s.instrumentScores, { year, opdId }, drafts),
      }))
    ) {
      setDrafts(new Map());
      setChecked(false);
      notify("Penilaian disimpan.");
    }
  };
  const groupTitle = (id: string) => dimension.groups.find((g) => id.startsWith(g.id))?.title;
  return (
    <>
      <section className="panel recap-sheet">
        <div className="panel-heading">
          <div>
            <button className="text-btn" disabled={dirty} onClick={onBack}>
              <ArrowLeft size={14} />
              {reviewerDimension(session?.role) ? "Semua unit" : `Rekap ${name}`}
            </button>
            <h2>
              Dimensi {dimension.no} · {dimension.title}
            </h2>
            <p>
              {name} · tahun kerja {state.settings.year} ·{" "}
              {indicators.filter((i) => i.status === "Dinilai").length} dari {indicators.length} langkah dinilai
            </p>
          </div>
          {editable && (
            <div className="row-actions">
              <button
                className="btn"
                disabled={!suggested.length}
                title="Mengisi skor yang bisa dihitung dari tanggal tercatat; periksa sebelum menyimpan"
                onClick={() =>
                  change(suggested.map((e) => [e, { ...e.suggestion, note: e.suggestion!.note ?? draftFor(e).note }]))
                }
              >
                <Wand2 size={15} />
                Isi dari saran ({suggested.length})
              </button>
              <button className="btn" disabled={!open.length} onClick={() => setExcluding(true)}>
                Tandai tidak berlaku ({open.length})
              </button>
            </div>
          )}
        </div>
        {indicators.length ? (
          <Table headers={["Langkah", "Realisasi tercatat", "Kecepatan", "Ketepatan", "Catatan", "Nilai"]}>
            {rows.map(({ indicator, executions, source: from, whole }, i) => {
              const group = groupTitle(indicator.step.id);
              const repeated = isRepeated(indicator);
              return (
                <Fragment key={indicator.step.id}>
                  {group !== (i ? groupTitle(rows[i - 1].indicator.step.id) : undefined) && (
                    <tr className="monev-part">
                      <th colSpan={6} scope="colgroup">
                        {group}
                      </th>
                    </tr>
                  )}
                  {repeated && (
                    <tr className="recap-step">
                      <td className="wrap">
                        <StepName indicator={indicator} />
                      </td>
                      <td className="wrap" colSpan={4}>
                        <small>
                          {frequencyLabels[indicator.entry!.frequency]}
                          {indicator.entry!.objectLabel && `, per ${indicator.entry!.objectLabel.toLowerCase()}`}
                          {" · "}nilai langkah adalah rata-rata pelaksanaannya
                        </small>
                        <SourceButton source={from} onOpen={setSource} />
                        {editable && (
                          <button
                            className="text-btn"
                            onClick={() =>
                              change([
                                [
                                  whole ? executions[0] : { ...executions[0], key: wholeKey(indicator.step.id), score: undefined },
                                  whole ? emptyDraft : { ...emptyDraft, applicable: false },
                                ],
                              ])
                            }
                          >
                            {whole ? "Nilai per pelaksanaan" : "Seluruhnya tidak berlaku"}
                          </button>
                        )}
                      </td>
                      <td>{number(indicator.value)}</td>
                    </tr>
                  )}
                  {executions.map((execution) => (
                    <ScoreRow
                      key={execution.key}
                      execution={execution}
                      title={repeated ? execution.label : undefined}
                      subject={`${indicator.step.name}${execution.label && ` ${execution.label}`}`}
                      indicator={indicator}
                      draft={draftFor(execution)}
                      changed={drafts.has(execution.key)}
                      checked={checked}
                      editable={editable}
                      source={repeated ? null : from}
                      onOpen={setSource}
                      onHistory={setHistory}
                      onChange={(patch) => change([[execution, patch]])}
                    />
                  ))}
                </Fragment>
              );
            })}
          </Table>
        ) : (
          <p className="empty">Tidak ada langkah dimensi ini untuk {name}.</p>
        )}
      </section>
      {editable && dirty && (
        <div className="recap-save" role="region" aria-label="Simpan penilaian">
          <span>{drafts.size} perubahan belum disimpan</span>
          <button
            className="btn"
            disabled={saving}
            onClick={() => {
              setDrafts(new Map());
              setChecked(false);
            }}
          >
            Batalkan
          </button>
          <button className="btn primary" disabled={saving} onClick={() => void save()}>
            <Save size={15} />
            Simpan penilaian
          </button>
        </div>
      )}
      <PolicyNote />
      {excluding && (
        <ExcludeForm
          count={open.length}
          name={name}
          onClose={() => setExcluding(false)}
          onSubmit={(note) => {
            change(
              open.map(({ indicator, executions }) => [
                { ...executions[0], key: wholeKey(indicator.step.id), score: undefined },
                { ...emptyDraft, applicable: false, note },
              ]),
            );
            setExcluding(false);
          }}
        />
      )}
      {history && (
        <Modal title="Riwayat skor" onClose={() => setHistory(null)} medium>
          <History entries={history.history} />
        </Modal>
      )}
      {source && <SourceModal source={source} unit={opdId ?? ""} onClose={() => setSource(null)} />}
    </>
  );
}

const StepName = ({ indicator: { step } }: { indicator: Indicator }) => (
  <>
    <strong>{step.name}</strong>
    <small>
      {step.id}
      {step.deadline && ` · ${step.deadline}`}
    </small>
    <details className="recap-criteria">
      <summary>Bukti dan target</summary>
      <p>Bukti: {step.evidence || "Perlu konfirmasi"}</p>
      <p>Target ketepatan: {step.target || "Perlu konfirmasi"}</p>
    </details>
  </>
);

function ScoreRow({
  execution,
  title,
  subject,
  indicator,
  draft,
  changed,
  checked,
  editable,
  source,
  onOpen,
  onHistory,
  onChange,
}: {
  execution: Execution;
  /** Nama pelaksanaan pada langkah berulang; langkah lain menampilkan nama langkahnya. */
  title?: string;
  subject: string;
  indicator: Indicator;
  draft: Draft;
  changed: boolean;
  checked: boolean;
  editable: boolean;
  source: Source | null;
  onOpen: (source: Source) => void;
  onHistory: (score: InstrumentScore) => void;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const { suggestion, score, facts } = execution;
  const error = checked ? draftError(draft) : "";
  const pick = (aspect: "speed" | "accuracy", labels: Record<Score, string>, label: string) => (
    <select
      aria-label={`${label} ${subject}`}
      value={draft[aspect] ?? ""}
      disabled={!draft.applicable}
      onChange={(e) =>
        onChange({ [aspect]: e.target.value === "" ? null : (Number(e.target.value) as Score) })
      }
    >
      <option value="">{draft.applicable ? "Belum dinilai" : "—"}</option>
      {scoreValues.map((v) => (
        <option key={v} value={v}>
          {labels[v]}
        </option>
      ))}
    </select>
  );
  const offer =
    editable && suggestion && isBlank(draft)
      ? suggestion.applicable === false
        ? "Tidak berlaku"
        : [
            suggestion.speed !== undefined && `kecepatan ${suggestion.speed}`,
            suggestion.accuracy !== undefined && `ketepatan ${suggestion.accuracy}`,
          ]
            .filter(Boolean)
            .join(", ")
      : "";
  return (
    <tr className={`${title === undefined ? "" : "recap-part"} ${changed ? "recap-changed" : ""}`}>
      <td className="wrap">{title === undefined ? <StepName indicator={indicator} /> : title}</td>
      <td className="wrap">
        {facts.map((fact, index) => (
          <small key={`${execution.key}:fact:${index}`}>{fact}</small>
        ))}
        <SourceButton source={source} onOpen={onOpen} />
        {offer && (
          <button className="text-btn" onClick={() => onChange(suggestion!)}>
            <Wand2 size={12} />
            Saran: {offer}
          </button>
        )}
      </td>
      {editable ? (
        <>
          <td>{pick("speed", speedLabels, "Kecepatan")}</td>
          <td>{pick("accuracy", accuracyLabels, "Ketepatan")}</td>
          <td>
            <textarea
              aria-label={`Catatan ${subject}`}
              aria-invalid={!!error}
              rows={2}
              maxLength={1000}
              value={draft.note}
              placeholder={draft.applicable ? "Wajib bila ketepatan di bawah 100" : "Alasan tidak berlaku"}
              onChange={(e) => onChange({ note: e.target.value })}
            />
            {error && <small className="negative">{error}</small>}
            <label className="recap-exclude">
              <input
                type="checkbox"
                checked={!draft.applicable}
                onChange={(e) => onChange({ applicable: !e.target.checked, speed: null, accuracy: null })}
              />
              Tidak berlaku
            </label>
          </td>
        </>
      ) : (
        <>
          <td>{draft.speed ?? "—"}</td>
          <td>{draft.accuracy ?? "—"}</td>
          <td className="wrap">{draft.note || "—"}</td>
        </>
      )}
      <td>
        {draft.applicable ? <b>{number(executionValue(draft))}</b> : <small>Tidak berlaku</small>}
        {score && (
          <button className="text-btn" aria-label={`Riwayat skor ${subject}`} onClick={() => onHistory(score)}>
            <HistoryIcon size={12} />
            Riwayat
          </button>
        )}
      </td>
    </tr>
  );
}

function SourceButton({
  source,
  onOpen,
}: {
  source: Source | null;
  onOpen: (source: Source) => void;
}) {
  if (!source) return null;
  // Halaman lain dibuka di tab baru agar isian lembar ini tidak hilang.
  if (source.kind === "link")
    return (
      <Link className="text-btn" href={source.href} target="_blank">
        {pageLabel(source.href.split("&")[0])}
        <ExternalLink size={12} />
      </Link>
    );
  // Langkah yang dicatat pada dua tahapan punya satu tombol untuk setiap dokumennya.
  const parts: { key: string; name: string; source: Source }[] =
    source.kind === "stage" && source.slots.length > 1
      ? source.slots.map((slot) => ({
          key: `${slot.stage.id}:${slot.opdId}`,
          name: `: ${slot.stage.name}`,
          source: { kind: "stage", slots: [slot] },
        }))
      : [{ key: source.kind, name: "", source }];
  return parts.map((part) => (
    <button className="text-btn" key={part.key} onClick={() => onOpen(part.source)}>
      Periksa bukti{part.name}
      <ChevronRight size={13} />
    </button>
  ));
}

function SourceModal({
  source,
  unit,
  onClose,
}: {
  source: Source;
  unit: string;
  onClose: () => void;
}) {
  const { state } = useStore();
  const [editing, setEditing] = useState<InstrumentStep | null>(null);
  if (source.kind === "link") return null;
  if (source.kind === "entry") {
    const step = state.instrumentSteps.find((s) => s.id === source.step.id) ?? source.step;
    return editing ? (
      <InstrumentStepForm step={step} onClose={() => setEditing(null)} />
    ) : (
      <InstrumentModal step={step} unit={unit} onEdit={() => setEditing(step)} onClose={onClose} />
    );
  }
  const { stage, year, opdId } = source.slots[0];
  return <StageModal stageId={stage.id} year={year} opdId={opdId} onClose={onClose} />;
}

function ExcludeForm({
  count,
  name,
  onSubmit,
  onClose,
}: {
  count: number;
  name: string;
  onSubmit: (note: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Tandai tidak berlaku" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const note = String(new FormData(e.currentTarget).get("note")).trim();
          if (note) onSubmit(note);
        }}
      >
        <p className="helper">
          {count} langkah yang belum dinilai pada dimensi ini akan dikeluarkan dari penyebut nilai {name}.
          Perubahan baru tersimpan setelah Anda menekan Simpan penilaian.
        </p>
        <Field label="Alasan">
          <textarea name="note" required maxLength={1000} placeholder="mis. Tidak memiliki objek PAD" />
        </Field>
        <Actions>
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary">Tandai</button>
        </Actions>
      </form>
    </Modal>
  );
}
const Actions = ({ children }: { children: ReactNode }) => <div className="form-actions">{children}</div>;
