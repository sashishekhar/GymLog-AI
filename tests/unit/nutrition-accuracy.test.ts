import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Accuracy regression: real meal descriptions, parsed the way the prompt
 * asks Gemini to parse them, must land near reference values (USDA / label
 * data). USDA lookups are off, as on a deploy without USDA_FDC_API_KEY, so
 * everything comes from the curated table. Each case was badly wrong before
 * (e.g. "500 ml protein shake" logged 2,000 kcal).
 */

const state = vi.hoisted(() => ({ parsed: [] as unknown[] }));

vi.mock("@/lib/db", () => ({
  db: { food: { findFirst: vi.fn(async () => null) } },
}));
vi.mock("@/lib/nutrition/parse", () => ({
  parseMealDescription: vi.fn(async () => ({
    items: state.parsed,
    parsedBy: "ai",
  })),
}));
vi.mock("@/lib/nutrition/usda", () => ({
  searchUsda: vi.fn(async () => null),
}));

import { buildMealDraft } from "@/lib/nutrition/resolve";
import { draftTotals } from "@/lib/nutrition/engine";

beforeEach(() => {
  state.parsed = [];
});

type Case = {
  said: string;
  parsed: unknown[];
  kcal: number;
  protein: number;
};

/** Reference values ±15 % (home cooking varies; the bugs were 30–1,500 %). */
const CASES: Case[] = [
  {
    said: "200g raw chicken breast",
    parsed: [
      {
        name: "raw chicken breast",
        searchName: "chicken breast meat only raw",
        quantity: 200,
        unit: "g",
        estimatedGrams: 200,
      },
    ],
    kcal: 240,
    protein: 45,
  },
  {
    said: "100g raw rice",
    parsed: [
      {
        name: "raw rice",
        searchName: "rice white raw",
        quantity: 100,
        unit: "g",
        estimatedGrams: 100,
      },
    ],
    kcal: 360,
    protein: 6.6,
  },
  {
    said: "2 slices brown bread with 2 tbsp peanut butter",
    parsed: [
      {
        name: "brown bread",
        searchName: "bread whole wheat",
        quantity: 2,
        unit: "slice",
        estimatedGrams: 56,
      },
      {
        name: "peanut butter",
        searchName: "peanut butter",
        quantity: 2,
        unit: "tbsp",
        estimatedGrams: 32,
      },
    ],
    kcal: 326,
    protein: 15,
  },
  {
    said: "1 fried egg",
    parsed: [
      {
        name: "fried egg",
        searchName: "egg whole fried",
        quantity: 1,
        unit: "piece",
        estimatedGrams: 46,
        cookingMethod: "fried",
      },
    ],
    kcal: 90,
    protein: 6.3,
  },
  {
    said: "200g roasted chicken breast",
    parsed: [
      {
        name: "roasted chicken breast",
        searchName: "chicken breast meat only cooked roasted",
        quantity: 200,
        unit: "g",
        estimatedGrams: 200,
        cookingMethod: "roasted",
      },
    ],
    kcal: 330,
    protein: 62,
  },
  {
    said: "150g air fried chicken breast",
    parsed: [
      {
        name: "air fried chicken breast",
        searchName: "chicken breast cooked",
        quantity: 150,
        unit: "g",
        estimatedGrams: 150,
        // Gemini sometimes still says "fried"; the name wins.
        cookingMethod: "fried",
      },
    ],
    kcal: 248,
    protein: 46,
  },
  {
    said: "50g roasted chana",
    parsed: [
      {
        name: "roasted chana",
        searchName: "chickpeas roasted",
        quantity: 50,
        unit: "g",
        estimatedGrams: 50,
        cookingMethod: "roasted",
      },
    ],
    kcal: 185,
    protein: 11,
  },
  {
    said: "30g roasted almonds",
    parsed: [
      {
        name: "roasted almonds",
        searchName: "almonds dry roasted",
        quantity: 30,
        unit: "g",
        estimatedGrams: 30,
        cookingMethod: "roasted",
      },
    ],
    kcal: 175,
    protein: 6.3,
  },
  {
    said: "1 cup peanuts",
    parsed: [
      {
        name: "peanuts",
        searchName: "peanuts raw",
        quantity: 1,
        unit: "cup",
        estimatedGrams: 146,
      },
    ],
    kcal: 828,
    protein: 37.7,
  },
  {
    said: "1 cup oats",
    parsed: [
      {
        name: "oats",
        searchName: "oats rolled dry",
        quantity: 1,
        unit: "cup",
        estimatedGrams: 80,
      },
    ],
    kcal: 311,
    protein: 13.5,
  },
  {
    said: "500ml protein shake",
    parsed: [
      {
        name: "protein shake",
        searchName: "whey protein shake",
        quantity: 500,
        unit: "ml",
        estimatedGrams: 500,
      },
    ],
    kcal: 120,
    protein: 23.4,
  },
  {
    said: "1 glass full cream milk",
    parsed: [
      {
        name: "full cream milk",
        searchName: "milk whole",
        quantity: 1,
        unit: "glass",
        estimatedGrams: 250,
      },
    ],
    kcal: 218,
    protein: 8.3,
  },
  {
    said: "200g cottage cheese with berries (Western tub)",
    parsed: [
      {
        name: "cottage cheese",
        searchName: "western cottage cheese",
        quantity: 200,
        unit: "g",
        estimatedGrams: 200,
      },
    ],
    kcal: 196,
    protein: 22.2,
  },
  {
    said: "paneer bhurji with 150g cottage cheese (Indian menu wording)",
    parsed: [
      {
        name: "cottage cheese",
        searchName: "paneer",
        quantity: 150,
        unit: "g",
        estimatedGrams: 150,
      },
    ],
    kcal: 398,
    protein: 27.5,
  },
  {
    said: "2 pieces paneer (basic parser: no gram estimate)",
    parsed: [{ name: "paneer", quantity: 2, unit: "pieces" }],
    kcal: 106,
    protein: 7.3,
  },
  {
    said: "2 roti, 1 bowl dal, 1 cup rice, salad",
    parsed: [
      { name: "roti", quantity: 2, unit: "piece", estimatedGrams: 80 },
      { name: "dal", quantity: 1, unit: "bowl", estimatedGrams: 200 },
      { name: "rice", quantity: 1, unit: "cup", estimatedGrams: 160 },
      { name: "salad", quantity: 1, unit: "serving", estimatedGrams: 100 },
    ],
    kcal: 672,
    protein: 26.5,
  },
];

const within = (actual: number, expected: number, pct: number) =>
  Math.abs(actual - expected) <= Math.max(5, expected * pct);

describe("meal accuracy", () => {
  it.each(CASES.map((c) => [c.said, c] as const))("%s", async (_, c) => {
    state.parsed = c.parsed;
    const totals = draftTotals((await buildMealDraft("me", c.said)).items);
    expect(
      within(totals.calories, c.kcal, 0.15),
      `${totals.calories} kcal vs ~${c.kcal}`,
    ).toBe(true);
    expect(
      within(totals.protein, c.protein, 0.15),
      `${totals.protein} g protein vs ~${c.protein}`,
    ).toBe(true);
  });
});
