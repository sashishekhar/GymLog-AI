import type { z } from "zod";

import { db } from "@/lib/db";
import { ValidationError } from "@/lib/api-helpers";
import type { mealDraftItemSchema } from "@/lib/schemas";
import type { FoodSource } from "@/generated/prisma/client";
import { curatedByKey, type Per100g } from "./food-table";
import { isPlausiblePer100g } from "./engine";
import { getUsdaFood } from "./usda";
import { estimateKey } from "./resolve";

/**
 * Step 3: save a reviewed draft. The client may change grams, names and
 * which lines are enabled — but not where the numbers come from:
 *
 * - curated → numbers from the table in code
 * - usda    → numbers re-fetched from USDA by id (cached)
 * - user    → the user's own Food row (ownership checked)
 * - estimate→ the client's numbers, but stored in a row private to this user
 *
 * so a tampered request can never change the shared reference rows other
 * users' meals point at. Reference rows are ownerless, per 100 g, created
 * once and never edited — historical meals keep their numbers.
 */

type DraftItemInput = z.infer<typeof mealDraftItemSchema>;

export interface PreparedItem {
  foodId: string;
  /** Multiplier on the Food row's per-serving numbers (grams / servingSize). */
  quantity: number;
  grams: number;
  label: string;
}

const UNIQUE_VIOLATION = "P2002";

/** Find-or-create an ownerless reference row by its sourceKey. Runs outside
 *  the meal transaction: a unique-violation inside an interactive Postgres
 *  transaction aborts the whole transaction, and these rows are idempotent
 *  (an unused one is harmless). */
async function ensureReferenceFood(food: {
  sourceKey: string;
  source: FoodSource;
  name: string;
  per100g: Per100g;
}): Promise<string> {
  const existing = await db.food.findUnique({
    where: { sourceKey: food.sourceKey },
    select: { id: true },
  });
  if (existing) return existing.id;

  try {
    const created = await db.food.create({
      data: {
        userId: null,
        isPublic: false,
        source: food.source,
        sourceKey: food.sourceKey,
        name: food.name.slice(0, 120),
        servingSize: 100,
        servingUnit: "g",
        calories: food.per100g.calories,
        proteinGrams: food.per100g.protein,
        carbGrams: food.per100g.carbs,
        fatGrams: food.per100g.fat,
      },
      select: { id: true },
    });
    return created.id;
  } catch (error) {
    // A concurrent request created the same row first — use theirs.
    if ((error as { code?: string })?.code !== UNIQUE_VIOLATION) throw error;
    const winner = await db.food.findUniqueOrThrow({
      where: { sourceKey: food.sourceKey },
      select: { id: true },
    });
    return winner.id;
  }
}

async function prepareOne(
  userId: string,
  item: DraftItemInput,
): Promise<PreparedItem> {
  const label = item.name.trim().replace(/\s+/g, " ");
  const grams = Math.round(item.grams * 100) / 100;
  const [kind, ...rest] = item.sourceKey.split(":");
  const ref = rest.join(":");

  if (kind === "user") {
    const own = await db.food.findFirst({
      where: { id: ref, userId },
      select: { id: true, servingSize: true, servingUnit: true },
    });
    if (!own || Number(own.servingSize) <= 0) {
      throw new ValidationError(`Unknown food for "${label}"`, "UNKNOWN_FOOD");
    }
    return {
      foodId: own.id,
      quantity: grams / Number(own.servingSize),
      grams,
      label,
    };
  }

  if (kind === "curated") {
    const curated = curatedByKey(ref);
    if (!curated)
      throw new ValidationError(`Unknown food for "${label}"`, "UNKNOWN_FOOD");
    const foodId = await ensureReferenceFood({
      sourceKey: `curated:${curated.key}`,
      source: "CURATED",
      name: curated.name,
      per100g: curated.per100g,
    });
    return { foodId, quantity: grams / 100, grams, label };
  }

  if (kind === "usda") {
    const sourceKey = `usda:${Number(ref)}`;
    const known = await db.food.findUnique({
      where: { sourceKey },
      select: { id: true },
    });
    if (known) return { foodId: known.id, quantity: grams / 100, grams, label };

    const usda = await getUsdaFood(Number(ref));
    if (usda) {
      const foodId = await ensureReferenceFood({
        sourceKey,
        source: "USDA",
        name: usda.description,
        per100g: usda.per100g,
      });
      return { foodId, quantity: grams / 100, grams, label };
    }
    // USDA unreachable right now: keep the user's reviewed numbers, but in a
    // row private to them rather than under the shared USDA key.
  }

  // Estimates (and the USDA fallback above): the user's own numbers.
  if (!isPlausiblePer100g(item.per100g)) {
    throw new ValidationError(
      `The nutrition values for "${label}" don't add up. Edit the meal and try again.`,
      "IMPLAUSIBLE_NUTRITION",
    );
  }
  const foodId = await ensureReferenceFood({
    sourceKey: estimateKey(userId, label, item.per100g),
    source: "ESTIMATE",
    name: label,
    per100g: item.per100g,
  });
  return { foodId, quantity: grams / 100, grams, label };
}

/** Resolves every enabled draft line to a Food row. Disabled lines (e.g. a
 *  switched-off oil toggle) are dropped. */
export async function prepareMealItems(
  userId: string,
  items: DraftItemInput[],
): Promise<PreparedItem[]> {
  const enabled = items.filter((item) => item.enabled !== false);
  if (enabled.length === 0) {
    throw new ValidationError(
      "Keep at least one item in the meal.",
      "EMPTY_MEAL",
    );
  }
  return Promise.all(enabled.map((item) => prepareOne(userId, item)));
}

/** The stored notes: just the description (older meals also carry an
 *  "Analysis:" block, which the UI still strips). */
export function mealNotes(description: string): string {
  return `Description: ${description.trim()}`;
}
