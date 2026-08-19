import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini, sanitizeJsonText } from "@/lib/ai";
import { withApi } from "@/lib/api-helpers";
import { mealSchema } from "@/lib/schemas";
import { toNumber } from "@/lib/training";
import { withRateLimit, MEALS_RATE_LIMIT } from "@/lib/rate-limit";
import {
  aiCacheKey,
  aiCacheHash,
  getAiCache,
  setAiCache,
} from "@/lib/ai-cache";

const parsedItemSchema = z.object({
  name: z.string().trim().min(1),
  quantity: z.coerce.number().positive(),
  unit: z.string().trim().min(1),
  servingSize: z.coerce.number().positive(),
  servingUnit: z.string().trim().min(1),
  calories: z.coerce.number().nonnegative(),
  proteinGrams: z.coerce.number().nonnegative(),
  carbGrams: z.coerce.number().nonnegative(),
  fatGrams: z.coerce.number().nonnegative(),
});

const parsedMealSchema = z.object({
  items: z.array(parsedItemSchema).min(1),
  totalCalories: z.coerce.number().nonnegative(),
  totalProtein: z.coerce.number().nonnegative(),
  totalCarbs: z.coerce.number().nonnegative(),
  totalFat: z.coerce.number().nonnegative(),
  analysis: z.string().trim().min(1),
});

/** The nutrition object that feeds the meal row, whether parsed by Gemini or
 * built by the fallback path. What gets cached and reused across requests. */
type MealNutrition = z.infer<typeof parsedMealSchema>;

function extractJsonStringValue(text: string, key: string) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`"${escapedKey}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`),
    new RegExp(`'${escapedKey}'\\s*:\\s*'((?:\\\\.|[^'\\\\])*)'`),
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match?.[1]) {
      return match[1].replace(/\\"/g, '"').replace(/\\n/g, "\n").trim();
    }
  }

  return null;
}

function extractAnalysisText(rawText: string) {
  const sanitizedText = sanitizeJsonText(rawText);
  const directAnalysis = extractJsonStringValue(sanitizedText, "analysis");

  if (directAnalysis) {
    return directAnalysis;
  }

  const headingMatch = rawText.match(/analysis\s*[:\-]\s*([\s\S]+)/i);

  if (headingMatch?.[1]) {
    return headingMatch[1].trim();
  }

  const plainText = rawText
    .replace(/^```[\w-]*\s*/i, "")
    .replace(/```$/, "")
    .trim();
  return plainText || null;
}

function normalizeIngredientName(name: string) {
  const cleanedName = name.trim().replace(/\s+/g, " ");

  const withoutQuantityPrefix = cleanedName.replace(/^\d+(?:\.\d+)?\s+/i, "");
  const withoutArticle = withoutQuantityPrefix
    .replace(/^a\s+/i, "")
    .replace(/^an\s+/i, "");
  const withoutLeadingDescriptor = withoutArticle.replace(
    /^(small|tiny|large|medium|big)\s+/i,
    "",
  );

  return withoutLeadingDescriptor
    .replace(/\b(small|tiny|large|medium|big)\b/gi, "")
    .trim();
}

