import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { mealSchema, updateMealSchema } from "@/lib/schemas";
import { withRateLimit, MEALS_RATE_LIMIT } from "@/lib/rate-limit";
import { buildMealDraft } from "@/lib/nutrition/resolve";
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

export const GET = withApi(async (request: Request) => {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  // Default to the SERVER-LOCAL calendar day — the same local-day semantics as
  // the window below and the client's toLocalDateKey. Using toISOString() here
  // (UTC) would make the default date disagree with the start/end window it
  // feeds (and with the client's keys) in any non-UTC timezone.
  const dateValue =
    url.searchParams.get("date") ??
    (() => {
      const now = new Date();
      const month = String(now.getMonth() + 1).padStart(2, "0");
      const day = String(now.getDate()).padStart(2, "0");
      return `${now.getFullYear()}-${month}-${day}`;
    })();

  const start = new Date(`${dateValue}T00:00:00`);
  const end = new Date(`${dateValue}T23:59:59.999`);

  const meals = await db.meal.findMany({
    where: {
      userId: user.id,
      eatenAt: { gte: start, lte: end },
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
    parsed.data.items ?? (await buildMealDraft(user.id, description)).items;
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
  const items =
    parsed.data.items ??
    (description ? (await buildMealDraft(user.id, description)).items : null);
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
