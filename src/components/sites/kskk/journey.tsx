"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity, ArrowDown, ArrowRight, Award, BookCheck, BookOpen, Calculator, ChartLine, Check, ChevronDown, ChevronUp,
  ClipboardList, ExternalLink, FileCheck2, FilePenLine, FileSearch, FileText, Gavel, Handshake, Landmark, ListChecks,
  Megaphone, MessagesSquare, Presentation, RotateCcw, Scale, ScanSearch, Send, ShieldCheck, Stamp, Tags, Target,
  TriangleAlert, Users, Wallet, type LucideIcon,
} from "lucide-react";
import {
  guidePath, journeys, journeyMetrics, phaseTone, phaseWindow, slotsWindow, type JourneyId, type JourneyStep,
} from "@/lib/kskk/journey";
import { stageRecord, type StageRecord } from "@/lib/kskk/monev";
import { crossOpd, cycleLabel, roleLabel, stepTone, todayWita, type Slot, type StepTone } from "@/lib/kskk/workflow";
import { date, useStore } from "./store";
import { visiblePages } from "./menu";
import { setQuery, TimelineBadge, TimelineIcon, TimelineLegend, TimelineRows } from "./timeline";
import { OverviewModal, StageModal } from "./workflow";

const icons: Record<JourneyId, LucideIcon> = {
  perencanaan: ClipboardList,
  penganggaran: Wallet,
  pelaksanaan: Activity,
  monev: ShieldCheck,
  evaluasi: Award,
  pelaporan: FileCheck2,
};
/** Ikon langkah, berurutan seperti `steps` setiap tahap. */
const stepIcons: Record<JourneyId, LucideIcon[]> = {
  perencanaan: [Megaphone, FilePenLine, MessagesSquare, Stamp],
  penganggaran: [Tags, Handshake, Calculator, Landmark],
  pelaksanaan: [Users, FileSearch, Gavel, ChartLine],
  monev: [Target, ScanSearch, TriangleAlert],
  evaluasi: [Send, ListChecks, FileSearch, Award],
  pelaporan: [BookCheck, Scale, FileText, Landmark, Presentation],
};
const toneLabels: Record<StepTone, string> = {
  done: "Selesai",
  progress: "Sedang berjalan",
  open: "Siap dikerjakan",
  late: "Terlambat / perlu tindakan",
  locked: "Belum dimulai",
};

