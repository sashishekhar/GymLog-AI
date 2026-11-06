import { describe, it, expect } from "vitest";
import {
  ageFrom,
  birthYearRange,
  bmrFor,
  computeTargets,
} from "@/lib/nutrition/targets";
import {
  missingNumbersProblem,
  per100gFromEntry,
} from "@/lib/nutrition/engine";
import { nutritionProfileSchema } from "@/lib/schemas";

describe("computeTargets", () => {
  // 80 kg, 180 cm, 30 y man: 800 + 1125 − 150 + 5 = 1780 kcal BMR.
  const man = {
    sex: "MALE" as const,
    age: 30,
    heightCm: 180,
    weightKg: 80,
    activityLevel: "MODERATE" as const,
  };

  it("uses Mifflin-St Jeor", () => {
    expect(bmrFor(man)).toBe(1780);
    expect(bmrFor({ ...man, sex: "FEMALE" })).toBe(1614);
  });

  it("maintains at TDEE with 25 % fat and the rest carbs", () => {
    expect(computeTargets({ ...man, goal: "MAINTAIN" })).toEqual({
      bmr: 1780,
      tdee: 2759,
      calories: 2760,
      protein: 144,
      fat: 77,
      carbs: 373,
    });
  });

  it("cuts 20 % with more protein, bulks 10 %", () => {
    const cut = computeTargets({ ...man, goal: "CUT" });
    expect(cut.calories).toBe(2210);
    expect(cut.protein).toBe(176);
    expect(computeTargets({ ...man, goal: "BULK" }).calories).toBe(3030);
  });

  it("never cuts below BMR or the sex minimum", () => {
    // 60 kg, 165 cm, 35 y sedentary woman: BMR 1295, cut would be 1243.
    const cut = computeTargets({
      sex: "FEMALE",
      age: 35,
      heightCm: 165,
      weightKg: 60,
      activityLevel: "SEDENTARY",
      goal: "CUT",
    });
    expect(cut.calories).toBe(1300);
    expect(cut.protein).toBe(132);
    // Macros add up to the calories (within rounding).
    expect(
      Math.abs(cut.protein * 4 + cut.carbs * 4 + cut.fat * 9 - cut.calories),
    ).toBeLessThanOrEqual(10);
  });

  it("works out age and the accepted birth years", () => {
    const now = new Date("2026-11-06");
    expect(ageFrom(1996, now)).toBe(30);
    expect(birthYearRange(now)).toEqual({ min: 1926, max: 2013 });
  });
});

describe("nutritionProfileSchema", () => {
  const valid = {
    sex: "MALE",
    birthYear: 1996,
    heightCm: 178,
    weightKg: 76.5,
    activityLevel: "ACTIVE",
    goal: "CUT",
  };

  it("accepts a real profile", () => {
    expect(nutritionProfileSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["a child", { birthYear: new Date().getFullYear() - 5 }],
    ["a 300 cm height", { heightCm: 300 }],
    ["a 10 kg weight", { weightKg: 10 }],
    ["an unknown goal", { goal: "SHRED" }],
  ])("rejects %s", (_, patch) => {
    expect(
      nutritionProfileSchema.safeParse({ ...valid, ...patch }).success,
    ).toBe(false);
  });
});

describe("numbers the user enters for an unknown food", () => {
  it("turns portion amounts into per-100 g, carbs taking the rest", () => {
    // 250 kcal and 10 g protein in 200 g → 125 kcal / 100 g; carbs fill
    // the 210 kcal protein doesn't cover.
    expect(per100gFromEntry({ calories: 250, protein: 10 }, 200)).toEqual({
      calories: 125,
      protein: 5,
      carbs: 26.3,
      fat: 0,
    });
    expect(
      per100gFromEntry({ calories: 200, protein: 10, carbs: 20, fat: 8 }, 100),
    ).toEqual({ calories: 200, protein: 10, carbs: 20, fat: 8 });
  });

  const item = (per100g: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }) => ({ enabled: true, needsNumbers: true, per100g });

  it("explains what's missing or impossible", () => {
    expect(
      missingNumbersProblem(
        item({ calories: 0, protein: 0, carbs: 0, fat: 0 }),
      ),
    ).toMatch(/Enter the calories/);
    expect(
      missingNumbersProblem(item(per100gFromEntry({ calories: 2000 }, 50))),
    ).toMatch(/Check the grams/);
    expect(
      missingNumbersProblem(
        item({ calories: 100, protein: 0, carbs: 0, fat: 20 }),
      ),
    ).toMatch(/don't add up/);
    expect(
      missingNumbersProblem(item(per100gFromEntry({ calories: 150 }, 100))),
    ).toBeNull();
  });

  it("ignores lines that aren't missing numbers or are switched off", () => {
    const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    expect(
      missingNumbersProblem({
        enabled: true,
        needsNumbers: false,
        per100g: zero,
      }),
    ).toBeNull();
    expect(
      missingNumbersProblem({
        enabled: false,
        needsNumbers: true,
        per100g: zero,
      }),
    ).toBeNull();
  });
});
