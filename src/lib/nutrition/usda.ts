import { aiCacheHash, getAiCache, setAiCache } from "@/lib/ai-cache";
import { isPlausiblePer100g } from "./engine";
import type { Per100g } from "./food-table";

/**
 * USDA FoodData Central client — the second lookup tier after the curated
 * table. Optional: without `USDA_FDC_API_KEY` every lookup returns null and
 * the item falls back to a labelled estimate. Free key:
 * https://fdc.nal.usda.gov/api-key-signup
 *
 * Only "Foundation" and "SR Legacy" foods are searched: they are generic
 * foods with lab values per 100 g, unlike branded products (per-serving,
 * label data) which would need serving conversion.
 */

const BASE = "https://api.nal.usda.gov/fdc/v1";
const TIMEOUT_MS = 6000;
const CACHE_TTL_SECONDS = 30 * 24 * 3600;

export interface UsdaFood {
  fdcId: number;
  description: string;
  per100g: Per100g;
}

// Per-process fallback cache, so repeated lookups are free even without Redis.
const memory = new Map<string, UsdaFood | null>();

function apiKey(): string | null {
  return process.env.USDA_FDC_API_KEY?.trim() || null;
}

export function isUsdaConfigured(): boolean {
  return apiKey() !== null;
}

type RawNutrient = {
  nutrientId?: number;
  value?: number;
  number?: string;
  amount?: number;
  nutrient?: { id?: number; number?: string };
};

/**
 * Pulls kcal/protein/carbs/fat from either response shape: search results use
 * `{ nutrientId, value }`, the abridged food endpoint `{ number, amount }`.
 * Foundation foods sometimes omit plain "Energy" (1008/208) and report the
 * Atwater variants instead (2047/2048), so those are accepted too; failing
 * all of them, calories are derived from the macros.
 */
export function extractPer100g(nutrients: RawNutrient[]): Per100g | null {
  const get = (ids: number[], numbers: string[]): number | undefined => {
    for (const n of nutrients) {
      const id = n.nutrientId ?? n.nutrient?.id;
      const num = n.number ?? n.nutrient?.number;
      if (
        (id !== undefined && ids.includes(id)) ||
        (num && numbers.includes(num))
      ) {
        const v = n.value ?? n.amount;
        if (typeof v === "number" && Number.isFinite(v)) return v;
      }
    }
    return undefined;
  };

  const protein = get([1003], ["203"]);
  const fat = get([1004], ["204"]);
  const carbs = get([1005], ["205"]);
  if (protein === undefined || fat === undefined || carbs === undefined)
    return null;

  const calories =
    get([1008], ["208"]) ??
    get([2047, 2048], ["957", "958"]) ??
    protein * 4 + carbs * 4 + fat * 9;

  const per100g = {
    calories: Math.round(calories),
    protein: Math.round(protein * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
  };
  return isPlausiblePer100g(per100g) ? per100g : null;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2);

/**
 * Picks the best of the top hits instead of blindly taking the first: USDA's
 * #1 for "chicken breast cooked roasted" is the WITH-SKIN entry (197 vs 165
 * kcal). Score = query words present, minus a small penalty per extra word,
 * minus a big one for skin/fried/breaded the user never said.
 */
export function scoreMatch(query: string, description: string): number {
  const q = new Set(words(query));
  const d = words(description);
  const hits = d.filter((w) => q.has(w)).length;
  let score = hits * 2 - (d.length - hits) * 0.15;
  for (const unwanted of [
    "skin",
    "fried",
    "breaded",
    "batter",
    "sweetened",
    "canned",
  ]) {
    if (
      d.some((w) => w.startsWith(unwanted)) &&
      ![...q].some((w) => w.startsWith(unwanted))
    ) {
      score -= 3;
    }
  }
  return hits === 0 ? -Infinity : score;
}

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      console.error("[USDA] HTTP", res.status);
      return null;
    }
    return await res.json();
  } catch (error) {
    console.error("[USDA]", error instanceof Error ? error.message : error);
    return null;
  }
}

async function cached(
  key: string,
  load: () => Promise<UsdaFood | null>,
): Promise<UsdaFood | null> {
  if (memory.has(key)) return memory.get(key)!;
  const hit = await getAiCache<UsdaFood | { miss: true }>(key);
  if (hit) {
    const value = "miss" in hit ? null : hit;
    memory.set(key, value);
    return value;
  }
  const value = await load();
  memory.set(key, value);
  // Misses are cached too (shorter), so an unknown food doesn't re-query USDA
  // on every keystroke-retry.
  await setAiCache(
    key,
    value ?? { miss: true },
    value ? CACHE_TTL_SECONDS : 24 * 3600,
  );
  if (value) {
    // Remember the food by id as well — the save path re-validates by id.
    memory.set(`usda-food:${value.fdcId}`, value);
    await setAiCache(`usda-food:${value.fdcId}`, value, CACHE_TTL_SECONDS);
  }
  return value;
}

export async function searchUsda(query: string): Promise<UsdaFood | null> {
  const key = apiKey();
  const q = query.trim().toLowerCase();
  if (!key || q.length < 2) return null;

  return cached(`usda-search:${aiCacheHash(q)}`, async () => {
    const url =
      `${BASE}/foods/search?api_key=${encodeURIComponent(key)}` +
      `&query=${encodeURIComponent(q)}` +
      `&dataType=${encodeURIComponent("Foundation,SR Legacy")}&pageSize=8`;
    const json = (await fetchJson(url)) as {
      foods?: Array<{
        fdcId: number;
        description: string;
        foodNutrients: RawNutrient[];
      }>;
    } | null;

    const ranked = (json?.foods ?? [])
      .map((food) => ({ food, score: scoreMatch(q, food.description) }))
      .filter((r) => r.score > -Infinity)
      .sort((a, b) => b.score - a.score);

    for (const { food } of ranked) {
      const per100g = extractPer100g(food.foodNutrients ?? []);
      if (per100g) {
        return { fdcId: food.fdcId, description: food.description, per100g };
      }
    }
    return null;
  });
}

/** Authoritative values for a known FDC id (used when saving a meal). */
export async function getUsdaFood(fdcId: number): Promise<UsdaFood | null> {
  const key = apiKey();
  if (!key || !Number.isInteger(fdcId) || fdcId <= 0) return null;

  const cacheKey = `usda-food:${fdcId}`;
  if (memory.has(cacheKey)) return memory.get(cacheKey)!;
  const hit = await getAiCache<UsdaFood>(cacheKey);
  if (hit) return hit;

  const json = (await fetchJson(
    `${BASE}/food/${fdcId}?api_key=${encodeURIComponent(key)}&format=abridged&nutrients=203,204,205,208`,
  )) as {
    fdcId?: number;
    description?: string;
    foodNutrients?: RawNutrient[];
  } | null;
  const per100g = json?.foodNutrients
    ? extractPer100g(json.foodNutrients)
    : null;
  const value = per100g
    ? { fdcId, description: json?.description ?? `USDA food ${fdcId}`, per100g }
    : null;
  if (value) {
    memory.set(cacheKey, value);
    await setAiCache(cacheKey, value, CACHE_TTL_SECONDS);
  }
  return value;
}
