import { Suspense } from "react";
import { WorkoutWorkspace } from "@/components/workouts/workout-workspace";

export default function WorkoutsPage() {
  return (
    // WorkoutWorkspace historically read `?start=` here (requiring a Suspense
    // boundary), but that deep-link now lives on /workouts/active. Keep the
    // boundary harmless for future searchParam use.
    <Suspense fallback={<div className="min-h-dvh bg-[#0a0c10]" />}>
      <WorkoutWorkspace />
    </Suspense>
  );
}
