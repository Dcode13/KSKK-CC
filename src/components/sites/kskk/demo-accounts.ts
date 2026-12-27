import { reviewers, type Reviewer } from "@/lib/kskk/reviewers";
import organizations from "./opd.json";

type DemoAccount = { username: string; label: string; domain?: string };
type DemoGroup = {
  label: string;
  accounts: DemoAccount[];
};

export type DemoLogin = { suffix: string; sotkSuffix?: string; groups: DemoGroup[] };

// Simpan alias login lama walaupun nama perangkat daerah berubah.
const legacy = new Set(["bpkad", "bappeda", "kesehatan", "kominfo", "pupr", "pendidikan", "perhubungan", "inspektorat"]);
const heads: Record<string, string> = {
  setda: "Sekretaris Daerah (Kepala PD Setda)",
  setwan: "Sekretaris DPRD",
  inspektorat: "Inspektur Daerah",
};

export function demoLogin(): DemoLogin | undefined {
  const suffix = process.env.NEXT_PUBLIC_DEMO_LOGIN_SUFFIX;
  if (!suffix) return;

  const sotkSuffix = process.env.NEXT_PUBLIC_DEMO_SOTK_SUFFIX;
  const departments = organizations
    .filter((o) => legacy.has(o.id) || sotkSuffix)
    .sort((a, b) => a.sotkNo - b.sotkNo);
  const accounts = (head: boolean) => departments.map(({ id, short, name }) => {
    const unit = id === "pendidikan" ? name : short;
    const prefix = legacy.has(id) && id !== "bpkad" && id !== "bappeda" ? "" : "operator.";
    return {
      username: head ? `kepala.${id}` : prefix + id,
      domain: legacy.has(id) ? undefined : "kskk.example.test",
      label: head ? heads[id] ?? `Kepala ${unit}` : `Operator ${unit}`,
    };
  });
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
      label: "Kepala perangkat daerah",
      accounts: accounts(true),
    },
    {
      label: "Operator perangkat daerah",
      accounts: accounts(false),
    },
    {
      label: "Pemeriksa Instrumen Monev",
      accounts: reviewers.map(({ code, title }) => ({
        username: reviewerUsernames[code],
        label: `${code} · ${title}`,
      })),
    },
  ];
  return { suffix, sotkSuffix, groups };
}