function parseDescriptionItems(description: string) {
  return description
    .split(/[,;]+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((chunk) => {
      const quantityMatch = chunk.match(/^(\d+(?:\.\d+)?)\s*(.+)$/i);
      const quantity = quantityMatch ? Number(quantityMatch[1]) : 1;
      const name = quantityMatch ? quantityMatch[2].trim() : chunk;

      return {
        name: normalizeIngredientName(name),
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
        unit: "serving",
        servingSize: 1,
        servingUnit: "serving",
        calories: 0,
        proteinGrams: 0,
        carbGrams: 0,
        fatGrams: 0,
      };
    });
}

function buildFallbackAnalysis(
  items: Array<{ name: string; quantity: number }>,
) {
  const itemNames = items.map((item) => item.name);
  const descriptionText = itemNames.join(", ");
  const hasEggs = itemNames.some((item) => /egg|eggs/.test(item.toLowerCase()));
  const hasCarbs = itemNames.some((item) =>
    /chapati|roti|paratha|rice|bread|toast|potato|bhujiya|pasta|idli|dosa|naan/.test(
      item.toLowerCase(),
    ),
  );
  const hasCoffee = itemNames.some((item) =>
    /coffee|tea/.test(item.toLowerCase()),
  );

  const proteinSentence = hasEggs
    ? "The eggs contribute a meaningful protein component for satiety and muscle repair."
    : "The meal includes a noticeable protein component from its main ingredients.";

  const carbSentence = hasCarbs
    ? "Carbohydrates from the starchy items provide a solid energy source."
    : "The meal is still energy-dense and suitable as a filling meal.";

  const coffeeSentence = hasCoffee
    ? "The coffee adds a lighter, caffeine-based component to the meal."
    : "";

  const summary =
    `This meal provides a substantial amount of energy and satiety, with ${descriptionText} contributing a mixed balance of nutrients. ${proteinSentence} ${carbSentence} ${coffeeSentence}`.trim();

  const bulletList = items
    .map((item) => `- ${item.name} ${item.quantity} serving(s)`)
    .join("\n");

  return `${summary}\n\n${bulletList}`;
}

function buildFallbackMealNutrition(
  description: string,
  analysisOverride?: string | null,
) {
  const fallbackItems = parseDescriptionItems(description);

  return {
    items: fallbackItems.length
      ? fallbackItems
      : [
          {
            name: description.trim().slice(0, 80) || "Logged meal",
            quantity: 1,
            unit: "serving",
            servingSize: 1,
            servingUnit: "serving",
            calories: 0,
            proteinGrams: 0,
            carbGrams: 0,
            fatGrams: 0,
          },
        ],
    totalCalories: 0,
    totalProtein: 0,
    totalCarbs: 0,
    totalFat: 0,
    analysis: analysisOverride?.trim() || buildFallbackAnalysis(fallbackItems),
  };
}

function normalizeAnalysisText(
  analysis: string | null | undefined,
  description: string,
  items: Array<{ name: string; quantity: number }>,
) {
  const trimmed = analysis?.trim();

  if (!trimmed) {
    return buildFallbackAnalysis(items);
  }

  if (
    trimmed.startsWith("{") ||
    trimmed.startsWith("[") ||
    trimmed.includes('"items"')
  ) {
    return buildFallbackAnalysis(items);
  }

  return trimmed;
}

// Shared types and helpers (module scope so both POST and PATCH can use them).
type ParsedMacros = {
  servingSize: number;
  servingUnit: string;
  calories: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
};

function hasRealMacros(macros: {
  calories: unknown;
  proteinGrams: unknown;
  carbGrams: unknown;
  fatGrams: unknown;
}) {
  return (
    toNumber(macros.calories) > 0 ||
    toNumber(macros.proteinGrams) > 0 ||
    toNumber(macros.carbGrams) > 0 ||
    toNumber(macros.fatGrams) > 0
  );
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "P2002"
  );
}

const mealParseSystemPrompt = `You are a nutrition analyst. A user gives a meal description with ingredients, quantities, and preparation details. Return only a valid JSON object matching this schema:
{
  "items": [
    {
      "name": "string",
      "quantity": number,
      "unit": "string",
      "servingSize": number,
      "servingUnit": "string",
      "calories": number,
      "proteinGrams": number,
      "carbGrams": number,
      "fatGrams": number
    }
  ],
  "totalCalories": number,
  "totalProtein": number,
  "totalCarbs": number,
  "totalFat": number,
  "analysis": "string"
}
CRITICAL Requirements:
1. For each item, calories/protein/carbs/fat must be per one serving.
2. Use the provided quantity to indicate how many servings the user ate.
3. If you include double quotes inside any string field (like name or analysis), you MUST escape them with a backslash (e.g., \\"item\\").`;

/**
 * Parses a meal description with Gemini. Returns the nutrition along with
 * whether it came from a validated Gemini response (`success: true`) or the
 * deterministic fallback — the caller must only cache the success case, so a
 * transient Gemini outage never gets served from cache for the whole TTL.
 */
