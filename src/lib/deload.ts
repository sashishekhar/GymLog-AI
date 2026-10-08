/**
 * Scheduled deload weeks. Pure helpers shared by the deload API (validation),
 * the session route (applying the cut when a workout starts) and the UI.
 *
 * A deload keeps the movements and rep targets but drops sets, takes weight
 * off and lowers the effort target, so the lifter recovers without losing the
 * groove. Dates are the user's calendar days (YYYY-MM-DD), compared as
 * strings — ISO dates sort correctly.
 */
import { snapWeight } from "./training";

export const DELOAD_VOLUME_CUTS = [30, 40, 50] as const;
export const DELOAD_INTENSITY_CUTS = [0, 10, 20] as const;
/** RPE target during a deload, so next-set suggestions stay easy. */
export const DELOAD_MAX_RPE = 7;

export interface DeloadWindow {
  id: string;
  startDate: string;
  endDate: string;
  volumeCut: number;
  intensityCut: number;
}

/** The deload covering `dayKey` (user's today), if any. */
export function activeDeload<T extends DeloadWindow>(
  deloads: T[],
  dayKey: string,
): T | null {
  return (
    deloads.find((d) => d.startDate <= dayKey && dayKey <= d.endDate) ?? null
  );
}

/** Inclusive end date for a deload of `weeks` starting on `startDate`. */
export function deloadEndDate(startDate: string, weeks: number): string {
  const [y, m, d] = startDate.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1, d + weeks * 7 - 1));
  return end.toISOString().slice(0, 10);
}

/** Two inclusive date ranges overlap. */
export function overlaps(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

export interface PlanTargets {
  targetSets: number | null;
  targetWeightKg: number | null;
  targetRpe: number | null;
}

/**
 * The deload version of an exercise's plan: fewer sets (never below 1),
 * lighter weight (snapped to plates), and an effort cap of RPE 7.
 */
export function applyDeload(
  plan: PlanTargets,
  deload: Pick<DeloadWindow, "volumeCut" | "intensityCut">,
  equipment: string | null | undefined,
): PlanTargets {
  return {
    targetSets: plan.targetSets
      ? Math.max(1, Math.round(plan.targetSets * (1 - deload.volumeCut / 100)))
      : null,
    targetWeightKg:
      plan.targetWeightKg && deload.intensityCut > 0
        ? snapWeight(
            plan.targetWeightKg * (1 - deload.intensityCut / 100),
            equipment,
          )
        : plan.targetWeightKg,
    targetRpe: Math.min(plan.targetRpe ?? DELOAD_MAX_RPE, DELOAD_MAX_RPE),
  };
}
