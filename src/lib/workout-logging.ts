/**
 * The maths behind fast set logging — what to pre-fill, how far a stepper
 * moves, which planned sets are still to do, and the rest timer. Pure, so
 * the active workout screen stays thin and all of this is unit-tested.
 *
 * Goal: a repeated set is ONE tap. The values for the next set are always
 * already filled in, from (in order of relevance):
 *   1. the set you just logged in this workout (same day, same warm-up),
 *   2. the plan's starting weight (template kg, % of 1RM, deload-adjusted),
 *   3. what you did last time for that set number,
 *   4. the plan's rep target.
 */
import { BARBELL_KG, isTwoSidedBar, weightIncrement } from "./training";

export interface LoggedValues {
  weightKg: number | null;
  reps: number | null;
}

export interface ExercisePlan {
  targetSets?: number | null;
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  targetWeightKg?: number | null;
}

/** Values to pre-fill for set number `index` (0-based). */
export function defaultSetValues(input: {
  index: number;
  logged: LoggedValues[];
  previous: LoggedValues[];
  plan: ExercisePlan;
}): LoggedValues {
  const { index, logged, previous, plan } = input;
  const planReps = plan.targetRepsMax ?? plan.targetRepsMin ?? null;

  // 1. Repeat what you just did.
  const last = logged[logged.length - 1];
  if (last && (last.weightKg !== null || last.reps !== null)) {
    return { weightKg: last.weightKg, reps: last.reps };
  }

  // First set of this exercise today.
  const prev = previous[index] ?? previous[previous.length - 1];
  return {
    // 2./3. The plan's weight wins: it already reflects % of 1RM or a deload.
    weightKg: plan.targetWeightKg ?? prev?.weightKg ?? null,
    // 3./4. Last time's reps if it fits the planned range, else the plan.
    reps: fitsRange(prev?.reps ?? null, plan) ? (prev?.reps ?? null) : planReps,
  };
}

function fitsRange(reps: number | null, plan: ExercisePlan): boolean {
  if (reps === null) return false;
  if (plan.targetRepsMin && reps < plan.targetRepsMin) return false;
  if (plan.targetRepsMax && reps > plan.targetRepsMax) return false;
  return true;
}

/**
 * The checklist below the current set: the planned sets still to do AFTER
 * the one being logged now, previewed with the values they'll most likely
 * get (last time's numbers for that set, else a repeat of the current one).
 */
export function upcomingPlannedSets(input: {
  loggedCount: number;
  targetSets: number | null | undefined;
  current: LoggedValues;
  previous: LoggedValues[];
}): Array<LoggedValues & { setNumber: number }> {
  const { loggedCount, targetSets, current, previous } = input;
  const rows: Array<LoggedValues & { setNumber: number }> = [];
  if (!targetSets) return rows;
  for (let i = loggedCount + 1; i < targetSets; i++) {
    const prev = previous[i];
    rows.push({
      setNumber: i + 1,
      weightKg: current.weightKg ?? prev?.weightKg ?? null,
      reps: current.reps ?? prev?.reps ?? null,
    });
  }
  return rows;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One tap of the weight stepper: the smallest real jump for the equipment
 * (5 kg barbell — 2.5 a side, 1/2.5 kg dumbbells, 5 kg machines). Never below 0 —
 * assisted (negative) loads are typed, not stepped into.
 */
export function stepWeight(
  current: number | null,
  direction: 1 | -1,
  equipment: string | null | undefined,
): number {
  const base = current ?? 0;
  // A barbell starts at the empty bar, not at 5 kg.
  if (direction > 0 && base < BARBELL_KG && isTwoSidedBar(equipment)) {
    return BARBELL_KG;
  }
  // Going down from 10 kg dumbbells uses the step below 10 (1 kg).
  const step = weightIncrement(equipment, direction < 0 ? base - 0.01 : base);
  return Math.min(1000, Math.max(0, round2(base + direction * step)));
}

export function stepReps(current: number | null, direction: 1 | -1): number {
  return Math.min(100, Math.max(1, (current ?? 0) + direction));
}

/** "62.5", "60", never "60.00". */
export function formatKg(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? String(value) : String(round2(value));
}

/** Parses a typed number; blank or junk → null. */
export function parseNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// ── Rest timer ──────────────────────────────────────────────────────────────

export const DEFAULT_REST_SECONDS = 90;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;

export function clampRest(seconds: number): number {
  return Math.min(
    MAX_REST_SECONDS,
    Math.max(MIN_REST_SECONDS, Math.round(seconds)),
  );
}

/** Whole seconds left, from an absolute end time — immune to the browser
 *  throttling timers while the app is in the background. */
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** 75 → "1:15". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Elapsed workout time: 3725 s → "1:02:05", 605 s → "10:05". */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
