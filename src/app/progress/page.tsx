import Link from "next/link";
import { Trophy } from "lucide-react";
import { GlassCard } from "@/components/ui/glass-card";
import WeightLog from "@/components/progress/WeightLog";
import BodyMeasurementLog from "@/components/progress/BodyMeasurementLog";

const ProgressPage = () => {
  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <Link
          href="/dashboard"
          className="text-sm font-semibold text-[#eeff00] transition hover:opacity-80"
        >
          ← Back to dashboard
        </Link>

        <div className="mt-3 mb-8">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Progress tracking
          </h1>
          <p className="mt-3 text-sm text-[#94a3b8]">
            Track body weight, body measurements, and review your trend history
            in one place.
          </p>
        </div>

        <div className="mb-8 grid gap-4 md:grid-cols-3">
          <GlassCard hover={false} className="p-4">
            <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
              WEIGHT TREND
            </p>
            <p className="font-heading mt-2 text-2xl font-bold text-white">
              Daily logs
            </p>
            <p className="mt-1 text-sm text-[#94a3b8]">
              Keep a consistent record of your body weight over time.
            </p>
          </GlassCard>
          <GlassCard hover={false} className="p-4">
            <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
              BODY MEASUREMENTS
            </p>
            <p className="font-heading mt-2 text-2xl font-bold text-white">
              Track progress
            </p>
            <p className="mt-1 text-sm text-[#94a3b8]">
              Monitor chest, waist, arms, thighs, and shoulders.
            </p>
          </GlassCard>
          <GlassCard hover={false} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                  PRS
                </p>
                <p className="font-heading mt-2 text-2xl font-bold text-white">
                  Personal records
                </p>
                <p className="mt-1 text-sm text-[#94a3b8]">
                  Jump into your strength history whenever you want.
                </p>
              </div>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
                <Trophy className="h-5 w-5 text-[#eeff00]" />
              </div>
            </div>
            <Link
              href="/progress/prs"
              className="glass-button-lime mt-4 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold"
            >
              View PRs
            </Link>
          </GlassCard>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <GlassCard hover={false}>
            <WeightLog />
          </GlassCard>
          <GlassCard hover={false}>
            <BodyMeasurementLog />
          </GlassCard>
        </div>
      </div>
    </main>
  );
};

export default ProgressPage;
