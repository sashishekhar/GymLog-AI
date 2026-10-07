/**
 * The deterministic half of meal logging: name matching, unit → grams, and
 * the macro arithmetic. Gemini only READS the meal ("150 g grilled chicken");
 * every number the user sees is computed here from a reference table. Pure
 * functions — shared by the API and the review screen, and unit-tested.
 */
import { CURATED_FOODS, type CuratedFood, type Per100g } from "./food-table";
import type { DraftItem, MacroTotals } from "./types";

// ── Names ───────────────────────────────────────────────────────────────────

/**
 * Words that describe preparation or size, not WHAT the food is. They are
 * stripped before matching so "grilled skinless chicken breast" finds
 * "chicken breast", while "chicken biryani" does NOT collapse to "chicken"
 * (biryani is not a descriptor).
 */
const DESCRIPTORS = new Set([
  "grilled",
  "boiled",
  "steamed",
  "roasted",
  "baked",
  "cooked",
  "raw",
  "fresh",
  "plain",
  "homemade",
  "home",
  "made",
  "style",
  "small",
  "medium",
  "large",
  "big",
  "chopped",
  "sliced",
  "diced",
  "whole",
  "lean",
  "skinless",
  "boneless",
  "hot",
  "cold",
  "warm",
  "pieces",
  "piece",
  "pcs",
  "of",
  "a",
  "an",
  "some",
  "bowl",
  "plate",
  "cup",
  "glass",
  "serving",
  "katori",
  "slice",
  "slices",
  "fried",
  "pan",
  "stir",
  "sauteed",
  "sautéed",
  "air",
  "tadka",
  "organic",
]);

/** Lower-case, strip punctuation and descriptor words, crude singular. */
export function normalizeFoodName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !DESCRIPTORS.has(w))
    .map((w) =>
      w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w,
    )
    .join(" ")
    .trim();
}

/** Word-order-insensitive key: "rice white" (USDA style) = "white rice". */
export function foodNameKey(name: string): string {
  return normalizeFoodName(name).split(" ").filter(Boolean).sort().join(" ");
}

const aliasIndex: Map<string, CuratedFood> = (() => {
  const index = new Map<string, CuratedFood>();
  for (const food of CURATED_FOODS) {
    for (const alias of [food.name, ...food.aliases]) {
      const key = foodNameKey(alias);
      // First entry wins, so table order breaks ties ("dal" → plain dal).
      if (key && !index.has(key)) index.set(key, food);
    }
  }
  return index;
})();

/**
 * Exact match on the normalized words (any order). Deliberately no substring
 * or fuzzy matching: "paneer butter masala" must never resolve to plain
 * paneer. A miss falls through to USDA / estimate, the safer failure.
 */
export function matchCurated(
  ...names: Array<string | null | undefined>
): CuratedFood | null {
  for (const name of names) {
    if (!name) continue;
    const hit = aliasIndex.get(foodNameKey(name));
    if (hit) return hit;
  }
  return null;
}

// ── Quantities ──────────────────────────────────────────────────────────────

const GRAMS_PER_UNIT: Record<string, number> = {
  g: 1,
  gm: 1,
  gms: 1,
  gram: 1,
  grams: 1,
  gr: 1,
  kg: 1000,
  kgs: 1000,
  kilo: 1000,
  // Liquids: ml ≈ g is within a few percent for milk, juice, oil-free drinks.
  ml: 1,
  l: 1000,
  litre: 1000,
  liter: 1000,
  oz: 28.35,
  lb: 453.6,
  tsp: 5,
  teaspoon: 5,
  tbsp: 14,
  tablespoon: 14,
};

/** Units that mean "one typical portion of this food". */
const PORTION_UNITS = new Set([
  "",
  "piece",
  "pieces",
  "pc",
  "pcs",
  "serving",
  "servings",
  "portion",
  "bowl",
  "bowls",
  "katori",
  "plate",
  "plates",
  "cup",
  "cups",
  "glass",
  "glasses",
  "slice",
  "slices",
  "scoop",
  "scoops",
  "egg",
  "eggs",
  "can",
  "bar",
  "handful",
  "unit",
  "units",
  "x",
  "nos",
  "no",
]);

/**
 * Grams eaten. An explicit weight/volume wins; a portion word ("2 bowls",
 * "1 roti") uses the curated portion; otherwise the parser's own estimate,
 * then one curated portion, then 100 g. Clamped to a sane 1–3000 g.
 */
