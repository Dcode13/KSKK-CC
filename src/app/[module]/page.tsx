import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CommandCenter } from "@/components/sites/kskk/command-center";
const modules = [
  "login",
  "dashboard",
  "kotak-masuk",
  "persetujuan",
  "alur-kerja",
  "kalender",
  "tahapan-perencanaan",
  "tahapan-pelaksanaan",
  "evaluasi",
  "perencanaan",
  "monitoring",
  "pengadaan",
  "early-warning",
  "apip",
  "opd",
  "scorecard",
  "laporan",
  "pengaturan",
];
export function generateStaticParams() {
  return modules.map((module) => ({ module }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module } = await params;
  if (!modules.includes(module)) notFound();
  return (
    <Suspense>
      <CommandCenter module={module} />
    </Suspense>
  );
}
