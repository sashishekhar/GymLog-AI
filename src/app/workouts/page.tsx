import { Suspense } from "react";
import { WorkoutWorkspace } from "@/components/workouts/workout-workspace";

export default function WorkoutsPage() {
  return (
    // WorkoutWorkspace calls useSearchParams() to consume `/workouts?start=`,
    // which requires a Suspense boundary during static rendering.
    <Suspense fallback={<div className="min-h-dvh bg-[#0a0c10]" />}>
      <WorkoutWorkspace />
    </Suspense>
  );
}
