import phases from "./siklus-apbd-2027.json";
import { findGroup, monevHref } from "./monev-catalog";
import { reviewers } from "./reviewers";

export const apbdPhases = phases.map((phase) => ({
  ...phase,
  checks: phase.checks.map((check, i) => ({
    ...check,
    code: `${phase.id}.${i + 1}`,
    phase,
    cycle: check.reportYear ? `Pelaporan TA ${check.reportYear}`
      : phase.id.startsWith("P") ? "Perencanaan TA 2028" : "Pelaksanaan TA 2027",
    reviewers: [...new Set(check.steps.map((step) => step.slice(0, 3)))].map(
      (code) => reviewers.find((reviewer) => reviewer.code === code)!,
    ),
  })),
}));

export const apbdChecks = apbdPhases.flatMap((phase) => phase.checks);
export type ApbdCheck = (typeof apbdChecks)[number];
export const checkByCode = new Map(apbdChecks.map((check) => [check.code, check]));

export function apbdPhaseHref(phase: string, opdId: string) {
  const path = phase.startsWith("P") ? "tahapan-perencanaan" : "tahapan-pelaksanaan";
  return `/${path}?tahap=${phase}${opdId ? "&opd=" + encodeURIComponent(opdId) : ""}`;
}

export function apbdHref(code: string, opdId: string) {
  return apbdPhaseHref(code.split(".")[0], opdId) + "#titik-" + code;
}

export function apbdInstrumentHref(code: string, step: string, opdId: string) {
  const { dimension, group } = findGroup(step.slice(0, 6))!;
  const params = new URLSearchParams({ apbd: code, langkah: step });
  if (opdId) params.set("opd", opdId);
  return `${monevHref(dimension, group)}?${params}#pantau-${step}-${code}`;
}
