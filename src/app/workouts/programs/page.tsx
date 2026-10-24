import { Suspense } from "react";

import { ProgramLibrary } from "@/components/programs/program-library";

export default function ProgramsPage() {
  return (
    // ProgramLibrary reads ?program= (useSearchParams needs a boundary).
    <Suspense fallback={<div className="min-h-dvh bg-[#0a0c10]" />}>
      <ProgramLibrary />
    </Suspense>
  );
}
