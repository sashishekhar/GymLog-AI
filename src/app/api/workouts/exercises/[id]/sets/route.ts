import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { setSchema } from "@/lib/schemas";
import { withApi, NotFoundError, isUniqueViolation } from "@/lib/api-helpers";

export const POST = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = setSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const workoutExercise = await db.workoutExercise.findFirst({
    where: { id, workoutSession: { userId: user.id } },
  });

  if (!workoutExercise) {
    throw new NotFoundError("Exercise not found");
  }

  // Idempotent retry: the phone logs a set instantly and syncs in the
  // background, retrying on a bad connection. If an earlier attempt already
  // saved this set (and only the reply was lost), return it — never a
  // duplicate. Scoped to this exercise, so a guessed id reveals nothing.
  const clientId = parsed.data.clientId;
  const findExisting = () =>
    clientId
      ? db.workoutSet.findFirst({
          where: { clientId, workoutExerciseId: id },
        })
      : Promise.resolve(null);
  const existing = await findExisting();
  if (existing) return NextResponse.json(existing, { status: 200 });

  // Assign `order` server-side as (_max + 1) so it is always contiguous and
  // never collides with the surviving orders after a DELETE (which leaves
  // gaps) or with another in-flight add. The client is NOT trusted to supply
  // it — its `sets.length + 1` guess trips @@unique([workoutExerciseId, order])
  // → P2002 → 500 → the set is silently lost. A brief P2002 retry absorbs a
  // genuinely concurrent double-log (two adds that both read _max = N before
  // either commit; the loser retries, sees N+1, and succeeds).
  const baseData = {
    workoutExerciseId: id,
    // `?? null` (not falsy-coalescing) so a legit 0kg bodyweight set survives.
    weightKg: parsed.data.weightKg ?? null,
    reps: parsed.data.reps ?? null,
    durationSeconds: parsed.data.durationSeconds ?? null,
    distanceMeters: parsed.data.distanceMeters ?? null,
    rpe: parsed.data.rpe ?? null,
    isWarmup: parsed.data.isWarmup ?? false,
    isFailure: parsed.data.isFailure ?? false,
    notes: parsed.data.notes ?? null,
    clientId: clientId ?? null,
    completedAt: new Date(),
  };

  for (let attempt = 0; ; attempt++) {
    const agg = await db.workoutSet.aggregate({
      where: { workoutExerciseId: id },
      _max: { order: true },
    });
    const order = (agg._max.order ?? 0) + 1;
    try {
      const set = await db.workoutSet.create({ data: { ...baseData, order } });
      return NextResponse.json(set, { status: 201 });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Two attempts of the SAME set raced: the other one won — return it.
      const raced = await findExisting();
      if (raced) return NextResponse.json(raced, { status: 200 });
      // Otherwise an `order` collision with a different set: retry once.
      if (attempt < 1) continue;
      throw error;
    }
  }
});
