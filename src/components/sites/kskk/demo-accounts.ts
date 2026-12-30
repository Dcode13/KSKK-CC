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
  // Satu pejabat satu akun: Kepala PD yang memeriksa memakai akun Kepala PD-nya.
  const reviewerUsernames: Record<Reviewer["office"], string> = {
    "Kepala Bapperida": "kepala.bappeda",
    "Kepala Badan Keuangan": "kepala.bpkad",
    "Kabag PBJ": "kabanpbj",
    "Asisten Pemerintahan dan Kesra": "asistenkesra",
    "Kepala BKPSDM": "kepala.bkpsdm",
    "Asisten Administrasi dan Umum": "asistenumum",
    "Inspektur Daerah": "kepala.inspektorat",
  };
  const examiners = [...new Set(reviewers.map((r) => r.office))]
    .map((office) => {
      // Nomor Monev 1–9 sama dengan nomor dimensi di menu samping.
      const numbers = reviewers.filter((r) => r.office === office).map((r) => Number(r.code.slice(1)));
      return { username: reviewerUsernames[office], label: `Monev ${numbers.join(" & ")} · ${office}` };
    });
  const examines = new Set(examiners.map((account) => account.username));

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
      accounts: examiners,
    },
    {
      label: "Kepala perangkat daerah lainnya",
      accounts: accounts(true).filter((account) => !examines.has(account.username)),
    },
    {
      label: "Operator perangkat daerah",
      accounts: accounts(false),
    },
  ];
  return { suffix, groups };
}
