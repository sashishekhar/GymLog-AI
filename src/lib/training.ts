/**
 * Coerces a value (number, string, or pg Decimal/String) to a finite number.
 * Returns 0 for anything unparseable so aggregation math is never poisoned
 * by a single bad value.
 */
export function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

interface SetLike {
  weightKg: unknown;
  reps: unknown;
}

interface SessionLike {
  workoutExercises: Array<{ sets: Array<SetLike> }>;
}

/** Total training volume (weight × reps, summed over all sets). */
export function getSessionVolume(session: SessionLike): number {
  return session.workoutExercises.reduce((acc, we) => {
    return (
      acc +
      we.sets.reduce((setAcc, set) => {
        // Assisted sets log negative weight; they add no load, so 0 — not a
        // negative that would SUBTRACT from the session's volume.
        return (
          setAcc + Math.max(0, toNumber(set.weightKg)) * toNumber(set.reps)
        );
      }, 0)
    );
  }, 0);
}

export interface SetUpdatePayload {
  weightKg: number | null;
  reps: number | null;
  notes: string | null;
  /** Present only when the edit form touched RPE; `null` clears it. */
  rpe?: number | null;
}

/**
 * Maps raw set-edit inputs (as the user typed them) to a PATCH body for
 * `api.patch("/api/workouts/sets/:id")`. An empty/whitespace field becomes an
 * explicit `null` (clears the stored value), NOT `undefined` — JSON.stringify
 * drops undefined keys, so the backend's `.nullable()` schema would read them
 * as "unchanged" and the user could never clear a logged weight/reps/notes.
 * `0` round-trips as a number: a bodyweight set is zero, not "cleared".
 */
export function buildSetUpdatePayload(
  weightInput: string,
  repsInput: string,
  notesInput: string,
  rpe?: number | null,
): SetUpdatePayload {
  return {
    weightKg: weightInput === "" ? null : Number(weightInput),
    reps: repsInput === "" ? null : Number(repsInput),
    notes: notesInput.trim() === "" ? null : notesInput.trim(),
    ...(rpe !== undefined ? { rpe } : {}),
  };
}

// ── RPE / RIR ────────────────────────────────────────────────────────────────

/**
 * The RPE values a set can be tagged with. Below 6 a set is a warm-up, not
 * effort worth rating; half-points exist because 8 vs 9 is too coarse near
 * failure. Shared by the set schema (validation) and the chip picker (UI).
 */
export const RPE_VALUES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10] as const;

/** Reps in reserve for an RPE: RPE 10 = 0 left, RPE 8 = 2 left. */
export function rirFromRpe(rpe: number): number {
  return Math.max(0, 10 - rpe);
}

// ── Weight snapping ──────────────────────────────────────────────────────────

/** An empty Olympic barbell. No barbell suggestion goes below it. */
export const BARBELL_KG = 20;

/**
 * The smallest jump available for a piece of equipment in a typical kg gym:
 * 1.25 kg plates on each side of a bar (2.5 kg total), fixed dumbbells in
 * 1 kg steps up to 10 kg and 2.5 kg steps above, 5 kg pin-stack machines.
 * Unknown equipment falls back to the barbell's 2.5 kg.
 */
export function weightIncrement(
  equipment: string | null | undefined,
  kg = 0,
): number {
  const kind = (equipment ?? "").toLowerCase();
  if (kind.includes("dumbbell") || kind.includes("kettlebell")) {
    return kg < 10 ? 1 : 2.5;
  }
  if (kind.includes("machine")) return 5;
  return 2.5;
}

/**
 * Rounds a suggested weight to one the user can actually load, so the app
 * never says "lift 63.7 kg" or "lateral raise 13.3 kg". Barbell suggestions
 * never go below the empty bar. Non-positive or non-finite input (a
 * bodyweight movement, a bad model output) returns 0.
 */
export function snapWeight(
  kg: number,
  equipment: string | null | undefined,
  mode: "nearest" | "down" = "nearest",
): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  const step = weightIncrement(equipment, kg);
  const round = mode === "down" ? Math.floor : Math.round;
  // Integer maths on hundredths so 2.5-steps don't drift (62.49999...).
  let snapped = (round((kg * 100) / (step * 100)) * (step * 100)) / 100;
  if (snapped <= 0) snapped = step;
  if ((equipment ?? "").toLowerCase().includes("barbell")) {
    snapped = Math.max(BARBELL_KG, snapped);
  }
  return snapped;
}

/**
 * Training consistency as a 0-100 score: the share of days in a period with
 * at least one completed session, capped at 100. Data-derived (no magic
 * "sessions per week" constant) so it stays correct for any calendar period.
 */
export function computeConsistencyScore(
  sessionCount: number,
  daysInPeriod: number,
): number {
  if (daysInPeriod <= 0) return 0;
  return Math.min(
    100,
    Math.round((Math.max(0, sessionCount) / daysInPeriod) * 100),
  );
}

/**
 * Estimated one-rep max (Epley). A single is its own 1RM. Reps are capped at
 * 12 because Epley overshoots badly on high-rep sets — a 25-rep set of curls
 * should not out-rank a heavy triple.
 */
export function estimate1RM(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return weightKg * (1 + Math.min(reps, 12) / 30);
}

interface WorkingSetLike {
  weightKg: unknown;
  reps: unknown;
  durationSeconds?: unknown;
  isWarmup: boolean;
}

/** A set that counts as training work: not a warm-up, and something logged. */
export function isWorkingSet(set: WorkingSetLike): boolean {
  if (set.isWarmup) return false;
  return toNumber(set.reps) > 0 || toNumber(set.durationSeconds) > 0;
}

/** Volume (kg × reps) of the working sets only — warm-ups are excluded. */
export function workingSetVolume(sets: WorkingSetLike[]): number {
  return sets.reduce(
    (acc, set) =>
      isWorkingSet(set)
        ? acc + Math.max(0, toNumber(set.weightKg)) * toNumber(set.reps)
        : acc,
    0,
  );
}
