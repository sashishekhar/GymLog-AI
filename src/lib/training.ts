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
        return setAcc + toNumber(set.weightKg) * toNumber(set.reps);
      }, 0)
    );
  }, 0);
}

export interface SetUpdatePayload {
  weightKg: number | null;
  reps: number | null;
  notes: string | null;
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
): SetUpdatePayload {
  return {
    weightKg: weightInput === "" ? null : Number(weightInput),
    reps: repsInput === "" ? null : Number(repsInput),
    notes: notesInput.trim() === "" ? null : notesInput.trim(),
  };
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
