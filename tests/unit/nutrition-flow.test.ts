import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Meal logging end to end — parse → resolve → hidden oil → save — with
 * Gemini, USDA and Prisma replaced by in-memory fakes. Verifies the rules that
 * make the numbers trustworthy: lookup order, the hidden-fat check, and that
 * a client can't change where saved numbers come from.
 */

type FoodRow = {
  id: string;
  userId: string | null;
  name: string;
  source: string;
  sourceKey: string | null;
  servingSize: number;
  servingUnit: string;
  calories: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
};

const state = vi.hoisted(() => ({
  parsed: [] as unknown[],
  parsedBy: "ai" as "ai" | "basic",
  usda: null as null | {
    fdcId: number;
    description: string;
    per100g: Record<string, number>;
  },
  usdaById: null as null | {
    fdcId: number;
    description: string;
    per100g: Record<string, number>;
  },
  foods: [] as FoodRow[],
  meals: [] as unknown[],
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "me" }),
}));
vi.mock("@/lib/rate-limit", () => ({
  withRateLimit: vi.fn().mockResolvedValue(null),
  MEALS_RATE_LIMIT: 20,
}));
vi.mock("@/lib/nutrition/parse", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/nutrition/parse")>()),
  parseMealDescription: vi.fn(async () => ({
    items: state.parsed,
    parsedBy: state.parsedBy,
  })),
}));
vi.mock("@/lib/nutrition/usda", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/nutrition/usda")>()),
  searchUsda: vi.fn(async () => state.usda),
  getUsdaFood: vi.fn(async () => state.usdaById),
}));
vi.mock("@/lib/db", () => {
  const food = {
    findFirst: vi.fn(
      async ({ where }: { where: Record<string, unknown> }) =>
        state.foods.find((f) => {
          if (where.id && f.id !== where.id) return false;
          if ("userId" in where && f.userId !== where.userId) return false;
          if (where.source && f.source !== where.source) return false;
          const name = where.name as { equals: string } | undefined;
          if (name && f.name.toLowerCase() !== name.equals.toLowerCase())
            return false;
          return true;
        }) ?? null,
    ),
    findUnique: vi.fn(
      async ({ where }: { where: { sourceKey: string } }) =>
        state.foods.find((f) => f.sourceKey === where.sourceKey) ?? null,
    ),
    create: vi.fn(async ({ data }: { data: Omit<FoodRow, "id"> }) => {
      const row = { id: `food-${state.foods.length + 1}`, ...data } as FoodRow;
      state.foods.push(row);
      return row;
    }),
  };
  const meal = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      state.meals.push(data);
      return { id: "meal-1", ...data };
    }),
  };
  const savedMeal = { updateMany: vi.fn(async () => ({ count: 1 })) };
  return {
    db: {
      food,
      meal,
      savedMeal,
      $transaction: vi.fn(async (fn: (tx: unknown) => unknown) =>
        fn({ meal, savedMeal }),
      ),
    },
  };
});

import { buildMealDraft } from "@/lib/nutrition/resolve";
import { prepareMealItems } from "@/lib/nutrition/persist";
import { POST as logMeal } from "@/app/api/nutrition/meals/route";
import { curatedByKey } from "@/lib/nutrition/food-table";

beforeEach(() => {
  state.parsed = [];
  state.parsedBy = "ai";
  state.usda = null;
  state.usdaById = null;
  state.foods = [];
  state.meals = [];
});

const byName = (items: Array<{ name: string }>, name: string) =>
  items.find((i) => i.name.toLowerCase() === name.toLowerCase());

