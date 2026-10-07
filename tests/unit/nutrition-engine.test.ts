import { describe, it, expect } from "vitest";
import { CURATED_FOODS, curatedByKey } from "@/lib/nutrition/food-table";
import {
  clampGrams,
  foodNameKey,
  draftTotals,
  gramStep,
  impliesCookingFat,
  isPlausiblePer100g,
  macrosFor,
  matchCurated,
  portionHint,
  toGrams,
} from "@/lib/nutrition/engine";
import { basicParse } from "@/lib/nutrition/parse";
import { extractPer100g, scoreMatch } from "@/lib/nutrition/usda";
import type { DraftItem } from "@/lib/nutrition/types";

describe("curated food table integrity", () => {
  it("has unique keys", () => {
    const keys = CURATED_FOODS.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(CURATED_FOODS.map((f) => [f.key, f] as const))(
    "%s: calories agree with protein/carbs/fat (4/4/9) and portions are sane",
    (_key, food) => {
      expect(isPlausiblePer100g(food.per100g)).toBe(true);
      expect(food.serving.grams).toBeGreaterThan(0);
      expect(food.serving.grams).toBeLessThanOrEqual(400);
    },
  );

  it("never maps one alias to two different foods", () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const food of CURATED_FOODS) {
      for (const alias of [food.name, ...food.aliases]) {
        const key = foodNameKey(alias);
        const prev = owner.get(key);
        if (prev && prev !== food.key)
          clashes.push(`${alias} → ${prev} & ${food.key}`);
        else owner.set(key, food.key);
      }
    }
    expect(clashes).toEqual([]);
  });
});

describe("matchCurated", () => {
  it("matches common Indian staples by any alias", () => {
    expect(matchCurated("chapati")?.key).toBe("roti");
    expect(matchCurated("Phulka")?.key).toBe("roti");
    expect(matchCurated("toor dal")?.key).toBe("dal");
    expect(matchCurated("dahi")?.key).toBe("curd");
  });

  it("ignores preparation and size words", () => {
    expect(matchCurated("grilled skinless chicken breast")?.key).toBe(
      "chicken-breast",
    );
    expect(matchCurated("2 large boiled eggs")?.key).toBe("egg");
  });

  it("never collapses a dish to one of its ingredients", () => {
    expect(matchCurated("paneer butter masala")?.key).toBe(
      "paneer-butter-masala",
    );
    expect(matchCurated("chicken biryani")?.key).toBe("chicken-biryani");
    expect(matchCurated("paneer tikka masala pizza")).toBeNull();
  });

  it("falls back to the search name", () => {
    expect(
      matchCurated("ghar ka khana special", "rice white cooked")?.key,
    ).toBe("white-rice");
  });

  it("returns null for unknown foods", () => {
    expect(matchCurated("kale chips")).toBeNull();
  });
});

describe("toGrams", () => {
  const roti = curatedByKey("roti")!.serving;

  it("uses explicit weights and volumes", () => {
    expect(toGrams({ quantity: 150, unit: "g" })).toBe(150);
    expect(toGrams({ quantity: 0.5, unit: "kg" })).toBe(500);
    expect(toGrams({ quantity: 250, unit: "ml" })).toBe(250);
    expect(toGrams({ quantity: 1, unit: "tbsp" })).toBe(14);
  });

  it("uses the curated portion for counted foods", () => {
    expect(toGrams({ quantity: 3, unit: "piece", serving: roti })).toBe(120);
    expect(toGrams({ quantity: 2, unit: "", serving: roti })).toBe(80);
  });

  it("falls back to the parser estimate, then a portion, then 100 g", () => {
    expect(toGrams({ quantity: 1, unit: "handful", estimatedGrams: 35 })).toBe(
      35,
    );
    expect(toGrams({ quantity: 1, unit: "something", serving: roti })).toBe(40);
    expect(toGrams({})).toBe(100);
  });

  it("clamps absurd amounts", () => {
    expect(clampGrams(100000)).toBe(3000);
    expect(clampGrams(0)).toBe(1);
    expect(clampGrams(Number.NaN)).toBe(100);
  });
});

