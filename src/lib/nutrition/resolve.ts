import { db } from "@/lib/db";
import { ValidationError } from "@/lib/api-helpers";
import { aiCacheHash } from "@/lib/ai-cache";
import { curatedByKey, COOKING_OIL_KEY, type Per100g } from "./food-table";
import {
  HIDDEN_FAT_MAX_GRAMS,
  hiddenFatGrams,
  impliesCookingFat,
  isPlausiblePer100g,
  matchCurated,
  normalizeFoodName,
  toGrams,
  unitGrams,
} from "./engine";
import { parseMealDescription, type ParsedItem } from "./parse";
import { searchUsda } from "./usda";
import type { DraftItem, MealDraft } from "./types";

/**
 * Step 2: turn parsed items into a reviewable draft with real numbers.
 * Lookup order per item — the user's own foods, the curated table, USDA, and
 * only then Gemini's estimate (labelled as such). Nothing is written here;
 * the draft goes to the review screen and is saved by `persist.ts`.
 */

const WEIGHT_UNITS = new Set(["g", "gm", "gms", "gram", "grams", "ml"]);

const ZERO: Per100g = { calories: 0, protein: 0, carbs: 0, fat: 0 };

interface Resolved {
  item: DraftItem;
  /** Already contains its cooking fat (curry, sabzi, fried snack). */
  includesFat: boolean;
  isFat: boolean;
  /** Resolution tier, for the warnings. */
  tier: "user" | "curated" | "usda" | "estimate" | "unknown";
}

function displayName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Estimate rows are private to the user and keyed by name + numbers. */
export function estimateKey(
  userId: string,
  name: string,
  per100g: Per100g,
): string {
  return `estimate:${userId}:${aiCacheHash(`${normalizeFoodName(name)}|${JSON.stringify(per100g)}`).slice(0, 24)}`;
}

async function resolveItem(userId: string, raw: ParsedItem): Promise<Resolved> {
  const name = displayName(raw.name);
  const base = { key: crypto.randomUUID(), name, enabled: true };

  // 1. The user's own hand-entered foods (weight-based only; per-piece foods
  //    can't be converted from grams reliably).
  const own = await db.food.findFirst({
    where: {
      userId,
      source: "USER",
      name: { equals: raw.name.trim(), mode: "insensitive" },
    },
  });
  if (
    own &&
    WEIGHT_UNITS.has(own.servingUnit.toLowerCase()) &&
    Number(own.servingSize) > 0
  ) {
    const k = 100 / Number(own.servingSize);
    const per100g = {
      calories: Math.round(Number(own.calories) * k),
      protein: Math.round(Number(own.proteinGrams) * k * 10) / 10,
      carbs: Math.round(Number(own.carbGrams) * k * 10) / 10,
      fat: Math.round(Number(own.fatGrams) * k * 10) / 10,
    };
    return {
      item: {
        ...base,
        grams: toGrams({ ...raw, serving: { grams: Number(own.servingSize) } }),
        source: "USER",
        sourceKey: `user:${own.id}`,
        matchedAs: own.name,
        per100g,
        serving: null,
      },
      includesFat: false,
      isFat: false,
      tier: "user",
    };
  }

  // 2. Curated table (Indian staples + common foods).
  const curated = matchCurated(raw.name, raw.searchName);
  if (curated) {
    return {
      item: {
        ...base,
        grams: toGrams({
          ...raw,
          serving: curated.serving,
          units: unitGrams(curated),
          volumeIsServing: curated.volumeIsServing,
        }),
        source: "CURATED",
        sourceKey: `curated:${curated.key}`,
        matchedAs: curated.name,
        per100g: curated.per100g,
        serving: curated.serving,
      },
      includesFat: Boolean(curated.includesFat),
      isFat: Boolean(curated.isFat),
      tier: "curated",
    };
  }

  // 3. USDA FoodData Central.
  const usda = await searchUsda(raw.searchName || raw.name);
  if (usda) {
    return {
      item: {
        ...base,
        grams: toGrams(raw),
        source: "USDA",
        sourceKey: `usda:${usda.fdcId}`,
        matchedAs: usda.description,
        per100g: usda.per100g,
        serving: null,
      },
      // USDA's "fried"/"curry" entries already include the fat.
      includesFat: impliesCookingFat(usda.description),
      isFat:
        /\b(oil|ghee|butter|lard)\b/i.test(usda.description) &&
        usda.per100g.fat > 75,
      tier: "usda",
    };
  }

  // 4. Gemini's own estimate — clearly labelled, private to this user.
  const estimate =
    raw.estimatePer100g && isPlausiblePer100g(raw.estimatePer100g)
      ? raw.estimatePer100g
      : null;
  return {
    item: {
      ...base,
      grams: toGrams(raw),
      source: "ESTIMATE",
      sourceKey: estimate
        ? estimateKey(userId, raw.name, estimate)
        : estimateKey(userId, raw.name, ZERO),
      matchedAs: null,
      per100g: estimate ?? ZERO,
      serving: null,
      // No numbers anywhere: the user must enter calories (or drop the line)
      // before saving, so it can't slip in as a silent 0 kcal.
      ...(estimate ? {} : { needsNumbers: true }),
    },
    // An estimate for "fried X" is for the fried food, fat included.
    includesFat: true,
    isFat: false,
    tier: estimate ? "estimate" : "unknown",
  };
}

