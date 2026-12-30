import { reviewers, type Reviewer } from "@/lib/kskk/reviewers";
import organizations from "./opd.json";

type DemoAccount = { username: string; label: string };
type DemoGroup = {
  label: string;
  accounts: DemoAccount[];
};

export type DemoLogin = { suffix: string; groups: DemoGroup[] };

// bpkad@ dan bappeda@ sudah dipakai akun tingkat kabupaten.
const prefixedOperators = new Set(["bpkad", "bappeda"]);
const heads: Record<string, string> = {
  setda: "Sekretaris Daerah (Kepala PD Setda)",
  setwan: "Sekretaris DPRD",
  inspektorat: "Inspektur Daerah",
};

export function demoLogin(): DemoLogin | undefined {
  const suffix = process.env.NEXT_PUBLIC_DEMO_LOGIN_SUFFIX;
  if (!suffix) return;

  const departments = organizations.slice()
    .sort((a, b) => a.sotkNo - b.sotkNo);
  const accounts = (head: boolean) => departments.map(({ id, short, name }) => {
    const unit = id === "pendidikan" ? name : short;
    const prefix = prefixedOperators.has(id) ? "operator." : "";
    return {
      username: head ? `kepala.${id}` : prefix + id,
      label: head ? heads[id] ?? `Kepala ${unit}` : `Operator ${unit}`,
    };
  });
  // Akun pemeriksa terpisah dari akun Kepala PD, satu akun untuk setiap dimensi.
  const reviewerUsernames: Record<Reviewer["code"], string> = {
    D01: "bappedaperencanaan",
    D02: "keuangananggaran",
    D03: "kabanpbj",
    D04: "asistenkesra",
    D05: "kepalabkpp",
    D06: "keuanganbmd",
    D07: "asistenumum",
    D08: "inspekturdaerah",
    D09: "bappedapelaporan",
  };

  const groups: DemoGroup[] = [
    {
      label: "Tingkat kabupaten",
      accounts: [
        { username: "admin", label: "Administrator Sistem" },
        { username: "bupati", label: "Bupati" },
        { username: "sekda", label: "Sekretaris Daerah" },
        { username: "bappeda", label: "Bapperida" },
        { username: "bpkad", label: "Badan Keuangan / TAPD" },
        { username: "apip", label: "Inspektorat/APIP" },
      ],
    },
    {
      label: "Pemeriksa Instrumen Monev",
      // Nomor Monev 1–9 sama dengan nomor dimensi di menu samping.
      accounts: reviewers.map(({ code, office }) => ({
        username: reviewerUsernames[code], label: `Monev ${Number(code.slice(1))} · ${office}`,
      })),
    },
    {
      label: "Kepala perangkat daerah",
      accounts: accounts(true),
    },
    {
      label: "Operator perangkat daerah",
      accounts: accounts(false),
    },
  ];
  return { suffix, groups };
}
