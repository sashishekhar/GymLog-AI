import type { Per100g } from "./food-table";

export type { Per100g } from "./food-table";

/** Where a draft item's numbers came from — shown to the user as a badge. */
export type ItemSource = "USER" | "CURATED" | "USDA" | "ESTIMATE";

/**
 * One reviewed line of a meal. The client edits only `grams` and `enabled`;
 * the server re-derives the numbers from `sourceKey` when saving (except for
 * the user's own estimates), so a tampered draft can't corrupt shared foods.
 */
export interface DraftItem {
  /** Client list key — not persisted. */
  key: string;
  name: string;
  grams: number;
  source: ItemSource;
  /** "curated:roti" | "usda:171477" | "user:<foodId>" | "estimate:<hash>" */
  sourceKey: string;
  per100g: Per100g;
  /** The reference entry the numbers came from ("Chicken breast (cooked,
   *  skinless)", a USDA description), shown so the user can spot a mismatch. */
  matchedAs?: string | null;
  /** Typical portion, for the "≈ 2 roti" hint and the ± step. */
  serving?: { grams: number; label: string } | null;
  /** The auto-added "cooking oil?" line for fried/sautéed food. */
  hiddenFat?: boolean;
  /** Unchecked items (e.g. a switched-off oil toggle) are not logged. */
  enabled: boolean;
  /** No nutrition found anywhere: calories must be entered before saving. */
  needsNumbers?: boolean;
}

export interface MealDraft {
  description: string;
  items: DraftItem[];
  /** Plain-language notes for the review screen ("couldn't find X …"). */
  warnings: string[];
  /** Whether Gemini read the description, or the offline splitter did. */
  parsedBy: "ai" | "basic";
}

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}