describe("buildMealDraft", () => {
  it("resolves Indian staples from the curated table with portion grams", async () => {
    state.parsed = [
      { name: "roti", quantity: 3, unit: "piece" },
      { name: "dal", quantity: 1, unit: "bowl" },
    ];
    const draft = await buildMealDraft("me", "3 roti, 1 bowl dal");

    expect(byName(draft.items, "roti")).toMatchObject({
      source: "CURATED",
      sourceKey: "curated:roti",
      grams: 120,
    });
    expect(byName(draft.items, "dal")).toMatchObject({
      sourceKey: "curated:dal",
      grams: 200,
    });
    expect(draft.warnings).toEqual([]);
  });

  it("adds portion-scaled hidden oil for fried food whose numbers don't include fat", async () => {
    state.parsed = [
      { name: "fried fish", cookingMethod: "fried", quantity: 150, unit: "g" },
      { name: "dal", quantity: 1, unit: "bowl" },
    ];
    const draft = await buildMealDraft("me", "fried fish and dal");
    const oil = draft.items.find((i) => i.hiddenFat);

    // ~5 % of the fish (150 g → 8 g), not a flat tablespoon.
    expect(oil).toMatchObject({
      sourceKey: "curated:oil",
      grams: 8,
      enabled: true,
    });
    expect(draft.warnings.some((w) => w.includes("oil"))).toBe(true);
  });

  it("doesn't add oil to dishes that already include it, or when fat was logged", async () => {
    state.parsed = [{ name: "chicken curry", quantity: 1, unit: "bowl" }];
    expect(
      (await buildMealDraft("me", "chicken curry")).items.some(
        (i) => i.hiddenFat,
      ),
    ).toBe(false);

    state.parsed = [
      { name: "fried eggs", cookingMethod: "fried", quantity: 2, unit: "egg" },
      { name: "ghee", quantity: 1, unit: "tsp" },
    ];
    expect(
      (await buildMealDraft("me", "2 fried eggs in ghee")).items.some(
        (i) => i.hiddenFat,
      ),
    ).toBe(false);
  });

  it("caps hidden oil at 2 tbsp", async () => {
    state.parsed = ["fried fish", "fried potato", "fried rice"].map((name) => ({
      name,
      cookingMethod: "fried",
      quantity: 300,
      unit: "g",
    }));
    const oil = (await buildMealDraft("me", "fry-up")).items.find(
      (i) => i.hiddenFat,
    );
    expect(oil?.grams).toBe(28);
  });

  it("scales oil from a teaspoon to a tablespoon by portion", async () => {
    state.parsed = [
      { name: "fried rice", cookingMethod: "fried", quantity: 50, unit: "g" },
    ];
    const small = (await buildMealDraft("me", "a little fried rice")).items;
    expect(small.find((i) => i.hiddenFat)?.grams).toBe(5);

    state.parsed = [
      { name: "fried rice", cookingMethod: "fried", quantity: 400, unit: "g" },
    ];
    const big = (await buildMealDraft("me", "a plate of fried rice")).items;
    expect(big.find((i) => i.hiddenFat)?.grams).toBe(14);
  });

  it("adds no oil for roasted, air-fried, oil-free food or peanut butter", async () => {
    for (const parsed of [
      [{ name: "roasted chicken breast", cookingMethod: "roasted" }],
      [{ name: "air fried chicken breast", cookingMethod: "fried" }],
      [{ name: "fried rice", cookingMethod: "fried no oil" }],
      [{ name: "peanut butter", quantity: 1, unit: "tbsp" }],
      [{ name: "fried egg", cookingMethod: "fried" }],
    ]) {
      state.parsed = parsed;
      const draft = await buildMealDraft("me", parsed[0].name);
      expect(
        draft.items.some((i) => i.hiddenFat),
        parsed[0].name,
      ).toBe(false);
    }
  });

  it("uses USDA when the table misses, then a labelled estimate", async () => {
    state.usda = {
      fdcId: 169975,
      description: "Kale, raw",
      per100g: { calories: 49, protein: 4.3, carbs: 8.8, fat: 0.9 },
    };
    state.parsed = [{ name: "kale", estimatedGrams: 50 }];
    expect((await buildMealDraft("me", "kale")).items[0]).toMatchObject({
      source: "USDA",
      sourceKey: "usda:169975",
      grams: 50,
    });

    state.usda = null;
    state.parsed = [
      {
        name: "mom's special halwa",
        estimatedGrams: 100,
        estimatePer100g: { calories: 350, protein: 5, carbs: 45, fat: 16 },
      },
    ];
    const draft = await buildMealDraft("me", "halwa");
    expect(draft.items[0].source).toBe("ESTIMATE");
    expect(draft.items[0].sourceKey).toMatch(/^estimate:me:/);
    expect(draft.warnings[0]).toMatch(/AI estimates/);
  });

  it("flags foods it can't find at all instead of guessing", async () => {
    state.parsed = [{ name: "zzz unknown thing" }];
    const draft = await buildMealDraft("me", "zzz");
    expect(draft.items[0].per100g.calories).toBe(0);
    expect(draft.items[0].needsNumbers).toBe(true);
    expect(draft.warnings.some((w) => w.startsWith("Couldn't find"))).toBe(
      true,
    );
  });

  it("doesn't flag a real zero-calorie estimate", async () => {
    state.parsed = [
      {
        name: "water",
        estimatePer100g: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      },
    ];
    const draft = await buildMealDraft("me", "water");
    expect(draft.items[0].needsNumbers).toBeUndefined();
  });

  it("prefers the user's own weight-based food", async () => {
    state.foods.push({
      id: "my-shake",
      userId: "me",
      name: "My protein shake",
      source: "USER",
      sourceKey: null,
      servingSize: 350,
      servingUnit: "ml",
      calories: 280,
      proteinGrams: 35,
      carbGrams: 14,
      fatGrams: 9,
    });
    state.parsed = [{ name: "my protein shake", quantity: 350, unit: "ml" }];
    const item = (await buildMealDraft("me", "my protein shake")).items[0];
    expect(item).toMatchObject({
      source: "USER",
      sourceKey: "user:my-shake",
      grams: 350,
    });
    expect(item.per100g.calories).toBe(80);
  });
});

