import { RoutinesManager } from "@/components/routines/routines-manager";
import { TrainingAdjustments } from "@/components/routines/training-adjustments";

export default function RoutinesPage() {
  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28 text-white">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <RoutinesManager />
        <TrainingAdjustments />
      </section>
    </main>
  );
}
