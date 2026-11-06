import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { nutritionProfileSchema } from "@/lib/schemas";
import { ageFrom, computeTargets } from "@/lib/nutrition/targets";

/**
 * GET /api/nutrition/targets → { profile, latestWeighIn, weightKg, targets }
 * PUT (nutritionProfileSchema) → the same, after saving.
 *
 * Targets use the latest weigh-in when there is one, so they follow the
 * user's weight without re-entering it; the profile's weight is the
 * fallback. `profile` and `targets` are null until the user sets them up.
 */
async function targetsFor(userId: string) {
  const [profile, latest] = await Promise.all([
    db.nutritionProfile.findUnique({ where: { userId } }),
    db.weightLog.findFirst({
      where: { userId },
      orderBy: { loggedAt: "desc" },
      select: { weightKg: true, loggedAt: true },
    }),
  ]);

  const latestWeighIn = latest
    ? { weightKg: Number(latest.weightKg), loggedAt: latest.loggedAt }
    : null;
  if (!profile) {
    return { profile: null, latestWeighIn, weightKg: null, targets: null };
  }

  const weightKg = latestWeighIn?.weightKg ?? Number(profile.weightKg);
  const targets = computeTargets({
    sex: profile.sex,
    age: ageFrom(profile.birthYear),
    heightCm: Number(profile.heightCm),
    weightKg,
    activityLevel: profile.activityLevel,
    goal: profile.goal,
  });

  return {
    profile: {
      sex: profile.sex,
      birthYear: profile.birthYear,
      heightCm: Number(profile.heightCm),
      weightKg: Number(profile.weightKg),
      activityLevel: profile.activityLevel,
      goal: profile.goal,
    },
    latestWeighIn,
    weightKg,
    targets,
  };
}

export const GET = withApi(async () => {
  const user = await getCurrentUser();
  return NextResponse.json(await targetsFor(user.id));
});

export const PUT = withApi(async (request: Request) => {
  const parsed = nutritionProfileSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();
  await db.nutritionProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...parsed.data },
    update: parsed.data,
  });
  return NextResponse.json(await targetsFor(user.id));
});
