/**
 * Autoregulation: adjust the next set from how hard the last one actually
 * was. Pure and instant — no AI call mid-workout — and shared by the active
 * workout screen (next-set suggestion) and the session route (% of 1RM).
 *
 * The maths is the RPE chart popularised by Reactive Training Systems: the
 * % of 1RM you can lift depends only on "reps + reps left in the tank".
 * 5 reps @ RPE 8 (2 left) and 7 reps @ RPE 10 (0 left) are both 7 reps to
 * failure → 81.1% of 1RM. So a logged set gives today's estimated 1RM, and
 * that gives the weight for any target reps @ RPE.
 */
import {
  estimate1RM,
  RPE_VALUES,
  snapWeight,
  weightIncrement,
} from "./training";

/**
 * % of 1RM by total reps to failure (reps + RIR), from 1 to 16 in half-rep
 * steps — the RTS chart flattened (each chart row is this list shifted).
 */
const PERCENT_BY_REPS_TO_FAILURE = [
  100, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, 83.7, 82.4, 81.1,
  79.9, 78.6, 77.4, 76.2, 75.1, 73.9, 72.3, 70.7, 69.4, 68.0, 66.7, 65.3, 64.0,
  62.6, 61.3, 59.9, 58.6, 57.4,
];

/** The chart is validated up to 12 reps; beyond that it's guesswork. */
export const MAX_CHART_REPS = 12;
/** Target effort when the plan doesn't say: 2 reps in reserve. */
export const DEFAULT_TARGET_RPE = 8;
/** Never swing more than this between consecutive sets (bad RPE calls). */
const MAX_SET_CHANGE = 0.1;

const isChartRpe = (rpe: number) =>
  (RPE_VALUES as readonly number[]).includes(rpe);

/** Fraction of 1RM for `reps` @ `rpe`, or null outside the chart. */
export function percentOfMax(reps: number, rpe: number): number | null {
  if (!Number.isInteger(reps) || reps < 1 || reps > MAX_CHART_REPS) return null;
  if (!isChartRpe(rpe)) return null;
  const toFailure = reps + (10 - rpe);
  const index = Math.round((toFailure - 1) * 2);
  const percent = PERCENT_BY_REPS_TO_FAILURE[index];
  return percent === undefined ? null : percent / 100;
}

/** Today's estimated 1RM from one set, using its RPE when it has one. */
export function setE1rm(set: {
  weightKg: number;
  reps: number;
  rpe?: number | null;
}): number | null {
  if (!(set.weightKg > 0) || !(set.reps > 0)) return null;
  if (set.rpe != null) {
    const pct = percentOfMax(set.reps, set.rpe);
    if (pct) return set.weightKg / pct;
  }
  // No usable RPE: assume the set was taken close to failure (Epley).
  return estimate1RM(set.weightKg, set.reps);
}

/**
 * A starting weight for "N% of 1RM", rounded to the NEAREST loadable weight.
 * (Rounding down turned 75% of a 123 kg max into 90 kg — really 73%; the
 * nearest plate, 92.5 kg, is within a fraction of a percent.)
 */
export function weightForPercent(
  e1rm: number,
  percent: number,
  equipment: string | null | undefined,
): number {
  return snapWeight((e1rm * percent) / 100, equipment);
}

export interface SetTarget {
  repsMin?: number | null;
  repsMax?: number | null;
  rpe?: number | null;
  /** Planned starting weight (template kg, or resolved % of 1RM). */
  weightKg?: number | null;
  sets?: number | null;
}

export interface LoggedSet {
  weightKg: number | null;
  reps: number | null;
  rpe: number | null;
}

export interface NextSetSuggestion {
  kind: "start" | "adjust" | "same";
  weightKg: number;
  reps: number | null;
  targetRpe: number | null;
  /** Change from the last set (0 for "start"/"same"). */
  deltaKg: number;
  reason: string;
}

const fmtKg = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");

/**
 * What to load for the next set.
 *
 * - No sets yet: the planned starting weight, if the template has one.
 * - Last set logged with weight, reps (≤ 12) and RPE: re-derive today's 1RM
 *   from it, then compute the weight for the target reps @ target RPE,
 *   capped at ±10% and snapped to loadable plates.
 * - Otherwise (no RPE, bodyweight, very high reps): no suggestion — the
 *   screen already shows last session's numbers.
 */
export function suggestNextSet(input: {
  sets: LoggedSet[];
  target: SetTarget;
  equipment: string | null | undefined;
}): NextSetSuggestion | null {
  const { sets, target, equipment } = input;
  if (target.sets && sets.length >= target.sets) return null;

  const plannedReps = target.repsMax ?? target.repsMin ?? null;
  if (sets.length === 0) {
    if (!target.weightKg || target.weightKg <= 0) return null;
    return {
      kind: "start",
      weightKg: target.weightKg,
      reps: plannedReps,
      targetRpe: target.rpe ?? null,
      deltaKg: 0,
      reason: "Planned starting weight.",
    };
  }

  const last = sets[sets.length - 1];
  if (!last.weightKg || last.weightKg <= 0 || !last.reps || last.rpe == null)
    return null;
  const lastPct = percentOfMax(last.reps, last.rpe);
  if (!lastPct) return null;

  const targetRpe = target.rpe ?? DEFAULT_TARGET_RPE;
  const min = target.repsMin ?? last.reps;
  const max = target.repsMax ?? Math.max(min, last.reps);
  const targetReps = Math.min(Math.max(last.reps, min), max, MAX_CHART_REPS);
  const targetPct = percentOfMax(targetReps, targetRpe);
  if (!targetPct) return null;

  const e1rm = last.weightKg / lastPct;
  const raw = Math.min(
    last.weightKg * (1 + MAX_SET_CHANGE),
    Math.max(last.weightKg * (1 - MAX_SET_CHANGE), e1rm * targetPct),
  );
  const snapped = snapWeight(raw, equipment);
  const step = weightIncrement(equipment, last.weightKg);
  const same = Math.abs(snapped - last.weightKg) < step / 2;
  const weightKg = same ? last.weightKg : snapped;
  const n = sets.length;

  let reason: string;
  if (last.rpe > targetRpe) {
    reason = `Set ${n} was harder than planned (RPE ${last.rpe}, target ${targetRpe}).`;
  } else if (last.rpe < targetRpe) {
    reason = `Set ${n} was easier than planned (RPE ${last.rpe}, target ${targetRpe}).`;
  } else if (targetReps !== last.reps) {
    reason = `On target. Moving to ${targetReps} reps.`;
  } else {
    reason = `Set ${n} was right on target. Repeat it.`;
  }
  if (same && last.rpe !== targetRpe) {
    reason += ` The change is smaller than one plate (${fmtKg(step)} kg), so keep the weight.`;
  }

  return {
    kind: same ? "same" : "adjust",
    weightKg,
    reps: targetReps,
    targetRpe,
    deltaKg: same ? 0 : Math.round((weightKg - last.weightKg) * 100) / 100,
    reason,
  };
}
