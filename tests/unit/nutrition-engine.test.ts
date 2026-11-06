import { describe, it, expect } from "vitest";
import {
  COOKED_KEYS,
  CURATED_FOODS,
  curatedByKey,
} from "@/lib/nutrition/food-table";
import {
  clampGrams,
  exactFoodKey,
  draftTotals,
  gramStep,
  impliesCookingFat,
  isPlausiblePer100g,
  macrosFor,
  matchCurated,
  normalizeUnit,
  portionHint,
  saysRaw,
  toGrams,
  unitGrams,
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

  it("never maps one exact alias to two different foods", () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const food of CURATED_FOODS) {
      for (const alias of [food.name, ...food.aliases]) {
        const key = exactFoodKey(alias);
        const prev = owner.get(key);
        if (prev && prev !== food.key)
          clashes.push(`${alias} → ${prev} & ${food.key}`);
        else owner.set(key, food.key);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("finds every food by each of its aliases", () => {
    const misrouted: string[] = [];
    for (const food of CURATED_FOODS) {
      for (const alias of food.aliases) {
        const hit = matchCurated(alias)?.key;
        if (hit !== food.key) misrouted.push(`${alias} → ${hit}`);
      }
    }
    expect(misrouted).toEqual([]);
  });

  it("lists only real foods as cooked", () => {
    for (const key of COOKED_KEYS) expect(curatedByKey(key)).toBeDefined();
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

describe("raw vs cooked and preparation words", () => {
  it("matches raw entries when the user says raw or uncooked", () => {
    expect(matchCurated("raw chicken breast")?.key).toBe("chicken-breast-raw");
    expect(matchCurated("Chicken breast, raw")?.key).toBe("chicken-breast-raw");
    expect(matchCurated("uncooked basmati rice")?.key).toBe("white-rice-raw");
    expect(matchCurated("raw toor dal")?.key).toBe("dal-raw");
    expect(saysRaw("raw rice")).toBe(true);
    expect(saysRaw("rice")).toBe(false);
  });

  it("never lands a raw description on a cooked food", () => {
    // No raw mutton / raw salmon entry: fall through to USDA, not curry.
    expect(matchCurated("raw mutton")).toBeNull();
    expect(matchCurated("raw salmon")).toBeNull();
    // Foods that are the same raw or not still match.
    expect(matchCurated("raw paneer")?.key).toBe("paneer");
    expect(matchCurated("raw egg")?.key).toBe("egg");
  });

  it("keeps words that change the numbers", () => {
    expect(matchCurated("roasted chana")?.key).toBe("roasted-chana");
    expect(matchCurated("chana")?.key).toBe("chickpeas-boiled");
    expect(matchCurated("2 fried eggs")?.key).toBe("egg-fried");
    expect(matchCurated("butter naan")?.key).toBe("butter-naan");
    expect(matchCurated("roasted chicken breast")?.key).toBe("chicken-breast");
  });

  it("lets the parser decide what cottage cheese means", () => {
    expect(matchCurated("cottage cheese")).toBeNull();
    expect(matchCurated("cottage cheese", "paneer")?.key).toBe("paneer");
    expect(matchCurated("cottage cheese", "western cottage cheese")?.key).toBe(
      "cottage-cheese",
    );
  });
});

describe("units", () => {
  it("normalizes unit words", () => {
    expect(normalizeUnit("Katoris")).toBe("bowl");
    expect(normalizeUnit("pcs.")).toBe("piece");
    expect(normalizeUnit("tablespoons")).toBe("tbsp");
    expect(normalizeUnit("rotis")).toBe("roti");
    expect(normalizeUnit("nos")).toBe("");
    expect(normalizeUnit(null)).toBe("");
  });

  it("derives grams per unit from the serving label", () => {
    expect(unitGrams(curatedByKey("oats-dry")!)).toMatchObject({ cup: 80 });
    expect(unitGrams(curatedByKey("roti")!)).toMatchObject({
      roti: 40,
      piece: 40,
    });
    expect(unitGrams(curatedByKey("hummus")!)).toMatchObject({ tbsp: 15 });
    // A container is not a "piece".
    expect(unitGrams(curatedByKey("dal")!).piece).toBeUndefined();
    // Explicit units win.
    expect(unitGrams(curatedByKey("peanuts")!).cup).toBe(146);
  });

  const forFood = (key: string) => {
    const food = curatedByKey(key)!;
    return {
      serving: food.serving,
      units: unitGrams(food),
      volumeIsServing: food.volumeIsServing,
    };
  };

  it("uses the food's own weight for a unit", () => {
    expect(toGrams({ quantity: 1, unit: "cup", ...forFood("peanuts") })).toBe(
      146,
    );
    expect(
      toGrams({ quantity: 2, unit: "tbsp", ...forFood("peanut-butter") }),
    ).toBe(32);
    expect(toGrams({ quantity: 3, unit: "rotis", ...forFood("roti") })).toBe(
      120,
    );
    expect(toGrams({ quantity: 2, unit: "pieces", ...forFood("paneer") })).toBe(
      40,
    );
  });

  it("counts a powder by the glass or ml as servings", () => {
    const shake = forFood("protein-shake");
    expect(toGrams({ quantity: 500, unit: "ml", ...shake })).toBe(30);
    expect(toGrams({ quantity: 2, unit: "glass", ...shake })).toBe(60);
    expect(toGrams({ quantity: 2, unit: "scoops", ...shake })).toBe(60);
    // A real liquid by ml is grams.
    expect(toGrams({ quantity: 300, unit: "ml", ...forFood("milk") })).toBe(
      300,
    );
  });

  it("counts a bare number as pieces when the food has a piece weight", () => {
    expect(toGrams({ quantity: 10, unit: "", ...forFood("almonds") })).toBe(12);
    expect(toGrams({ quantity: 2, unit: "", ...forFood("roti") })).toBe(80);
    // "serving" is still a portion, and a bare count of an uncountable food too.
    expect(
      toGrams({ quantity: 1, unit: "serving", ...forFood("almonds") }),
    ).toBe(28);
    expect(toGrams({ quantity: 2, unit: "", ...forFood("dal") })).toBe(400);
  });

  it("prefers the parser's estimate over one portion for unknown units", () => {
    expect(
      toGrams({
        quantity: 1,
        unit: "plate",
        estimatedGrams: 280,
        ...forFood("white-rice"),
      }),
    ).toBe(280);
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

  it("ignores roasting, air frying, 'no oil' and butters", () => {
    for (const text of [
      "roasted chicken",
      "dry roasted peanuts",
      "air fried chicken",
      "air-fried fries",
      "fried rice with no oil",
      "oil free fry",
      "peanut butter",
      "buttermilk",
    ]) {
      expect(impliesCookingFat(text), text).toBe(false);
    }
    // Any text saying no oil wins over a cooking method that says fried.
    expect(impliesCookingFat("fried", "air fried chicken")).toBe(false);
  });
});

describe("basicParse (no-AI fallback)", () => {
  it("splits and reads leading amounts", () => {
    expect(basicParse("150g rice, 2 roti and dal + 1 glass milk")).toEqual([
      { name: "rice", quantity: 150, unit: "g" },
      { name: "roti", quantity: 2, unit: "" },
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