/**
 * The hidden-calorie check: if anything was fried / sautéed / tempered and
 * neither the food's own numbers nor an explicit oil/ghee/butter line already
 * account for the fat, add a "Cooking oil" line (scaled to each portion, a
 * teaspoon to a tablespoon, max 2 tbsp) that the user can switch off in one
 * tap.
 */
function hiddenFatItem(
  resolved: Array<Resolved & { fatCooked: boolean }>,
): DraftItem | null {
  if (resolved.some((r) => r.isFat)) return null;
  const needing = resolved.filter((r) => r.fatCooked && !r.includesFat);
  if (needing.length === 0) return null;
  const grams = needing.reduce(
    (sum, r) => sum + hiddenFatGrams(r.item.grams),
    0,
  );
  const oil = curatedByKey(COOKING_OIL_KEY)!;
  return {
    key: crypto.randomUUID(),
    name: "Cooking oil",
    grams: Math.min(HIDDEN_FAT_MAX_GRAMS, grams),
    source: "CURATED",
    sourceKey: `curated:${oil.key}`,
    matchedAs: oil.name,
    per100g: oil.per100g,
    serving: oil.serving,
    hiddenFat: true,
    enabled: true,
  };
}

export async function buildMealDraft(
  userId: string,
  description: string,
): Promise<MealDraft> {
  const { items: parsed, parsedBy } = await parseMealDescription(
    userId,
    description,
  );

  const resolved = await Promise.all(
    parsed.map(async (raw) => ({
      ...(await resolveItem(userId, raw)),
      fatCooked: impliesCookingFat(raw.cookingMethod, raw.name),
    })),
  );

  const items = resolved.map((r) => r.item);
  const oil = hiddenFatItem(resolved);
  if (oil) items.push(oil);

  const warnings: string[] = [];
  if (parsedBy === "basic") {
    warnings.push(
      "AI reading is unavailable right now, so your description was split at commas. Check each line.",
    );
  }
  const estimated = resolved
    .filter((r) => r.tier === "estimate")
    .map((r) => r.item.name);
  if (estimated.length) {
    warnings.push(
      `Not in our food tables, so these are AI estimates: ${estimated.join(", ")}. Check the numbers.`,
    );
  }
  const unknown = resolved
    .filter((r) => r.tier === "unknown")
    .map((r) => r.item.name);
  if (unknown.length) {
    warnings.push(
      `Couldn't find nutrition for ${unknown.join(", ")}. Enter the calories below, or remove it.`,
    );
  }
  if (oil) {
    warnings.push(
      "Fried or sautéed food usually has oil you don't see. We added about a teaspoon to a tablespoon per dish, by portion. Switch it off if none was used.",
    );
  }

  return { description: description.trim(), items, warnings, parsedBy };
}

/**
 * For saves that skip the review screen (quick log, re-parsing an edited
 * description): refuse a draft with a food we found no numbers for, instead
 * of saving it as 0 kcal.
 */
export function assertDraftComplete(items: DraftItem[]): DraftItem[] {
  const missing = items.filter((item) => item.enabled && item.needsNumbers);
  if (missing.length > 0) {
    throw new ValidationError(
      `Couldn't find nutrition for ${missing.map((i) => i.name).join(", ")}. Review the meal and enter its calories.`,
      "NEEDS_REVIEW",
    );
  }
  return items;
}
