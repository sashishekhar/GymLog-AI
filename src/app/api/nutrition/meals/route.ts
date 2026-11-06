import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { mealSchema, updateMealSchema } from "@/lib/schemas";
import { withRateLimit, MEALS_RATE_LIMIT } from "@/lib/rate-limit";
import { assertDraftComplete, buildMealDraft } from "@/lib/nutrition/resolve";
import { dayKey, dayWindow, parseDateKey, requestTz } from "@/lib/user-time";
import {
  mealNotes,
  prepareMealItems,
  type PreparedItem,
} from "@/lib/nutrition/persist";

const mealInclude = {
  items: {
    include: { food: true },
    orderBy: { createdAt: "asc" as const },
  },
};

const itemCreates = (prepared: PreparedItem[]) =>
  prepared.map((p) => ({
    foodId: p.foodId,
    quantity: p.quantity,
    grams: p.grams,
    label: p.label,
  }));

/**
 * GET /api/nutrition/meals?date=YYYY-MM-DD&tz=<offset> — the user's meals for
 * one of THEIR calendar days. The window is built from the client's timezone,
 * not the server's clock: on a UTC host the old server-local window for an
 * Indian user ran 05:30 → 05:29 next day, so a late-night snack showed up
 * under the wrong date.
 */
export const GET = withApi(async (request: Request) => {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  const tz = requestTz(request);
  const date =
    parseDateKey(url.searchParams.get("date")) ?? dayKey(new Date(), tz);
  const { start, end } = dayWindow(date, tz);

  const meals = await db.meal.findMany({
    where: {
      userId: user.id,
      eatenAt: { gte: start, lt: end },
    },
    orderBy: { eatenAt: "asc" },
    include: mealInclude,
  });

  return NextResponse.json(meals);
});

/**
 * POST /api/nutrition/meals — log a meal.
 *
 * - With `items` (the normal path): saves the draft the user reviewed on the
 *   parse screen. No AI call.
 * - Without `items` (quick log / older clients): parses + resolves the
 *   description server-side and saves the draft as-is.
 */
export const POST = withApi(async (request: Request) => {
  const limited = await withRateLimit(request, {
    prefix: "ai:meals",
    limit: MEALS_RATE_LIMIT,
  });
  if (limited) return limited;

  const parsed = mealSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  // Auth before any parse: parsing spends AI credits.
  const user = await getCurrentUser();
  const { type, eatenAt, description, savedMealId } = parsed.data;

  const items =
    parsed.data.items ??
    assertDraftComplete((await buildMealDraft(user.id, description)).items);
  const prepared = await prepareMealItems(user.id, items);

  const meal = await db.$transaction(async (tx) => {
    if (savedMealId) {
      // updateMany scopes the bump to the owner; a foreign id is a no-op.
      await tx.savedMeal.updateMany({
        where: { id: savedMealId, userId: user.id },
        data: { timesUsed: { increment: 1 }, lastUsedAt: new Date() },
      });
    }
    return tx.meal.create({
      data: {
        userId: user.id,
        type,
        eatenAt: new Date(eatenAt),
        notes: mealNotes(description),
        items: { create: itemCreates(prepared) },
      },
      include: mealInclude,
    });
  });

  return NextResponse.json(meal, { status: 201 });
});

/** DELETE /api/nutrition/meals?id=<mealId> */
export const DELETE = withApi(async (request: Request) => {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  const mealId = url.searchParams.get("id");

  if (!mealId) {
    return NextResponse.json({ error: "Meal ID is required" }, { status: 400 });
  }

  // Ownership check: only the meal's owner can delete it.
  const meal = await db.meal.findFirst({
    where: { id: mealId, userId: user.id },
    select: { id: true },
  });

  if (!meal) {
    return NextResponse.json({ error: "Meal not found" }, { status: 404 });
  }

  // Delete the meal (cascades to MealItem via Prisma schema).
  await db.meal.delete({ where: { id: mealId } });

  return NextResponse.json({ success: true });
});

/**
 * PATCH /api/nutrition/meals?id=<mealId>
 *
 * - `items` → replace the meal's items with the reviewed draft.
 * - `description` without items → re-parse and replace (quick edit).
 * - otherwise only type / time change.
 */
export const PATCH = withApi(async (request: Request) => {
  const user = await getCurrentUser();
  const mealId = new URL(request.url).searchParams.get("id");

  if (!mealId) {
    return NextResponse.json({ error: "Meal ID is required" }, { status: 400 });
  }

  const parsed = updateMealSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const existing = await db.meal.findFirst({
    where: { id: mealId, userId: user.id },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Meal not found");

  const { type, eatenAt, description } = parsed.data;

  // A description without reviewed items re-parses with Gemini — the same
  // cost as a POST, so the same limit. (Unlimited before: a loop of PATCHes
  // could burn AI credits.)
  if (description && !parsed.data.items) {
    const limited = await withRateLimit(request, {
      prefix: "ai:meals",
      limit: MEALS_RATE_LIMIT,
    });
    if (limited) return limited;
  }

  const items =
    parsed.data.items ??
    (description
      ? assertDraftComplete((await buildMealDraft(user.id, description)).items)
      : null);
  const prepared = items ? await prepareMealItems(user.id, items) : null;

  const meal = await db.$transaction(async (tx) => {
    if (prepared) {
      await tx.mealItem.deleteMany({ where: { mealId } });
    }
    return tx.meal.update({
      where: { id: mealId },
      data: {
        ...(type && { type }),
        ...(eatenAt && { eatenAt: new Date(eatenAt) }),
        ...(description && { notes: mealNotes(description) }),
        ...(prepared && { items: { create: itemCreates(prepared) } }),
      },
      include: mealInclude,
    });
  });

  return NextResponse.json(meal);
});