export function WorkflowJourney() {
  const { state, session } = useStore();
  const params = useSearchParams();
  const [chosenUnit, setChosenUnit] = useState("");
  const [document, setDocument] = useState<Slot | null>(null);
  const [overview, setOverview] = useState<StageRecord | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const reveal = useRef<"phase" | "step" | null>(null);
  // Pada layar sempit kartu dan langkah menurun, sehingga rincian yang baru dibuka bisa berada di luar layar.
  useEffect(() => {
    if (reveal.current) (reveal.current === "step" ? stepRef : detailRef).current?.scrollIntoView({ block: "nearest" });
    reveal.current = null;
  }, [params]);
  const own = !crossOpd(session);
  const unit = own ? (session?.opdId ?? "") : chosenUnit;
  if (!session) return null;
  const team = session.role === "Tim Penyusun Renja";
  const phases = team ? journeys.filter((p) => p.id === "perencanaan") : journeys;
  const selected = phases.find((p) => p.id === params.get("phase"));
  const stepIndex = Number(params.get("step")) - 1;
  const step = selected?.steps[stepIndex];
  const work = state.settings.year;
  const nextYear = String(Number(work) + 1);
  const lastYear = String(Number(work) - 1);
  const today = todayWita();
  const records = new Map(
    [...new Set(phases.flatMap((p) => p.steps.flatMap((s) => s.stages ?? [])))].map((id) => [
      id, stageRecord(state, session, id, unit, today),
    ]),
  );
  const scoped = unit ? { ...state, activities: state.activities.filter((a) => a.opdId === unit),
    reports: state.reports.filter((r) => r.opdId === unit), decisions: state.decisions.filter((d) => d.opdId === unit) } : state;
  const metrics = journeyMetrics(scoped, session);
  const allowed = (href: string) => visiblePages(session.role, [href]).length > 0;
  const select = (phase: JourneyId, scroll = false) => {
    const close = !scroll && selected?.id === phase;
    if (!scroll && !close) reveal.current = "phase";
    setQuery({ phase: close ? null : phase, step: null });
    if (scroll) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start" }));
  };
  const selectStep = (index: number) => {
    const close = index === stepIndex;
    if (!close) reveal.current = "step";
    setQuery({ step: close ? null : String(index + 1) });
  };
  const openRecord = (record: StageRecord) => {
    if (record.slots.length === 1) setDocument(record.slots[0]);
    else if (record.slots.length) setOverview(record);
  };
  const yearLabel = (id: JourneyId) =>
    ["perencanaan", "penganggaran"].includes(id)
      ? `Persiapan TA ${nextYear}`
      : id === "pelaporan"
        ? `Pertanggungjawaban TA ${lastYear}`
        : id === "pelaksanaan"
          ? `TA ${work} · persiapan TA ${nextYear}`
          : `Tahun ${work}`;
  const slotsOf = (id: JourneyId) =>
    [...new Set(journeys.find((p) => p.id === id)!.steps.flatMap((s) => s.stages ?? []))]
      .flatMap((key) => records.get(key)?.slots ?? []);
  const recordsOf = (item: JourneyStep) => (item.stages ?? []).flatMap((id) => records.get(id) ?? []);
  const stepStatus = (item: JourneyStep, slots: Slot[]) => {
    if (!item.stages) return "Dicatat di menu terkait";
    if (!slots.length) return "Dokumen tahapan belum tersedia";
    return slots.length === 1
      ? slots[0].status
      : `${slots.filter((s) => s.status === "Ditetapkan").length}/${slots.length} dokumen ditetapkan`;
  };
  const summary = (id: JourneyId) => {
    if (id === "monev") return metrics.activities
      ? `${metrics.warnings} peringatan aktif · ${metrics.onTrack} kegiatan sesuai rencana`
      : "Belum ada kegiatan pada tahun ini";
    if (id === "evaluasi") return `${metrics.submitted} laporan menunggu evaluasi · ${metrics.proposed} usulan keputusan`;
    const slots = slotsOf(id);
    return slots.length
      ? `${slots.filter((s) => s.status === "Ditetapkan").length}/${slots.length} dokumen ditetapkan`
      : "Belum ada dokumen tahapan yang dapat ditampilkan";
  };

  return (
    <section className="workflow-journey" aria-label="Alur KSKK sesuai pedoman">
      <div className="journey-intro">
        <div>
          <span className="eyebrow">DARI RENCANA HINGGA PERTANGGUNGJAWABAN</span>
          <h2>Satu alur, tanggung jawab yang jelas</h2>
          <p>Masuk akun → periksa peran dan PD → kerjakan tugas → verifikasi dan penetapan oleh pihak berwenang.</p>
        </div>
        <a className="btn" href={guidePath} target="_blank" rel="noopener noreferrer">
          <BookOpen size={16} />Buka pedoman PDF
        </a>
      </div>
      <div className="journey-context">
        <span><b>Tahun kerja {work}</b> · {roleLabel(session.role)}</span>
        <label>
          Perangkat Daerah
          <select aria-label="Perangkat Daerah alur kerja" value={unit} disabled={own} onChange={(e) => setChosenUnit(e.target.value)}>
            {!own && <option value="">Seluruh perangkat daerah</option>}
            {state.opd.filter((o) => !own || o.id === unit).map((o) => <option key={o.id} value={o.id}>{o.short}</option>)}
          </select>
        </label>
      </div>
      <p className="journey-year-note">
        N berarti tahun anggaran kegiatan. Pada tahun kerja {work}: perencanaan dan penganggaran menyiapkan TA {nextYear},
        pelaksanaan berjalan pada TA {work}, sedangkan laporan akhir mempertanggungjawabkan TA {lastYear}.
        Persiapan SK pengelola dan RUP pada Desember juga untuk TA {nextYear}.
      </p>
      <div className="journey-cards" role="group" aria-label="Tahap utama KSKK">
        {phases.map((phase) => {
          const open = selected?.id === phase.id;
          const tone = phaseTone(phase, slotsOf(phase.id), metrics);
          const Icon = icons[phase.id];
          return (
            <button type="button" key={phase.id} className={`timeline-card journey-card tone-${tone} ${open ? "open" : ""}`}
              title={phase.summary}
              aria-expanded={open}
              aria-controls={open ? "journey-detail" : undefined}
              onClick={() => select(phase.id)}>
              <span className="timeline-card-icon"><Icon size={26} strokeWidth={1.7} /></span>
              <span className="timeline-card-text">
                <small>Tahap {journeys.indexOf(phase) + 1}</small>
                <strong>{phase.title}</strong>
                <span className="timeline-date">{phaseWindow(phase, slotsOf(phase.id), work)}</span>
              </span>
              <span className="journey-card-footer">
                <span className="journey-card-status">
                  <TimelineBadge tone={tone} />
                  <span><b>{toneLabels[tone]}</b><small>{summary(phase.id)}</small></span>
                </span>
                <span className="timeline-card-toggle">{open ? "Tutup" : "Lihat alur"}<ChevronDown size={15} /></span>
              </span>
            </button>
          );
        })}
      </div>
      {!team && <div className="journey-feedback"><RotateCcw size={16} /><span>Tindakan korektif kembali ke pelaksanaan. Hasil evaluasi dan laporan menjadi masukan perencanaan berikutnya. Monev berjalan sepanjang pelaksanaan.</span></div>}
      {selected && (
        <section className="panel journey-detail" id="journey-detail" ref={detailRef} aria-label={`Rincian ${selected.title}`}>
          <div className="panel-heading">
            <div><span className="eyebrow">{yearLabel(selected.id)}</span><h2>{selected.title}</h2><p>{selected.outcome}</p></div>
          </div>
          {selected.id === "monev" && (
            <div className="journey-live" role="status">
              <strong>{metrics.activities ? `${metrics.warnings} peringatan aktif pada ${metrics.activities} kegiatan` : "Belum ada kegiatan untuk dipantau"}</strong>
              <span>{metrics.critical} kritis/terlambat · {metrics.onTrack} kegiatan sesuai rencana. Status dihitung dari kegiatan dan peringatan yang tercatat.</span>
            </div>
          )}
          {selected.id === "evaluasi" && (
            <div className="journey-live" role="status"><strong>{metrics.evaluated} dari {metrics.reports} laporan tahun {work} sudah dievaluasi</strong>
              <span>{metrics.decided} keputusan ditetapkan · {metrics.proposed} usulan menunggu keputusan Bupati.</span></div>
          )}
          <TimelineRows
            label={`Langkah ${selected.title}`}
            max={4}
            items={selected.steps.map((item, index) => {
              const open = index === stepIndex;
              const documents = recordsOf(item);
              const slots = documents.flatMap((r) => r.slots);
              // Langkah tanpa dokumen tahapan tidak punya status tercatat, jadi tanpa lencana.
              const tone = item.stages ? stepTone(slots) : null;
              return {
                id: item.title,
                content: (
                  <button type="button" className={`timeline-step ${tone ? `tone-${tone}` : ""} ${open ? "active" : ""}`}
                    title={item.actor}
                    aria-expanded={open}
                    aria-controls={open ? "journey-step" : undefined}
                    onClick={() => selectStep(index)}>
                    <TimelineIcon icon={stepIcons[selected.id][index] ?? FileText} tone={tone} label={tone ? toneLabels[tone] : undefined} />
                    <strong>{item.title}</strong>
                    <span className="timeline-date">{item.schedule ?? slotsWindow(slots)}</span>
                    <small className="timeline-status">{stepStatus(item, slots)}</small>
                    {documents.some((r) => r.waiting) && <span className="timeline-mine">Tugas Anda</span>}
                    <span className="timeline-more">
                      {open ? <ChevronUp size={11} /> : <ExternalLink size={11} />}
                      {open ? "Tutup" : "Selengkapnya"}
                    </span>
                  </button>
                ),
              };
            })}
          />
          {step && (
            <div className={`journey-step kind-${step.kind ?? "work"}`} id="journey-step" ref={stepRef} role="region" aria-label={`Langkah ${step.title}`}>
              <span className="journey-step-marker">{stepIndex + 1}</span>
              <div className="journey-step-content">
                <div className="journey-step-heading"><h3>{step.title}</h3>
                  <a href={`${guidePath}#page=${step.page}`} target="_blank" rel="noopener noreferrer" className="journey-source"><BookOpen size={13} />PDF hlm. {step.page}</a>
                </div>
                <strong className="journey-actor">{step.actor}</strong>
                <p>{step.description}</p>
                <p className="journey-timing">{step.timing}</p>
                {step.stages && <div className="journey-records">
                  {step.stages.map((id) => {
                    const record = records.get(id);
                    if (!record) return <p className="muted" key={id}>Dokumen tahapan belum tersedia.</p>;
                    const done = record.slots.filter((s) => s.status === "Ditetapkan").length;
                    return (
                      <div className="journey-record" key={id}>
                        <div><strong>{record.stage.name}</strong>
                          <span>{record.year && cycleLabel(record.stage, record.year)}{record.deadline && ` · ${date(record.deadline)}`}</span>
                          <small>{record.slots.length === 1 ? record.slots[0].status : `${done}/${record.slots.length} dokumen ditetapkan`}
                            {record.waiting && <b className="journey-mine">Tugas Anda</b>}</small>
                        </div>
                        <button className="btn" disabled={!record.slots.length} aria-label={`Buka ${record.stage.name}`} onClick={() => openRecord(record)}>
                          {record.done ? <Check size={14} /> : <FileCheck2 size={14} />}{record.slots.length > 1 ? "Lihat per PD" : "Buka dokumen"}
                        </button>
                      </div>
                    );
                  })}
                </div>}
                {step.access && allowed(step.access.href) && <Link className="btn" href={step.access.href}>{step.access.label}<ArrowRight size={14} /></Link>}
              </div>
            </div>
          )}
          {selected.steps.some((item) => item.stages) && <TimelineLegend labels={toneLabels} />}
          <div className="journey-branches" aria-label="Keputusan dan tindak lanjut">
            {selected.branches.filter((branch) => phases.some((p) => p.id === branch.to)).map((branch) => (
              <div key={branch.label}><span className="journey-branch-label"><RotateCcw size={15} />{branch.label}</span><p>{branch.description}</p>
                <button className="text-btn" onClick={() => select(branch.to, true)}>Lihat alur {journeys.find((p) => p.id === branch.to)!.title}<ArrowRight size={13} /></button>
              </div>
            ))}
          </div>
          {selected.related.some((link) => allowed(link.href)) && <nav className="journey-related" aria-label="Pekerjaan terkait">
            <strong>Pekerjaan terkait</strong>
            {selected.related.filter((link) => allowed(link.href)).map((link) => <Link className="btn" key={link.href} href={link.href}>{link.label}<ArrowRight size={13} /></Link>)}
          </nav>}
          {selected.id === "evaluasi" && <p className="journey-caveat">Pedoman menyebut empat aspek penilaian, tanpa menetapkan bobot persentase. Bobot skor mengikuti Pengaturan aplikasi; kelengkapan bukti adalah indikator bantu dan belum mewakili seluruh kepatuhan prosedural.</p>}
          {selected.id === "pelaporan" && <p className="journey-caveat">Jalur LKPD, LAKIP, LPPD, dan LKPJ berjalan sesuai jadwal masing-masing. Tanggal berbasis minggu tetap mengikuti pedoman; tanggal kalender aplikasi berfungsi sebagai pengingat.</p>}
        </section>
      )}
      <div className="journey-document-heading"><ArrowDown size={16} /><span>Rincian pengerjaan dokumen dan kotak masuk sesuai peran Anda</span></div>
      {overview?.year && <OverviewModal stage={overview.stage} year={overview.year} onClose={() => setOverview(null)} onOpen={(opdId) => {
        setDocument(overview.slots.find((s) => s.opdId === opdId) ?? null);
        setOverview(null);
      }} />}
      {document && <StageModal stageId={document.stage.id} year={document.year} opdId={document.opdId} onClose={() => setDocument(null)} />}
    </section>
  );
}
