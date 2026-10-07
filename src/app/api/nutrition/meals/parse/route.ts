import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { parseMealSchema } from "@/lib/schemas";
import { withRateLimit, MEALS_RATE_LIMIT } from "@/lib/rate-limit";
import { buildMealDraft } from "@/lib/nutrition/resolve";

/**
 * POST /api/nutrition/meals/parse — read a meal description into a draft
 * (items, grams, per-100 g numbers, warnings) for the review screen. Writes
 * nothing; the reviewed draft is saved by POST /api/nutrition/meals.
 */
export const POST = withApi(async (request: Request) => {
  const limited = await withRateLimit(request, {
    prefix: "ai:meals:parse",
    limit: MEALS_RATE_LIMIT,
  });
  if (limited) return limited;

  const parsed = parseMealSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();
  const draft = await buildMealDraft(user.id, parsed.data.description);
  return NextResponse.json(draft);
});
