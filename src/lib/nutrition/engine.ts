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
  "uncooked",
]);

/** Filler only — the "exact" key keeps raw / roasted / fried / sizes. */
const FILLER = new Set(["a", "an", "of", "some", "the"]);

const singular = (w: string) =>
  w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;

function words(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Lower-case, strip punctuation and descriptor words, crude singular. */
export function normalizeFoodName(name: string): string {
  return words(name)
    .filter((w) => !DESCRIPTORS.has(w))
    .map(singular)
    .join(" ")
    .trim();
}

/** Word-order-insensitive key: "rice white" (USDA style) = "white rice". */
export function foodNameKey(name: string): string {
  return normalizeFoodName(name).split(" ").filter(Boolean).sort().join(" ");
}

/**
 * The stricter key: only filler words dropped, so "roasted chana", "raw rice"
 * and "fried egg" keep the word that changes the numbers.
 */
export function exactFoodKey(name: string): string {
  return words(name)
    .filter((w) => !FILLER.has(w))
    .map(singular)
    .sort()
    .join(" ");
}

/** "raw chicken", "uncooked rice" — weighed before cooking. */
export function saysRaw(name: string): boolean {
  return /\b(raw|uncooked)\b/i.test(name);
}

function buildIndex(keyOf: (name: string) => string) {
  const index = new Map<string, CuratedFood>();
  for (const food of CURATED_FOODS) {
    for (const alias of [food.name, ...food.aliases]) {
      const key = keyOf(alias);
      // First entry wins, so table order breaks ties ("dal" → plain dal).
      if (key && !index.has(key)) index.set(key, food);
    }
  }
  return index;
}

const exactIndex = buildIndex(exactFoodKey);
const looseIndex = buildIndex(foodNameKey);

/**
 * Match on the normalized words (any order): first the exact words ("roasted
 * chana" is its own food), then with preparation words dropped ("grilled
 * skinless chicken breast" → chicken breast). Deliberately no substring or
 * fuzzy matching: "paneer butter masala" must never resolve to plain paneer.
 * A description that says raw never lands on a cooked food. A miss falls
 * through to USDA / estimate, the safer failure.
 */
export function matchCurated(
  ...names: Array<string | null | undefined>
): CuratedFood | null {
  for (const name of names) {
    if (!name) continue;
    const exact = exactIndex.get(exactFoodKey(name));
    if (exact) return exact;
    const loose = looseIndex.get(foodNameKey(name));
    if (loose && !(loose.cooked && saysRaw(name))) return loose;
  }
  return null;
}

// ── Quantities ──────────────────────────────────────────────────────────────

const WEIGHT_GRAMS: Record<string, number> = {
  g: 1,
  kg: 1000,
  oz: 28.35,
  lb: 453.6,
};

/** Liquids: ml ≈ g is within a few percent for milk, juice, oil-free drinks. */
const VOLUME_ML: Record<string, number> = { ml: 1, l: 1000 };

/** Used only when the food has no weight of its own for the spoon. */
const SPOON_GRAMS: Record<string, number> = { tbsp: 14, tsp: 5 };

/** Containers a drink is poured into — a shake by the glass is a serving. */
const DRINK_CONTAINERS = new Set(["glass", "cup", "bottle", "shaker", "mug"]);

/** Words that are a container or a portion, not a countable thing. */
const NOT_COUNTABLE = new Set([
  "cup",
  "bowl",
  "plate",
  "glass",
  "serving",
  "handful",
  "tbsp",
  "tsp",
  "scoop",
  "can",
  "pack",
  "square",
]);

const UNIT_SYNONYMS: Record<string, string> = {
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  gr: "g",
  grm: "g",
  kgs: "kg",
  kilo: "kg",
  kilos: "kg",
  kilogram: "kg",
  kilograms: "kg",
  mls: "ml",
  millilitre: "ml",
  millilitres: "ml",
  milliliter: "ml",
  milliliters: "ml",
  ltr: "l",
  litre: "l",
  litres: "l",
  liter: "l",
  liters: "l",
  lbs: "lb",
  pound: "lb",
  pounds: "lb",
  ounce: "oz",
  ounces: "oz",
  tbs: "tbsp",
  tbl: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  katori: "bowl",
  katoris: "bowl",
  glasses: "glass",
  pc: "piece",
  pcs: "piece",
  pieces: "piece",
  nos: "",
  no: "",
  x: "",
  unit: "",
  units: "",
  number: "",
  portion: "serving",
  portions: "serving",
  servings: "serving",
};

/** "Katoris" → "bowl", "Pcs." → "piece", "tablespoons" → "tbsp". */
export function normalizeUnit(unit: string | null | undefined): string {
  const u = (unit ?? "").toLowerCase().trim().replace(/\.$/, "");
  if (u in UNIT_SYNONYMS) return UNIT_SYNONYMS[u];
  return singular(u);
}

const LABEL = /^(½|¼|\d+(?:\.\d+)?)\s+([a-z]+)$/i;

/**
 * Grams per unit for a food: its serving label ("1 roti" → roti = 40,
 * "½ cup" → cup = 80), "piece" for countable foods, then explicit `units`.
 * Labels like "2-egg omelette" give nothing (ambiguous).
 */
export function unitGrams(food: {
  serving: { grams: number; label: string };
  units?: Record<string, number>;
}): Record<string, number> {
  const table: Record<string, number> = {};
  const m = food.serving.label.trim().match(LABEL);
  if (m) {
    const count = m[1] === "½" ? 0.5 : m[1] === "¼" ? 0.25 : Number(m[1]);
    const noun = normalizeUnit(m[2]);
    if (count > 0 && noun) {
      const per = food.serving.grams / count;
      table[noun] = per;
      if (!NOT_COUNTABLE.has(noun)) table.piece = per;
    }
  }
  for (const [unit, grams] of Object.entries(food.units ?? {})) {
    table[normalizeUnit(unit)] = grams;
  }
  return table;
}

/**
 * Grams eaten, in this order:
 * 1. a weight ("150 g"), or a volume of a liquid ("250 ml");
 * 2. a unit this food has a weight for ("1 cup" peanuts = 146 g, "2 roti");
 * 3. a powder by the glass / ml — one serving ("500 ml protein shake");
 * 4. a bare count — one piece each when the food has a piece weight
 *    ("10 almonds"), else its portion; "serving" — the portion;
 * 5. a spoon — 14 / 5 g;
 * 6. the parser's own estimate ("2 pieces" of something uncountable);
 * 7. one portion per unit, then 100 g.
 * Clamped to a sane 1–3000 g.
 */
export function toGrams(input: {
  quantity?: number | null;
  unit?: string | null;
  estimatedGrams?: number | null;
  serving?: { grams: number; label?: string } | null;
  units?: Record<string, number> | null;
  volumeIsServing?: boolean;
}): number {
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1;
  const unit = normalizeUnit(input.unit);
  const serving = input.serving ?? null;
  const perUnit = input.units ?? {};

  let grams: number | null = null;
  if (unit in WEIGHT_GRAMS) {
    grams = quantity * WEIGHT_GRAMS[unit];
  } else if (unit in VOLUME_ML) {
    grams =
      input.volumeIsServing && serving
        ? serving.grams
        : quantity * VOLUME_ML[unit];
  } else if (unit in perUnit) {
    grams = quantity * perUnit[unit];
  } else if (input.volumeIsServing && serving && DRINK_CONTAINERS.has(unit)) {
    grams = quantity * serving.grams;
  } else if (unit === "" && perUnit.piece) {
    // A bare count of a countable thing: "10 almonds", "2 roti".
    grams = quantity * perUnit.piece;
  } else if (serving && (unit === "" || unit === "serving")) {
    grams = quantity * serving.grams;
  } else if (unit in SPOON_GRAMS) {
    grams = quantity * SPOON_GRAMS[unit];
  } else if (input.estimatedGrams && input.estimatedGrams > 0) {
    grams = input.estimatedGrams;
  } else if (serving) {
    grams = quantity * serving.grams;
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

// ── Numbers the user enters ─────────────────────────────────────────────────

/**
 * Per-100 g values from what the user typed for a food we found no numbers
 * for (amounts are for the portion on screen). Protein, carbs and fat are
 * optional; calories they don't account for are counted as carbs, so the
 * numbers always add up (the server rejects ones that don't).
 */
export function per100gFromEntry(
  entry: {
    calories: number;
    protein?: number | null;
    carbs?: number | null;
    fat?: number | null;
  },
  grams: number,
): Per100g {
  const kcal = Math.max(0, entry.calories);
  const protein = Math.max(0, entry.protein ?? 0);
  const fat = Math.max(0, entry.fat ?? 0);
  const carbs =
    entry.carbs === null || entry.carbs === undefined
      ? Math.max(0, (kcal - protein * 4 - fat * 9) / 4)
      : Math.max(0, entry.carbs);
  const k = 100 / Math.max(1, grams);
  const r = (n: number) => Math.round(n * k * 10) / 10;
  return {
    calories: Math.round(kcal * k),
    protein: r(protein),
    carbs: r(carbs),
    fat: r(fat),
  };
}

/** Why an item can't be saved yet, or null. Only for foods we had no numbers for. */
export function missingNumbersProblem(
  item: Pick<DraftItem, "enabled" | "needsNumbers" | "per100g">,
): string | null {
  if (!item.enabled || !item.needsNumbers) return null;
  const p = item.per100g;
  if (p.calories <= 0) return "Enter the calories for this food.";
  if (p.calories > 900 || p.protein + p.carbs + p.fat > 105)
    return "That's more than a food can have for this weight. Check the grams.";
  if (!isPlausiblePer100g(p))
    return "Protein, carbs and fat don't add up to the calories.";
  return null;
}

// ── Hidden fat ──────────────────────────────────────────────────────────────

/**
 * Cooking words that imply oil, ghee or butter went in. Not "roasted" (oven
 * or dry roasting adds little) and not "butter" (peanut butter, buttermilk;
 * butter dishes already carry their fat).
 */
const FAT_COOKING =
  /\b(fr(y|ied|ies)|deep[- ]?fried|pan[- ]?fried|stir[- ]?fr\w*|saut[eé]e?d?|tadka|tempered|bhuna|curry|masala|makhani)\b/i;

/** Said outright that no oil went in. */
const NO_FAT =
  /\b(air[- ]?fr\w*|airfr\w*|no[- ]oil|oil[- ]?free|without oil|zero oil|dry[- ]roast\w*)\b/i;

export function impliesCookingFat(
  ...texts: Array<string | null | undefined>
): boolean {
  const present = texts.filter((t): t is string => Boolean(t));
  if (present.some((t) => NO_FAT.test(t))) return false;
  return present.some((t) => FAT_COOKING.test(t));
}

/**
 * Oil for one fat-cooked item, scaled to the portion: ~5 % of its weight,
 * between a teaspoon (5 g) and a tablespoon (14 g). A fried egg is not a
 * tablespoon of oil; a plate of fried rice is.
 */
export function hiddenFatGrams(itemGrams: number): number {
  return Math.min(
    HIDDEN_FAT_MAX_PER_ITEM,
    Math.max(HIDDEN_FAT_MIN_PER_ITEM, Math.round(itemGrams * 0.05)),
  );
}

export const HIDDEN_FAT_MIN_PER_ITEM = 5;
export const HIDDEN_FAT_MAX_PER_ITEM = 14;
/** Cap for the whole meal — "fried rice + fried egg" is not 4 tbsp. */
export const HIDDEN_FAT_MAX_GRAMS = 28;
