import { redirect } from "next/navigation";

import { SharedRoutine } from "@/components/programs/shared-routine";
import { shareCodeSchema } from "@/lib/schemas";
import { sharedRoutineProgramSlug } from "@/lib/template-import";

/**
 * A shared-routine link. Sign-in is required (middleware). An unchanged
 * built-in program opens straight on its Programs page instead of as a copy.
 */
export default async function SharedRoutinePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (shareCodeSchema.safeParse(code).success) {
    const program = await sharedRoutineProgramSlug(code);
    if (program) redirect(`/workouts/programs?program=${program}`);
  }
  return <SharedRoutine code={code} />;
}
