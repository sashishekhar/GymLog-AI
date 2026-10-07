import type { Prisma } from "@/generated/prisma/client";

/**
 * Query fragments shared by the /api/analytics/* routes, so every chart on the
 * page agrees on what "a workout in this range" means.
 */

/**
 * Hard cap on rows an analytics query may load. Sized for years of daily
 * training; it bounds memory if a range is huge, not normal usage.
 */
export const ANALYTICS_ROW_LIMIT = 1500;

/**
 * Completed sessions owned by the user, finished at or after `start` (all of
 * them when `start` is null). In-progress, paused and canceled sessions are
 * never analytics data — a half-logged workout is not a training week.
 */
export function completedSessionsWhere(
  userId: string,
  start: Date | null,
): Prisma.WorkoutSessionWhereInput {
  return {
    userId,
    status: "COMPLETED",
    ...(start
      ? {
          OR: [
            { completedAt: { gte: start } },
            // Legacy rows completed before completedAt was always stamped.
            { completedAt: null, startedAt: { gte: start } },
          ],
        }
      : {}),
  };
}

/** When a session "happened" for bucketing: its finish, else its start. */
export function sessionDate(session: {
  completedAt: Date | null;
  startedAt: Date;
}): Date {
  return session.completedAt ?? session.startedAt;
}
