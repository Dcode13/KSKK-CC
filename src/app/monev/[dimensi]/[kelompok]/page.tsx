import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CommandCenter } from "@/components/sites/kskk/command-center";
import { MonevPage } from "@/components/sites/kskk/monev";
import { dimensions, findGroup, monevHref, type MonevStep } from "@/lib/kskk/monev-catalog";
import steps from "@/lib/kskk/monev-steps.json";

type Params = { dimensi: string; kelompok: string };
export function generateStaticParams(): Params[] {
  return dimensions.flatMap((dimension) =>
    dimension.groups.map((group) => ({ dimensi: dimension.slug, kelompok: group.slug })),
  );
}
export default async function Page({ params }: { params: Promise<Params> }) {
  const found = findGroup(await params);
  if (!found) notFound();
  const { dimension, group } = found;
  return (
    <Suspense>
      <CommandCenter module="monev" path={monevHref(dimension, group)}>
        <MonevPage id={group.id} steps={(steps as Record<string, MonevStep[]>)[group.id]} />
      </CommandCenter>
    </Suspense>
  );
}
