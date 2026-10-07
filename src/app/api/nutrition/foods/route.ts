import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { foodSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const foods = await db.food.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(foods);
});

/** P2002 — unique constraint violation. Mirrors the meals POST helper. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "P2002"
  );
}

export const POST = withApi(async (request) => {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = foodSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();

  // Normalize the name the same way the meals POST does (trim + collapse
  // whitespace), so both reconcile against the same canonical row.
  const name = parsed.data.name.trim().replace(/\s+/g, " ");

  const data = {
    userId: user.id,
    name,
    brand: parsed.data.brand ?? null,
    servingSize: parsed.data.servingSize,
    servingUnit: parsed.data.servingUnit,
    calories: parsed.data.calories,
    proteinGrams: parsed.data.proteinGrams,
    carbGrams: parsed.data.carbGrams,
    fatGrams: parsed.data.fatGrams,
    // Hand-entered numbers are the user's own and trusted by the meal
    // parser — including when this overwrites an old LEGACY (AI-made) row.
    source: "USER" as const,
  };

  // Dedupe by normalized, case-insensitive name per user. Updating the existing
  // row keeps the stored macros in sync with what the user just entered.
  const existing = await db.food.findFirst({
    where: { userId: user.id, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });

  if (existing) {
    const food = await db.food.update({ where: { id: existing.id }, data });
    return NextResponse.json(food, { status: 200 });
  }

  try {
    const food = await db.food.create({ data });
    return NextResponse.json(food, { status: 201 });
  } catch (error) {
    // Two requests raced to create the same food (two tabs, or this POST racing
    // the meals-POST food reconciliation); the (userId, lower(name)) unique
    // index lets exactly one win. Reuse the winner's row instead of surfacing
    // an unmapped P2002 → generic 500.
    if (!isUniqueViolation(error)) throw error;
    const winner = await db.food.findFirst({
      where: { userId: user.id, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (!winner) throw error;
    const food = await db.food.update({ where: { id: winner.id }, data });
    return NextResponse.json(food, { status: 200 });
  }
});
