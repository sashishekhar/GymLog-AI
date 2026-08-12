import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { setSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";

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
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: string }).code
          : undefined;
      if (code === "P2002" && attempt < 1) continue;
      throw error;
    }
  }
});
