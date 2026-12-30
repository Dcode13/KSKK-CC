"use client";
import { reviewerFor } from "@/lib/kskk/reviewers";
import type { ReactNode } from "react";
import { useStore } from "./store";
import { ActionSummary } from "./workflow";
import { ReviewerDashboard } from "./reviewer-dashboard";
import { SubmissionDashboard } from "./submission-dashboard";
import {
  BudgetProgress,
  CriticalWarnings,
  Hero,
  LhpCard,
  Metrics,
  Ranking,
  RecentPdUpdates,
  RealisasiCard,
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

/**
 * Kartu pendukung per peran, sesudah daftar tindakan dan ringkasan kinerja. Setiap peran hanya melihat
 * hal yang menjadi tanggung jawabnya: paling banyak dua kartu sebaris, dua baris untuk pimpinan dan administrator.
 */
function RoleCards({ role }: { role: string }) {
  switch (role) {
    case "Sekretaris Daerah":
      return (
        <>
          <Row>
            <RenjaProgress />
            <ReportsCard />
          </Row>
          <Row>
            <Ranking />
            <Ranking lowest />
          </Row>
        </>
      );
    case "Bappeda":
      return (
        <Row>
          <RenjaProgress />
          <RkpdProgress />
        </Row>
      );
    case "BPKAD/TAPD":
      return (
        <Row>
          <BudgetProgress />
          <RealisasiCard />
        </Row>
      );
    case "Inspektorat/APIP":
      return (
        <Row>
          <LhpCard />
          <CriticalWarnings />
        </Row>
      );
    case "Kepala OPD":
      return (
        <Row>
          <ReportsCard />
          <RenjaProgress />
        </Row>
      );
    case "Operator OPD":
      return (
        <Row>
          <RenjaProgress />
          <CriticalWarnings />
        </Row>
      );
    case "Tim Penyusun Renja":
      // Tim hanya menyusun dokumen Renja PD-nya.
      return (
        <Row>
          <RenjaProgress />
        </Row>
      );
    case "Admin KSKK":
      return (
        <>
          <Row>
            <CriticalWarnings />
            <ReportsCard />
          </Row>
          <Row>
            <Ranking />
            <Ranking lowest />
          </Row>
        </>
      );
    default:
      return null;
  }
}

/** Dasbor: tindakan yang menunggu lebih dulu, lalu ringkasan kinerja, lalu kartu peran. */
export function Dashboard() {
  const { session } = useStore();
  const role = session?.role ?? "";
  const reviewer = reviewerFor(role);
  if (session && (reviewer || role === "Pimpinan Daerah")) {
    return (
      <div className="dashboard-v2" data-role={role}>
        {reviewer ? <ReviewerDashboard key={role} profile={session} reviewer={reviewer} /> : <SubmissionDashboard profile={session} />}
      </div>
    );
  }
  return (
    <div className="dashboard-v2" data-role={role}>
      <Hero />
      <Row>
        <ActionSummary />
      </Row>
      {role !== "Tim Penyusun Renja" && <Metrics />}
      {["Kepala OPD", "Operator OPD"].includes(role) && <RecentPdUpdates />}
      <RoleCards role={role} />
    </div>
  );
}
