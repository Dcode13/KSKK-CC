"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, CalendarDays, ChevronRight, FileCheck2 } from "lucide-react";
import { apbdPhases, apbdInstrumentHref, type ApbdCheck } from "@/lib/kskk/apbd";
import { findGroup } from "@/lib/kskk/monev-catalog";
import { useStore } from "./store";
import { PdSelect, usePdFilter } from "./pd-filter";
import { PageHeader } from "./shared";
import { ApbdEntries } from "./apbd-entries";

export function ApbdPage({ planning }: { planning: boolean }) {
  const { state, session } = useStore();
  const { unit } = usePdFilter();
  const params = useSearchParams();
  const phases = apbdPhases.filter((p) => p.id.startsWith(planning ? "P" : "L"));
  const phase = phases.find((p) => p.id === params.get("tahap")) ?? phases[0];
  const path = planning ? "/tahapan-perencanaan" : "/tahapan-pelaksanaan";
  const entries = state.apbdEntries.filter((e) => !unit || e.opdId === unit);
  const submitted = entries.filter((e) => e.status !== "Draf" && e.checkCode.startsWith(phase.id + "."));
  const orgs = new Set(submitted.map((e) => e.opdId));
  const total = submitted.length;
  if (session?.role === "Tim Penyusun Renja") return <p>Pengisian siklus APBD tersedia untuk Kepala dan Operator PD.</p>;

  return ( 
    <>
      <PageHeader
        title={planning ? "Tahapan Perencanaan" : "Tahapan Pelaksanaan"}
        description={planning ? "Siklus perencanaan APBD 2028 · Disusun pada 2027" : "Siklus pelaksanaan APBD 2027 · Januari–Desember 2027"}
        actions={<div className="apbd-unit"><label>Perangkat Daerah<PdSelect /></label></div>}
      />
      {!state.apbdAvailable && <p role="alert" className="info-banner">Penyimpanan belum tersedia. Administrator perlu menjalankan migrasi 202612300001 di Supabase.</p>}
      <div className="apbd-layout">
        <nav aria-label="Siklus APBD" className="panel apbd-phases">
          {phases.map((p) => {
            const count = entries.filter((e) => e.checkCode.startsWith(p.id + ".")).length;
            return (
              <Link key={p.id} aria-current={phase.id === p.id ? "step" : undefined}
                href={`${path}?tahap=${p.id}${unit ? "&opd=" + encodeURIComponent(unit) : ""}`} scroll={false}>
                <b>{p.id}</b>
                <span>{p.title}<small>{p.period}{count > 0 && ` · ${count} isian`}</small></span>
                <ChevronRight size={16} />
              </Link>
            );
          })}
        </nav>
        <div key={phase.id} className="apbd-content">
          <section className="panel apbd-overview">
            <div className="apbd-row">
              <span><CalendarDays size={16} />{phase.period} 2027</span>
              <span>{!unit && `${orgs.size}/${state.opd.length} PD · `}{total} pengajuan · {submitted.filter((e) => e.status === "Terverifikasi").length} terverifikasi</span>
            </div>
            <h2>{phase.id} · {phase.title}</h2>
            <dl>
              <div><dt>Pelaksana</dt><dd>{phase.executor}</dd></div>
              <div><dt>Pengawas</dt><dd>{phase.supervisor}</dd></div>
              <div><dt>Validator</dt><dd>{phase.validator}</dd></div>
            </dl>
          </section>
          {session?.role === "Admin KSKK" && !unit && <p className="muted">Pilih satu perangkat daerah untuk mengisi subkegiatan.</p>}
          {phase.checks.map((check) => (
            <section key={check.code} id={`titik-${check.code}`} className="panel apbd-point">
              <div className="apbd-row">
                <b>{check.code} · {check.reportYear ? check.cycle : "Subkegiatan dan indikator"}</b>
                <span className="apbd-date">Pantau {check.date} 2027</span>
              </div>
              <h3>{check.activities.join(" · ")}</h3>
              <p>{check.target}</p>
              <div className="apbd-proof">
                <FileCheck2 size={17} /><p><b>Bukti (MOV)</b> · {check.evidence}</p>
              </div>
              <ApbdEntries check={check} collect />
              <InstrumentLinks check={check} unit={unit} />
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

function InstrumentLinks({ check, unit }: { check: ApbdCheck; unit: string }) {
  return (
    <nav className="apbd-links" aria-label={`Instrumen Monev ${check.code}`}>
      <b>Instrumen Monev</b>
      {check.steps.map((id) => (
        <Link key={id} href={apbdInstrumentHref(check.code, id, unit)}>
          {id} · {findGroup(id.slice(0, 6))?.group.title}<ArrowUpRight size={14} />
        </Link>
      ))}
    </nav>
  );
}
