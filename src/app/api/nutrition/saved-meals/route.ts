import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  withApi,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-helpers";
import { savedMealSchema } from "@/lib/schemas";
import { curatedByKey } from "@/lib/nutrition/food-table";
import type { DraftItem } from "@/lib/nutrition/types";
import type { Prisma } from "@/generated/prisma/client";

/**
 * "Regular meals": a logged meal saved under a name so it can be logged again
 * in one tap (no AI call). The snapshot is built HERE from the stored meal —
 * never from client-sent numbers — and is re-validated by the meals POST
 * every time it is used.
 */

export const GET = withApi(async () => {
  const user = await getCurrentUser();
  const savedMeals = await db.savedMeal.findMany({
    where: { userId: user.id },
    orderBy: [
      { lastUsedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
    ],
    take: 50,
  });
  return NextResponse.json(savedMeals);
});

export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const parsed = savedMealSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const meal = await db.meal.findFirst({
    where: { id: parsed.data.mealId, userId: user.id },
    include: {
      items: { include: { food: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!meal) throw new NotFoundError("Meal not found");

  // Meals logged before the nutrition engine have no grams and Gemini-made
  // numbers — they can't be replayed accurately.
  if (
    meal.items.length === 0 ||
    meal.items.some(
      (item) => item.grams === null || item.food.source === "LEGACY",
    )
  ) {
    throw new ValidationError(
      "This meal was logged with the old system. Log it again, then save it.",
      "LEGACY_MEAL",
    );
  }

  const items: Omit<DraftItem, "key">[] = meal.items.map((item) => {
    const food = item.food;
    const k = 100 / Number(food.servingSize);
    const sourceKey = food.sourceKey ?? `user:${food.id}`;
    const curated = sourceKey.startsWith("curated:")
      ? curatedByKey(sourceKey.slice("curated:".length))
      : undefined;
    return {
      name: item.label ?? food.name,
      grams: Number(item.grams),
      source: food.source as DraftItem["source"],
      sourceKey,
      matchedAs: food.name,
      per100g: {
        calories: Math.round(Number(food.calories) * k),
        protein: Math.round(Number(food.proteinGrams) * k * 10) / 10,
        carbs: Math.round(Number(food.carbGrams) * k * 10) / 10,
        fat: Math.round(Number(food.fatGrams) * k * 10) / 10,
      },
      serving: curated?.serving ?? null,
      enabled: true,
    };
  });

  const name = parsed.data.name;
  const clash = await db.savedMeal.findFirst({
    where: { userId: user.id, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (clash) {
    throw new ConflictError(
      `You already have a regular meal called "${name}".`,
    );
  }

  const description = meal.notes
    ?.replace(/^Description:\s*/, "")
    .split("\n\nAnalysis:")[0]
    .trim();

  const saved = await db.savedMeal.create({
    data: {
      userId: user.id,
      name,
      description: description || name,
      // Plain JSON snapshot; Prisma's Json input type wants an index signature.
      items: items as unknown as Prisma.InputJsonValue,
    },
  });
  return NextResponse.json(saved, { status: 201 });
});

/** DELETE /api/nutrition/saved-meals?id=<id> */
export const DELETE = withApi(async (request) => {
  const user = await getCurrentUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new ValidationError("Saved meal ID is required");

  const { count } = await db.savedMeal.deleteMany({
    where: { id, userId: user.id },
  });
  if (count === 0) throw new NotFoundError("Saved meal not found");
  return NextResponse.json({ success: true });
});
