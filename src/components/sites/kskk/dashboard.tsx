"use client";
import { reviewerFor } from "@/lib/kskk/reviewers";
import type { ReactNode } from "react";
import { useStore } from "./store";
import { ActionSummary } from "./workflow";
import {
  Agenda,
  BudgetProgress,
  CriticalWarnings,
  DecisionsCard,
  EarlyWarningCounts,
  Hero,
  LhpCard,
  Metrics,
  PerformanceStatus,
  Ranking,
  RecentPdUpdates,
  RealisasiCard,
  RenjaMatrix,
  RenjaProgress,
  ReportsCard,
  RkpdProgress,
} from "./dashboard-blocks";

function Row({ children }: { children: ReactNode[] | ReactNode }) {
  const count = Array.isArray(children) ? children.length : 1;
  return (
    <section className={`dashboard-v2-grid cols-${Math.min(count, 3)}`}>
      {children}
    </section>
  );
}

/** Susunan kartu dashboard per peran: tiap peran melihat pekerjaan dan keputusan yang menjadi tanggung jawabnya. */
function RoleLayout({ role }: { role: string }) {
  if (reviewerFor(role)) return <Row><ActionSummary /></Row>;
  switch (role) {
    case "Pimpinan Daerah":
      return (
        <>
          <Row>
            <ActionSummary />
            <RenjaProgress />
          </Row>
          <Row>
            <Ranking />
            <Ranking lowest />
            <DecisionsCard />
          </Row>
          <Row>
            <ReportsCard />
            <CriticalWarnings />
          </Row>
        </>
      );
    case "Sekretaris Daerah":
      return (
        <>
          <Row>
            <RenjaProgress />
            <ActionSummary />
          </Row>
          <Row>
            <RenjaMatrix />
          </Row>
          <Row>
            <PerformanceStatus />
            <ReportsCard />
            <DecisionsCard />
          </Row>
          <Row>
            <Ranking />
            <Ranking lowest />
          </Row>
        </>
      );
    case "Bappeda":
      return (
        <>
          <Row>
            <ActionSummary />
            <RenjaProgress />
          </Row>
          <Row>
            <RenjaMatrix />
          </Row>
          <Row>
            <RkpdProgress />
            <RealisasiCard />
          </Row>
        </>
      );
    case "BPKAD/TAPD":
      return (
        <>
          <Row>
            <ActionSummary />
            <BudgetProgress />
          </Row>
          <Row>
            <RealisasiCard />
            <PerformanceStatus />
            <EarlyWarningCounts />
          </Row>
          <Row>
            <Ranking />
            <Ranking lowest />
          </Row>
        </>
      );
    case "Inspektorat/APIP":
      return (
        <>
          <Row>
            <ActionSummary />
            <LhpCard />
          </Row>
          <Row>
            <CriticalWarnings />
            <Ranking lowest />
          </Row>
        </>
      );
    case "Kepala OPD":
      return (
        <>
          <Row>
            <ActionSummary />
            <ReportsCard />
          </Row>
          <Row>
            <RenjaProgress />
            <CriticalWarnings />
          </Row>
          <Row>
            <EarlyWarningCounts />
            <Agenda />
          </Row>
        </>
      );
    case "Tim Penyusun Renja":
      // Tim hanya menyusun dokumen Renja PD-nya: tugas dan progres Renja.
      return (
        <Row>
          <ActionSummary />
          <RenjaProgress />
        </Row>
      );
    case "Operator OPD":
      return (
        <>
          <Row>
            <ActionSummary />
            <RenjaProgress />
          </Row>
          <Row>
            <EarlyWarningCounts />
            <CriticalWarnings />
            <Agenda />
          </Row>
        </>
      );
    default:
      // Admin KSKK: pengendalian seluruh siklus.
      return (
        <>
          <Row>
            <ActionSummary />
            <CriticalWarnings />
          </Row>
          <Row>
            <RenjaProgress />
            <ReportsCard />
          </Row>
          <Row>
            <PerformanceStatus />
            <RealisasiCard />
            <EarlyWarningCounts />
          </Row>
          <Row>
            <Ranking />
            <Ranking lowest />
            <Agenda />
          </Row>
        </>
      );
  }
}

export function Dashboard() {
  const { state, session } = useStore();
  return (
    <div className="dashboard-v2" data-role={session?.role ?? ""}>
      <Hero />
      {!reviewerFor(session?.role) && <Metrics />}
      {["Pimpinan Daerah", "Kepala OPD", "Operator OPD"].includes(session?.role ?? "") && (
        <RecentPdUpdates />
      )}
      <RoleLayout role={session?.role ?? ""} />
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