describe("chips and hints", () => {
  const roti = { grams: 80, serving: { grams: 40, label: "1 roti" } };

  it("steps by one portion for countable foods, else 25/50 g", () => {
    expect(gramStep(roti)).toBe(40);
    expect(gramStep({ grams: 60, serving: null })).toBe(25);
    expect(
      gramStep({ grams: 200, serving: { grams: 200, label: "1 bowl" } }),
    ).toBe(50);
  });

  it("shows a portion hint only near whole portions", () => {
    expect(portionHint(roti)).toBe("≈ 2 × 1 roti");
    expect(portionHint({ grams: 55, serving: roti.serving })).toBeNull();
  });
});

describe("macros", () => {
  const rice = curatedByKey("white-rice")!.per100g;

  it("scales per-100 g values by grams", () => {
    expect(macrosFor(rice, 160)).toEqual({
      calories: 208,
      protein: 4.3,
      carbs: 45.1,
      fat: 0.5,
    });
  });

  it("totals only enabled lines", () => {
    const item = (grams: number, enabled: boolean): DraftItem => ({
      key: String(grams),
      name: "x",
      grams,
      source: "CURATED",
      sourceKey: "curated:white-rice",
      per100g: rice,
      enabled,
    });
    expect(draftTotals([item(100, true), item(100, false)]).calories).toBe(130);
  });

  it("rejects impossible nutrition", () => {
    expect(
      isPlausiblePer100g({ calories: 884, protein: 0, carbs: 0, fat: 100 }),
    ).toBe(true);
    expect(
      isPlausiblePer100g({ calories: 2000, protein: 0, carbs: 0, fat: 100 }),
    ).toBe(false);
    expect(
      isPlausiblePer100g({ calories: 50, protein: 30, carbs: 30, fat: 10 }),
    ).toBe(false);
  });
});

describe("impliesCookingFat", () => {
  it("spots fried / sautéed / tadka / curry", () => {
    for (const text of [
      "pan-fried salmon",
      "fried rice",
      "sautéed veggies",
      "dal tadka",
      "egg curry",
      "stir fry",
    ]) {
      expect(impliesCookingFat(text)).toBe(true);
    }
    expect(impliesCookingFat("boiled eggs")).toBe(false);
    expect(impliesCookingFat(null)).toBe(false);
  });
});

describe("basicParse (no-AI fallback)", () => {
  it("splits and reads leading amounts", () => {
    expect(basicParse("150g rice, 2 roti and dal + 1 glass milk")).toEqual([
      { name: "rice", quantity: 150, unit: "g" },
      { name: "roti", quantity: 2, unit: "serving" },
      { name: "dal", quantity: 1, unit: "serving" },
      { name: "milk", quantity: 1, unit: "glass" },
    ]);
  });
});

describe("USDA helpers", () => {
  it("reads both response shapes", () => {
    const search = [
      { nutrientId: 1003, value: 31 },
      { nutrientId: 1004, value: 3.57 },
      { nutrientId: 1005, value: 0 },
      { nutrientId: 1008, value: 165 },
    ];
    const abridged = [
      { number: "203", amount: 31 },
      { number: "204", amount: 3.57 },
      { number: "205", amount: 0 },
      { number: "208", amount: 165 },
    ];
    const expected = { calories: 165, protein: 31, carbs: 0, fat: 3.6 };
    expect(extractPer100g(search)).toEqual(expected);
    expect(extractPer100g(abridged)).toEqual(expected);
  });

  it("derives calories when only Atwater energy is missing too", () => {
    expect(
      extractPer100g([
        { nutrientId: 1003, value: 10 },
        { nutrientId: 1004, value: 10 },
        { nutrientId: 1005, value: 10 },
      ])?.calories,
    ).toBe(170);
  });

  it("prefers meat-only over with-skin when the user didn't say skin", () => {
    const q = "chicken breast meat only cooked roasted";
    const withSkin =
      "Chicken, broilers or fryers, breast, meat and skin, cooked, roasted";
    const meatOnly =
      "Chicken, broilers or fryers, breast, meat only, cooked, roasted";
    expect(scoreMatch(q, meatOnly)).toBeGreaterThan(scoreMatch(q, withSkin));
  });
});
