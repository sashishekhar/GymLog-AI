import { db } from "@/lib/db";
import { setE1rm } from "@/lib/autoregulation";
import { toNumber } from "@/lib/training";

/** How far back a "current" max reaches. Older strength is not today's. */
export const E1RM_LOOKBACK_DAYS = 56;

/**
 * Best estimated 1RM per exercise from the user's completed workouts in the
 * last 8 weeks (RPE-adjusted when the set has an RPE). Used to turn a
 * template's "75% of 1RM" into kilograms when a workout starts.
 */
export async function recentE1rmByExercise(
  userId: string,
  exerciseIds: string[],
  now = new Date(),
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (exerciseIds.length === 0) return result;

  const since = new Date(now.getTime() - E1RM_LOOKBACK_DAYS * 86_400_000);
  const sets = await db.workoutSet.findMany({
    where: {
      isWarmup: false,
      weightKg: { gt: 0 },
      reps: { gt: 0 },
      workoutExercise: {
        exerciseId: { in: exerciseIds },
        workoutSession: {
          userId,
          status: "COMPLETED",
          completedAt: { gte: since },
        },
      },
    },
    select: {
      weightKg: true,
      reps: true,
      rpe: true,
      workoutExercise: { select: { exerciseId: true } },
    },
    take: 3000,
  });

  for (const set of sets) {
    const e1rm = setE1rm({
      weightKg: toNumber(set.weightKg),
      reps: set.reps ?? 0,
      rpe: set.rpe === null ? null : toNumber(set.rpe),
    });
    if (!e1rm) continue;
    const id = set.workoutExercise.exerciseId;
    if (e1rm > (result.get(id) ?? 0)) result.set(id, e1rm);
  }
  return result;
}
