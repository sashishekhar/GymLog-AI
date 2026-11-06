import { z } from "zod";

import { callGemini } from "@/lib/ai";
import {
  aiCacheHash,
  aiCacheKey,
  getAiCache,
  setAiCache,
} from "@/lib/ai-cache";

/**
 * Step 1 of logging a meal: turn free text into structured items. Gemini is
 * used ONLY as a reader here — what was eaten and how much. It never totals
 * calories; the one number it may give (`estimatePer100g`) is used solely
 * when a food is in neither the curated table nor USDA, and is shown to the
 * user as "Estimated".
 */

const per100gSchema = z.object({
  calories: z.coerce.number().nonnegative(),
  protein: z.coerce.number().nonnegative(),
  carbs: z.coerce.number().nonnegative(),
  fat: z.coerce.number().nonnegative(),
});

const parsedItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  searchName: z.string().trim().max(120).nullish(),
  quantity: z.coerce.number().positive().nullish(),
  unit: z.string().trim().max(30).nullish(),
  estimatedGrams: z.coerce.number().positive().max(5000).nullish(),
  cookingMethod: z.string().trim().max(40).nullish(),
  estimatePer100g: per100gSchema.nullish(),
});

const parsedMealSchema = z.object({
  items: z.array(parsedItemSchema).min(1).max(20),
});

export type ParsedItem = z.infer<typeof parsedItemSchema>;

const SYSTEM_PROMPT = `You read meal descriptions for a fitness app used mostly in India. Split the description into the separate foods that were eaten and return ONLY this JSON:
{
  "items": [
    {
      "name": "grilled chicken breast",
      "searchName": "chicken breast meat only cooked roasted",
      "quantity": 150,
      "unit": "g",
      "estimatedGrams": 150,
      "cookingMethod": "grilled",
      "estimatePer100g": { "calories": 165, "protein": 31, "carbs": 0, "fat": 3.6 }
    }
  ]
}
Rules:
- One item per food. Split salads, bowls and combos into their main ingredients ("chicken salad with avocado" → chicken, salad greens, avocado).
- Keep well-known single dishes as ONE item with their usual name: dal, rajma, chole, sambar, biryani, poha, upma, khichdi, idli, dosa, paratha, palak paneer, paneer butter masala, butter chicken, chicken curry, sabzi, samosa.
- quantity + unit = exactly what the user said: "2 roti" → 2, "piece"; "1 bowl dal" → 1, "bowl"; "150g rice" → 150, "g"; "a glass of milk" → 1, "glass". If no amount is given use 1 and "serving".
- estimatedGrams = your best estimate of the total grams eaten, using typical Indian home portions when no weight is given (1 roti ≈ 40 g, 1 katori/bowl dal ≈ 200 g, 1 cup cooked rice ≈ 160 g, 1 egg ≈ 50 g).
- searchName = a short generic English name in USDA style, stating raw or cooked (e.g. "rice white cooked", "egg whole boiled").
- If the user weighed food before cooking ("raw", "uncooked", "dry"), keep that word in name and searchName ("200g raw chicken breast" → name "raw chicken breast").
- cookingMethod = how it was cooked if the user said or it is implied by the dish name (fried, sauteed, grilled, boiled, baked, tadka, air fried), else null. Air fryer food is "air fried", never "fried".
- "cottage cheese": in Indian meals (bhurji, tikka, curry, sabzi) it means paneer — use searchName "paneer". The Western tub kind (with fruit, on toast, low fat) gets searchName "western cottage cheese".
- A protein shake is one item named "protein shake"; quantity + unit as said ("500 ml", "1 scoop"). Milk or fruit blended in are separate items.
- estimatePer100g = typical nutrition per 100 g of the food as eaten.
- Do NOT add foods the user did not mention. Do NOT add cooking oil unless the user mentioned oil, ghee or butter.
- Escape any double quotes inside strings with a backslash.`;

export interface ParseResult {
  items: ParsedItem[];
  parsedBy: "ai" | "basic";
}

/** Gemini parse, cached per user + description (only successes are cached). */
export async function parseMealDescription(
  userId: string,
  description: string,
): Promise<ParseResult> {
  const cacheKey = aiCacheKey(
    "meal-parse-v3",
    userId,
    aiCacheHash(description.trim().toLowerCase()),
  );
  const cached = await getAiCache<ParsedItem[]>(cacheKey);
  if (cached) return { items: cached, parsedBy: "ai" };

  const fallback = { items: basicParse(description) };
  const result = await callGemini(
    SYSTEM_PROMPT,
    description,
    parsedMealSchema,
    fallback,
    {
      temperature: 0,
      maxOutputTokens: 2048,
    },
  );

  if (!result.success) {
    console.error("[MEAL_PARSE]", result.error);
    return { items: result.fallback.items, parsedBy: "basic" };
  }
  await setAiCache(cacheKey, result.data.items);
  return { items: result.data.items, parsedBy: "ai" };
}

const AMOUNT =
  /^(\d+(?:\.\d+)?)\s*(kg|g|gms?|grams?|ml|l|cups?|bowls?|katori|plates?|pieces?|pcs|tbsp|tsp|slices?|glass(?:es)?|scoops?)?\b\.?\s*(?:of\s+)?(.+)$/i;

/**
 * No-AI fallback: split on commas / "and" / "+" / newlines and read a leading
 * amount ("150g rice", "2 roti"). Good enough for the way people actually
 * type meals; anything it can't match is resolved (or estimated) per item.
 */
export function basicParse(description: string): ParsedItem[] {
  return description
    .split(/,|;|\n|\+|\band\b|\bwith\b/i)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 1)
    .slice(0, 20)
    .map((chunk) => {
      const m = chunk.match(AMOUNT);
      if (!m) return { name: chunk, quantity: 1, unit: "serving" };
      return {
        name: m[3].trim(),
        quantity: Number(m[1]),
        // A number with no unit is a count ("2 roti", "10 almonds").
        unit: (m[2] ?? "").toLowerCase(),
      };
    });
}
