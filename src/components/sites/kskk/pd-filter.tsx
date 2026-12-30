"use client";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { crossOpd } from "@/lib/kskk/workflow";
import type { Organization } from "@/lib/supabase/types";
import navigation from "./navigation.json";
import { useStore } from "./store";

const pdSections = new Set(navigation
  .filter((entry) => entry.group !== "Sistem")
  .flatMap((entry) => entry.children?.map((link) => link.href) ?? []));

const PdContext = createContext<{
  unit: string;
  setUnit: (id: string) => void;
  shared: boolean;
  locked: boolean;
  opd: Organization[];
  options: Organization[];
} | null>(null);

// Pilihan mengikuti pengguna selama sesi di tab ini, termasuk saat halaman dimuat ulang.
export function PdScope({ module, children }: { module: string; children: ReactNode }) {
  const { state, session, selectedPd, setSelectedPd } = useStore();
  const params = useSearchParams();
  const section = params.get("section");
  const shared = section
    ? pdSections.has(`/${module}?section=${section}`)
    : ["monitoring", "early-warning", "evaluasi", "scorecard", "laporan", "monev",
       "perencanaan", "apip", "pengadaan", "alur-kerja", "kotak-masuk",
       "tahapan-perencanaan", "tahapan-pelaksanaan"].includes(module);
  const selected = shared && state.opd.some((o) => o.id === selectedPd) ? selectedPd : "";
  const recap = module === "evaluasi" && params.get("tab") === "rekap";
  // Rekap memakai ?unit=, halaman lain menggunakan ?opd=. Tautan hanya boleh memilih PD yang tersedia.
  const requested = (recap ? params.get("unit") : null) ?? params.get("opd");
  const linked = shared ? state.opd.find((o) => o.id === requested)?.id : undefined;
  const locked = !crossOpd(session);
  const unit = locked ? session?.opdId ?? "" : linked ?? selected;

  useEffect(() => {
    if (!locked && linked) setSelectedPd(linked);
  }, [locked, linked, setSelectedPd]);

  function setUnit(id: string) {
    if (locked) return;
    setSelectedPd(id);
    if (requested !== null && !recap) {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("opd", id);
      else url.searchParams.delete("opd");
      window.history.replaceState(null, "", url);
    }
  }

  const opd = unit || locked ? state.opd.filter((o) => o.id === unit) : state.opd;
  const options = locked ? opd : state.opd;
  return (
    <PdContext.Provider value={{ unit, setUnit, shared, locked, opd, options }}>
      {children}
    </PdContext.Provider>
  );
}

export function usePdFilter() {
  const context = useContext(PdContext);
  if (!context) throw new Error("PdScope required");
  return context;
}

export function PdSelect({ label = "Perangkat Daerah", all = "Semua PD", onChange }: {
  label?: string;
  all?: string;
  onChange?: () => void;
}) {
  const { unit, setUnit, locked, options } = usePdFilter();
  return (
    <select
      aria-label={label}
      value={unit}
      disabled={locked}
      onChange={(e) => {
        setUnit(e.target.value);
        onChange?.();
      }}
    >
      {!locked && <option value="">{all}</option>}
      {options.map((o) => <option key={o.id} value={o.id}>{o.short}</option>)}
    </select>
  );
}