export function toGrams(input: {
  quantity?: number | null;
  unit?: string | null;
  estimatedGrams?: number | null;
  serving?: { grams: number } | null;
}): number {
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1;
  const unit = (input.unit ?? "").toLowerCase().trim().replace(/\.$/, "");

  let grams: number | null = null;
  if (unit in GRAMS_PER_UNIT) {
    grams = quantity * GRAMS_PER_UNIT[unit];
  } else if (input.serving && PORTION_UNITS.has(unit)) {
    grams = quantity * input.serving.grams;
  } else if (input.estimatedGrams && input.estimatedGrams > 0) {
    grams = input.estimatedGrams;
  } else if (input.serving) {
    grams = quantity * input.serving.grams;
  }
  return clampGrams(grams ?? 100);
}

export function clampGrams(grams: number): number {
  if (!Number.isFinite(grams)) return 100;
  return Math.min(3000, Math.max(1, Math.round(grams)));
}

/** The ± chip step: one portion for countable foods, else 25/50 g. */
export function gramStep(item: Pick<DraftItem, "grams" | "serving">): number {
  if (item.serving && item.serving.grams <= 120) return item.serving.grams;
  return item.grams < 100 ? 25 : 50;
}

/** "≈ 2 roti" — only when the grams are close to a whole number of portions. */
export function portionHint(
  item: Pick<DraftItem, "grams" | "serving">,
): string | null {
  if (!item.serving) return null;
  const count = item.grams / item.serving.grams;
  const rounded = Math.round(count * 2) / 2;
  if (rounded < 0.5 || Math.abs(count - rounded) > 0.1) return null;
  const n = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `≈ ${n} × ${item.serving.label}`;
}

// ── Macros ──────────────────────────────────────────────────────────────────

const round1 = (n: number) => Math.round(n * 10) / 10;

export function macrosFor(per100g: Per100g, grams: number): MacroTotals {
  const factor = grams / 100;
  return {
    calories: Math.round(per100g.calories * factor),
    protein: round1(per100g.protein * factor),
    carbs: round1(per100g.carbs * factor),
    fat: round1(per100g.fat * factor),
  };
}

/** Totals over the ENABLED items only. */
export function draftTotals(items: DraftItem[]): MacroTotals {
  const total = items
    .filter((item) => item.enabled)
    .reduce(
      (acc, item) => {
        const m = macrosFor(item.per100g, item.grams);
        return {
          calories: acc.calories + m.calories,
          protein: acc.protein + m.protein,
          carbs: acc.carbs + m.carbs,
          fat: acc.fat + m.fat,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );
  return {
    calories: Math.round(total.calories),
    protein: round1(total.protein),
    carbs: round1(total.carbs),
    fat: round1(total.fat),
  };
}

/**
 * Sanity check on per-100 g values from an estimate or an external API:
 * physically possible amounts, and calories roughly consistent with the
 * macros (4/4/9 kcal per g, ±35% plus slack for fibre/alcohol/rounding).
 */
export function isPlausiblePer100g(p: Per100g): boolean {
  const inRange =
    p.calories >= 0 &&
    p.calories <= 900 &&
    p.protein >= 0 &&
    p.carbs >= 0 &&
    p.fat >= 0 &&
    p.protein + p.carbs + p.fat <= 105;
  if (!inRange) return false;
  const fromMacros = p.protein * 4 + p.carbs * 4 + p.fat * 9;
  return Math.abs(fromMacros - p.calories) <= Math.max(25, p.calories * 0.35);
}

// ── Hidden fat ──────────────────────────────────────────────────────────────

/** Cooking words that imply oil, ghee or butter went in. */
const FAT_COOKING =
  /\b(fr(y|ied|ies)|deep[- ]?fried|pan[- ]?fried|stir[- ]?fr\w*|saut[eé]e?d?|tadka|tempered|bhuna|roast(ed)?|curry|masala|makhani|butter)\b/i;

export function impliesCookingFat(text: string | null | undefined): boolean {
  return Boolean(text && FAT_COOKING.test(text));
}

/** Oil per fat-cooked item, capped — "fried rice + fried egg" is not 4 tbsp. */
export const HIDDEN_FAT_GRAMS_PER_ITEM = 14;
export const HIDDEN_FAT_MAX_GRAMS = 28;