describe("prepareMealItems (save)", () => {
  const base = {
    name: "Roti",
    grams: 80,
    source: "CURATED" as const,
    enabled: true,
  };

  it("takes curated numbers from the table, not from the request", async () => {
    const [prepared] = await prepareMealItems("me", [
      {
        ...base,
        sourceKey: "curated:roti",
        per100g: { calories: 1, protein: 0, carbs: 0, fat: 0 },
      },
    ]);
    const row = state.foods.find((f) => f.sourceKey === "curated:roti")!;
    expect(row.calories).toBe(curatedByKey("roti")!.per100g.calories);
    expect(row.userId).toBeNull();
    expect(prepared).toMatchObject({ quantity: 0.8, grams: 80, label: "Roti" });
  });

  it("re-validates USDA by id; if unreachable, keeps the user's numbers privately", async () => {
    state.usdaById = null;
    const per100g = { calories: 49, protein: 4.3, carbs: 8.8, fat: 0.9 };
    await prepareMealItems("me", [
      {
        name: "Kale",
        grams: 50,
        source: "USDA",
        sourceKey: "usda:169975",
        per100g,
        enabled: true,
      },
    ]);
    expect(state.foods.some((f) => f.sourceKey === "usda:169975")).toBe(false);
    expect(state.foods[0]).toMatchObject({ source: "ESTIMATE", calories: 49 });
    expect(state.foods[0].sourceKey).toMatch(/^estimate:me:/);
  });

  it("rejects another user's food and implausible estimates", async () => {
    state.foods.push({
      id: "theirs",
      userId: "someone-else",
      name: "x",
      source: "USER",
      sourceKey: null,
      servingSize: 100,
      servingUnit: "g",
      calories: 100,
      proteinGrams: 5,
      carbGrams: 10,
      fatGrams: 4,
    });
    await expect(
      prepareMealItems("me", [
        {
          ...base,
          source: "USER",
          sourceKey: "user:theirs",
          per100g: { calories: 100, protein: 5, carbs: 10, fat: 4 },
        },
      ]),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      prepareMealItems("me", [
        {
          ...base,
          source: "ESTIMATE",
          sourceKey: "estimate:x",
          per100g: { calories: 900, protein: 0, carbs: 0, fat: 1 },
        },
      ]),
    ).rejects.toMatchObject({ code: "IMPLAUSIBLE_NUTRITION" });
  });

  it("drops switched-off lines and refuses an empty meal", async () => {
    const oilOff = {
      name: "Cooking oil",
      grams: 14,
      source: "CURATED" as const,
      sourceKey: "curated:oil",
      per100g: { calories: 884, protein: 0, carbs: 0, fat: 100 },
      enabled: false,
    };
    const prepared = await prepareMealItems("me", [
      {
        ...base,
        sourceKey: "curated:roti",
        per100g: curatedByKey("roti")!.per100g,
      },
      oilOff,
    ]);
    expect(prepared).toHaveLength(1);
    await expect(prepareMealItems("me", [oilOff])).rejects.toMatchObject({
      code: "EMPTY_MEAL",
    });
  });
});

describe("POST /api/nutrition/meals", () => {
  it("saves a reviewed draft with grams and the user's label", async () => {
    const res = await logMeal(
      new Request("http://localhost/api/nutrition/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "LUNCH",
          eatenAt: "2026-10-08T07:00:00.000Z",
          description: "2 roti",
          items: [
            {
              name: "Wheat roti",
              grams: 80,
              source: "CURATED",
              sourceKey: "curated:roti",
              per100g: curatedByKey("roti")!.per100g,
              enabled: true,
            },
          ],
        }),
      }),
      { params: Promise.resolve({}) },
    );
    expect(res.status).toBe(201);
    const created = state.meals[0] as {
      notes: string;
      items: { create: unknown[] };
    };
    expect(created.notes).toBe("Description: 2 roti");
    expect(created.items.create[0]).toMatchObject({
      quantity: 0.8,
      grams: 80,
      label: "Wheat roti",
    });
  });

  it("refuses a quick log with a food it found no numbers for", async () => {
    state.parsed = [{ name: "zzz unknown thing", quantity: 1 }];
    const res = await logMeal(
      new Request("http://localhost/api/nutrition/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "SNACK",
          eatenAt: "2026-10-08T07:00:00.000Z",
          description: "zzz",
        }),
      }),
      { params: Promise.resolve({}) },
    );
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("NEEDS_REVIEW");
    expect(state.meals).toHaveLength(0);
  });

  it("quick-logs without items by parsing server-side", async () => {
    state.parsed = [{ name: "banana", quantity: 1, unit: "piece" }];
    const res = await logMeal(
      new Request("http://localhost/api/nutrition/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "SNACK",
          eatenAt: "2026-10-08T07:00:00.000Z",
          description: "1 banana",
        }),
      }),
      { params: Promise.resolve({}) },
    );
    expect(res.status).toBe(201);
    const created = state.meals[0] as {
      items: { create: Array<{ grams: number }> };
    };
    expect(created.items.create[0].grams).toBe(118);
  });
});
