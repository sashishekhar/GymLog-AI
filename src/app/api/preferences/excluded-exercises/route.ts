import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { allProgramExerciseNames } from "@/lib/programs";
import { excludedExercisesSchema } from "@/lib/schemas";

/**
 * The user's "never include" list on the Programs page, kept on the account
 * so it follows them to any device.
 */

async function namesFor(userId: string) {
  const rows = await db.excludedExercise.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map((row) => row.name);
}

/** GET → { names: string[] } */
export const GET = withApi(async () => {
  const user = await getCurrentUser();
  return NextResponse.json({ names: await namesFor(user.id) });
});

/**
 * PUT { names } — replaces the whole list. Names that aren't in any program
 * are dropped rather than rejected, so a name a program later stops using
 * can't make every future save fail.
 */
export const PUT = withApi(async (request) => {
  const parsed = excludedExercisesSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const known = new Set(allProgramExerciseNames());
  const names = [...new Set(parsed.data.names)].filter((n) => known.has(n));

  const user = await getCurrentUser();
  await db.$transaction([
    db.excludedExercise.deleteMany({ where: { userId: user.id } }),
    db.excludedExercise.createMany({
      data: names.map((name) => ({ userId: user.id, name })),
    }),
  ]);
  return NextResponse.json({ names: await namesFor(user.id) });
});
