import { Suspense } from "react";
import { CommandCenter } from "@/components/sites/kskk/command-center";
export default function Page() {
  return (
    <Suspense>
      <CommandCenter module="dashboard" />
    </Suspense>
  );
}
