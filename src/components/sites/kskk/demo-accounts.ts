import { reviewers, type Reviewer } from "@/lib/kskk/reviewers";

type DemoGroup = {
  label: string;
  accounts: { username: string; label: string; disabled?: boolean }[];
};

export type DemoLogin = { suffix: string; groups: DemoGroup[] };

export function demoLogin(): DemoLogin | undefined {
  const suffix = process.env.NEXT_PUBLIC_DEMO_LOGIN_SUFFIX;
  if (!suffix) return;

  const departments = [
    ["bpkad", "BPKAD"],
    ["bappeda", "Bappeda"],
    ["kesehatan", "Dinas Kesehatan"],
    ["kominfo", "Dinas Kominfo"],
    ["pupr", "Dinas PUPR"],
    ["pendidikan", "Dinas Pendidikan dan Kebudayaan"],
    ["perhubungan", "Dinas Perhubungan"],
    ["inspektorat", "Inspektorat Daerah"],
  ];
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
        { username: "tim", label: "Tim Pengendali KSKK (nonaktif)", disabled: true },
        { username: "bupati", label: "Bupati" },
        { username: "sekda", label: "Sekretaris Daerah" },
        { username: "bappeda", label: "Bappeda" },
        { username: "bpkad", label: "BPKAD/TAPD" },
        { username: "apip", label: "Inspektorat/APIP" },
      ],
    },
    {
      label: "Kepala perangkat daerah",
      accounts: departments.map(([id, name]) => ({
        username: `kepala.${id}`,
        label: `Kepala ${name}`,
      })),
    },
    {
      label: "Operator perangkat daerah",
      accounts: departments.map(([id, name]) => ({
        username: id === "bpkad" || id === "bappeda" ? `operator.${id}` : id,
        label: `Operator ${name}`,
      })),
    },
    {
      label: "Pemeriksa Instrumen Monev",
      accounts: reviewers.map(({ code, title }) => ({
        username: reviewerUsernames[code],
        label: `${code} · ${title}`,
      })),
    },
  ];
  return { suffix, groups };
}