async function parseMealWithGemini(
  description: string,
): Promise<{ success: boolean; data: MealNutrition }> {
  const result = await callGemini(
    mealParseSystemPrompt,
    description,
    parsedMealSchema,
    buildFallbackMealNutrition(description),
    {
      temperature: 0.1,
      maxOutputTokens: 2048,
      onFailure: (rawText) =>
        buildFallbackMealNutrition(description, extractAnalysisText(rawText)),
    },
  );

  if (!result.success) {
    console.error("[MEAL_PARSE]", result.error);
    return { success: false, data: result.fallback };
  }

  return {
    success: true,
    data: {
      ...result.data,
      analysis: normalizeAnalysisText(
        result.data.analysis,
        description,
        result.data.items,
      ),
    },
  };
}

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
      eatenAt: {
        gte: start,
        lte: end,
      },
    },
    orderBy: { eatenAt: "asc" },
    include: {
      items: {
        include: { food: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return NextResponse.json(meals);
});

export const POST = withApi(async (request: Request) => {
  // Cost control: sliding-window limit before any work. Keyed on the Clerk id
  // (no DB round-trip); anonymous callers fall back to their IP. No-op without
  // Upstash configured.
  const limited = await withRateLimit(request, {
    prefix: "ai:meals",
    limit: MEALS_RATE_LIMIT,
  });
  if (limited) return limited;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = mealSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  // Auth BEFORE the Gemini parse: the parse spends AI credits, so an
  // unauthenticated caller must be rejected before any spend. Previously the
  // auth check ran after the parse (only the DB write was protected) — an
  // anonymous caller could burn Gemini quota directly.
  const user = await getCurrentUser();

  // Cache the parse: the same description logged again inside the TTL costs
  // zero AI calls. Keyed per user + hashed description (hashed so a long
  // free-form description doesn't bloat the Redis key space). Only validated
  // Gemini results are cached, never fallbacks.
  const cacheKey = aiCacheKey(
    "meal-parse",
    user.id,
    aiCacheHash(parsed.data.description),
  );
  const cached = await getAiCache<MealNutrition>(cacheKey);

  let mealNutrition: MealNutrition;
  if (cached) {
    mealNutrition = cached;
  } else {
    const parse = await parseMealWithGemini(parsed.data.description);
    mealNutrition = parse.data;
    if (parse.success) {
      await setAiCache(cacheKey, mealNutrition);
    }
  }

  // Resolve each unique ingredient to its canonical food row BEFORE the
  // transaction. These are reads, and the interactive transaction below holds
  // a pooled connection for its whole lifetime — doing the bulk of the queries
  // outside it keeps the connection checkout short (a burst of concurrent meal
  // POSTs can otherwise exhaust the pg pool). Only the writes — reconciling a
  // stale row, creating new foods, and creating the meal — go inside the
  // transaction, so a failed meal never orphans half-created foods.
  const resolvedByName = new Map<
    string,
    | { kind: "existing"; foodId: string; reconcile?: ParsedMacros }
    | { kind: "new" }
  >();

  for (const item of mealNutrition.items) {
    const name = item.name.trim().replace(/\s+/g, " ");
    const key = name.toLowerCase();
    if (resolvedByName.has(key)) continue;

    const existing = await db.food.findFirst({
      where: {
        userId: user.id,
        name: { equals: name, mode: "insensitive" },
      },
      select: {
        id: true,
        calories: true,
        proteinGrams: true,
        carbGrams: true,
        fatGrams: true,
      },
    });

    resolvedByName.set(
      key,
      existing
        ? {
            kind: "existing",
            foodId: existing.id,
            // Heal a zero-macro fallback row (created during a Gemini outage)
            // with this parse's real macros, so the all-zero values are not
            // locked in for every future meal of this ingredient. Rows that
            // already have macros are authoritative and never overwritten.
            reconcile:
              !hasRealMacros(existing) && hasRealMacros(item)
                ? {
                    servingSize: item.servingSize,
                    servingUnit: item.servingUnit,
                    calories: item.calories,
                    proteinGrams: item.proteinGrams,
                    carbGrams: item.carbGrams,
                    fatGrams: item.fatGrams,
                  }
                : undefined,
          }
        : { kind: "new" },
    );
  }

  const meal = await db.$transaction(async (tx) => {
    // Reuse existing food rows instead of creating a fresh row per meal item.
    // Food is matched per user by normalized name (case-insensitive), so
    // logging the same ingredient repeatedly converges on a single canonical
    // row rather than unbounded table growth; brand-new foods keep the
    // Gemini-parsed macros.
    const foodIdByName = new Map<string, string>();
    const itemCreates: Array<{ foodId: string; quantity: number }> = [];

    for (const item of mealNutrition.items) {
      const name = item.name.trim().replace(/\s+/g, " ");
      const key = name.toLowerCase();
      let foodId = foodIdByName.get(key);

      if (!foodId) {
        const resolved = resolvedByName.get(key)!;

        if (resolved.kind === "existing") {
          foodId = resolved.foodId;
          if (resolved.reconcile) {
            await tx.food.update({
              where: { id: resolved.foodId },
              data: resolved.reconcile,
            });
          }
        } else {
          try {
            const created = await tx.food.create({
              data: {
                userId: user.id,
                name,
                brand: null,
                servingSize: item.servingSize,
                servingUnit: item.servingUnit,
                calories: item.calories,
                proteinGrams: item.proteinGrams,
                carbGrams: item.carbGrams,
                fatGrams: item.fatGrams,
              },
              select: { id: true },
            });
            foodId = created.id;
          } catch (error) {
            // Two requests raced to create the same new food; the unique
            // index on (userId, lower(name)) lets exactly one win. Reuse the
            // winner's row instead of failing the whole meal.
            if (!isUniqueViolation(error)) throw error;
            const winner = await tx.food.findFirst({
              where: {
                userId: user.id,
                name: { equals: name, mode: "insensitive" },
              },
              select: { id: true },
            });
            if (!winner) throw error;
            foodId = winner.id;
          }
        }
        foodIdByName.set(key, foodId);
      }

      itemCreates.push({ foodId, quantity: item.quantity });
    }

    return tx.meal.create({
      data: {
        userId: user.id,
        type: parsed.data.type,
        eatenAt: new Date(parsed.data.eatenAt),
        notes: `Description: ${parsed.data.description}\n\nAnalysis: ${mealNutrition.analysis}`,
        items: {
          create: itemCreates,
        },
      },
      include: {
        items: {
          include: { food: true },
          orderBy: { createdAt: "asc" },
        },
      },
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
    include: { items: true },
  });

  if (!meal) {
    return NextResponse.json({ error: "Meal not found" }, { status: 404 });
  }

  // Delete the meal (cascades to MealItem via Prisma schema).
  await db.meal.delete({ where: { id: mealId } });

  return NextResponse.json({ success: true });
});

/** PATCH /api/nutrition/meals?id=<mealId> — updates notes/description/type.
 *  If `description` is provided, re-parses the meal via Gemini (like POST) and
 *  replaces the meal items with the new analysis. Otherwise only notes/type are updated. */
export const PATCH = withApi(async (request: Request) => {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  const mealId = url.searchParams.get("id");

  if (!mealId) {
    return NextResponse.json({ error: "Meal ID is required" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const { notes, type, description, eatenAt } = body;

  const existingMeal = await db.meal.findFirst({
    where: { id: mealId, userId: user.id },
    include: { items: { include: { food: true } } },
  });

  if (!existingMeal) {
    return NextResponse.json({ error: "Meal not found" }, { status: 404 });
  }

  // If no description change, just update notes/type (lightweight path).
  if (!description) {
    const updated = await db.meal.update({
      where: { id: mealId },
      data: {
        ...(notes !== undefined && { notes }),
        ...(type !== undefined && { type }),
      },
      include: {
        items: { include: { food: true }, orderBy: { createdAt: "asc" } },
      },
    });
    return NextResponse.json(updated);
  }

  // Description changed → re-parse the meal via the same pipeline as POST.
  // Reuse the meal's original time unless a new eatenAt is provided.
  const mealTime = eatenAt ?? existingMeal.eatenAt.toISOString();
  const mealType = type ?? existingMeal.type;

  // Parse via Gemini (with fallback) — reuse existing helpers from POST.
  const parseResult = await parseMealWithGemini(description);

  if (!parseResult.success) {
    console.error("[MEAL_PATCH_PARSE] parse failed");
    // Still update notes/type even if parse failed; return current meal.
    const updated = await db.meal.update({
      where: { id: mealId },
      data: {
        notes: `Description: ${description}\n\nAnalysis: ${parseResult.data.analysis}`,
        type: mealType,
      },
      include: {
        items: { include: { food: true }, orderBy: { createdAt: "asc" } },
      },
    });
    return NextResponse.json(updated);
  }

  const mealNutrition = parseResult.data;

  // Re-resolve foods for the new items (same logic as POST).
  const resolvedByName = new Map<
    string,
    | { kind: "existing"; foodId: string; reconcile?: ParsedMacros }
    | { kind: "new" }
  >();

  for (const item of mealNutrition.items) {
    const name = item.name.trim().replace(/\s+/g, " ");
    const key = name.toLowerCase();
    if (resolvedByName.has(key)) continue;

    const existing = await db.food.findFirst({
      where: {
        userId: user.id,
        name: { equals: name, mode: "insensitive" },
      },
      select: {
        id: true,
        calories: true,
        proteinGrams: true,
        carbGrams: true,
        fatGrams: true,
      },
    });

    resolvedByName.set(
      key,
      existing
        ? {
            kind: "existing",
            foodId: existing.id,
            reconcile:
              !hasRealMacros(existing) && hasRealMacros(item)
                ? {
                    servingSize: item.servingSize,
                    servingUnit: item.servingUnit,
                    calories: item.calories,
                    proteinGrams: item.proteinGrams,
                    carbGrams: item.carbGrams,
                    fatGrams: item.fatGrams,
                  }
                : undefined,
          }
        : { kind: "new" },
    );
  }

  // Replace meal items in a transaction.
  const meal = await db.$transaction(async (tx) => {
    // Delete old meal items.
    await tx.mealItem.deleteMany({ where: { mealId } });

    const foodIdByName = new Map<string, string>();
    const itemCreates: Array<{ foodId: string; quantity: number }> = [];

    for (const item of mealNutrition.items) {
      const name = item.name.trim().replace(/\s+/g, " ");
      const key = name.toLowerCase();
      let foodId = foodIdByName.get(key);

      if (!foodId) {
        const resolved = resolvedByName.get(key)!;

        if (resolved.kind === "existing") {
          foodId = resolved.foodId;
          if (resolved.reconcile) {
            await tx.food.update({
              where: { id: resolved.foodId },
              data: resolved.reconcile,
            });
          }
        } else {
          try {
            const created = await tx.food.create({
              data: {
                userId: user.id,
                name,
                brand: null,
                servingSize: item.servingSize,
                servingUnit: item.servingUnit,
                calories: item.calories,
                proteinGrams: item.proteinGrams,
                carbGrams: item.carbGrams,
                fatGrams: item.fatGrams,
              },
            });
            foodId = created.id;
          } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            const winner = await tx.food.findFirst({
              where: {
                userId: user.id,
                name: { equals: name, mode: "insensitive" },
              },
              select: { id: true },
            });
            if (!winner) throw error;
            foodId = winner.id;
          }
        }
        foodIdByName.set(key, foodId);
      }

      itemCreates.push({ foodId, quantity: item.quantity });
    }

    return tx.meal.update({
      where: { id: mealId },
      data: {
        type: mealType,
        eatenAt: new Date(mealTime),
        notes: `Description: ${description}\n\nAnalysis: ${normalizeAnalysisText(
          mealNutrition.analysis,
          description,
          mealNutrition.items,
        )}`,
        items: {
          create: itemCreates,
        },
      },
      include: {
        items: {
          include: { food: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  });

  return NextResponse.json(meal);
});
