import { describe, it, expect } from "vitest";
import {
  mealSchema,
  templateSchema,
  exerciseSchema,
  foodSchema,
  setSchema,
  updateSetSchema,
  createRoutineSchema,
  weightLogSchema,
  bodyMeasurementSchema,
} from "@/lib/schemas";

describe("mealSchema", () => {
  it("passes a valid meal object", () => {
    const result = mealSchema.safeParse({
      type: "LUNCH",
      eatenAt: "2026-08-10T12:00:00",
      description: "Grilled chicken with rice and vegetables",
    });
    expect(result.success).toBe(true);
  });

  it("fails an invalid meal type", () => {
    const result = mealSchema.safeParse({
      type: "BRUNCH",
      eatenAt: "2026-08-10T12:00:00",
      description: "Grilled chicken with rice and vegetables",
    });
    expect(result.success).toBe(false);
  });

  it("accepts a short description — '2 roti' is a meal", () => {
    const result = mealSchema.safeParse({
      type: "LUNCH",
      eatenAt: "2026-08-10T12:00:00",
      description: "2 roti",
    });
    expect(result.success).toBe(true);
  });

  it("fails a description under 3 characters", () => {
    const result = mealSchema.safeParse({
      type: "LUNCH",
      eatenAt: "2026-08-10T12:00:00",
      description: "ok",
    });
    expect(result.success).toBe(false);
  });

  it("fails when eatenAt is missing", () => {
    const result = mealSchema.safeParse({
      type: "LUNCH",
      description: "Grilled chicken with rice and vegetables",
    });
    expect(result.success).toBe(false);
  });
});

describe("templateSchema", () => {
  it("passes a valid template", () => {
    const result = templateSchema.safeParse({
      name: "Push Day",
      description: "Chest, shoulders, and triceps",
    });
    expect(result.success).toBe(true);
  });

  it("fails an empty template name", () => {
    const result = templateSchema.safeParse({ name: "" });
    expect(result.success).toBe(false);
  });

  it("defaults exercises to an empty array when omitted", () => {
    const result = templateSchema.safeParse({ name: "Pull Day" });
    expect(result.success).toBe(true);
    expect(result.data?.exercises).toEqual([]);
  });

  it("fails an exercise entry with no exerciseId", () => {
    const result = templateSchema.safeParse({
      name: "Leg Day",
      exercises: [{ order: 1 }],
    });
    expect(result.success).toBe(false);
  });
});

describe("weightLogSchema", () => {
  it("coerces the string '80.5' to the number 80.5", () => {
    const result = weightLogSchema.safeParse({
      weightKg: "80.5",
      loggedAt: "2026-08-10",
    });
    expect(result.success).toBe(true);
    expect(result.data?.weightKg).toBe(80.5);
  });

  it("fails a weightKg of 0", () => {
    const result = weightLogSchema.safeParse({
      weightKg: 0,
      loggedAt: "2026-08-10",
    });
    expect(result.success).toBe(false);
  });

  it("fails a negative weightKg", () => {
    const result = weightLogSchema.safeParse({
      weightKg: -1,
      loggedAt: "2026-08-10",
    });
    expect(result.success).toBe(false);
  });

  it("fails when loggedAt is missing", () => {
    const result = weightLogSchema.safeParse({ weightKg: 80.5 });
    expect(result.success).toBe(false);
  });
});

describe("bodyMeasurementSchema", () => {
  it("passes a valid body with only chestCm", () => {
    const result = bodyMeasurementSchema.safeParse({
      chestCm: 95,
      loggedAt: "2026-08-10",
    });
    expect(result.success).toBe(true);
  });

  it("fails when all measurements are empty strings", () => {
    const result = bodyMeasurementSchema.safeParse({
      chestCm: "",
      waistCm: "",
      armsCm: "",
      thighsCm: "",
      shouldersCm: "",
      loggedAt: "2026-08-10",
    });
    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some(
        (issue) =>
          issue.message === "At least one measurement must be provided",
      ),
    ).toBe(true);
  });

  it("passes a body with a numeric waistCm", () => {
    const result = bodyMeasurementSchema.safeParse({
      waistCm: 80,
      loggedAt: "2026-08-10",
    });
    expect(result.success).toBe(true);
  });

  it("fails when loggedAt is missing", () => {
    const result = bodyMeasurementSchema.safeParse({ chestCm: 95 });
    expect(result.success).toBe(false);
  });
});

describe("setSchema", () => {
  it("requires order and accepts an optional numeric weightKg", () => {
    const result = setSchema.safeParse({ order: 1, weightKg: 100 });
    expect(result.success).toBe(true);
    expect(result.data?.weightKg).toBe(100);
  });

  it("fails an order of 0", () => {
    const result = setSchema.safeParse({ order: 0 });
    expect(result.success).toBe(false);
  });

  it("fails an order of -1", () => {
    const result = setSchema.safeParse({ order: -1 });
    expect(result.success).toBe(false);
  });
});

describe("updateSetSchema", () => {
  it("accepts an explicit null to clear a stored weight", () => {
    const result = updateSetSchema.safeParse({ weightKg: null });
    expect(result.success).toBe(true);
    expect(result.data?.weightKg).toBeNull();
  });

  it("accepts null for reps and notes", () => {
    const result = updateSetSchema.safeParse({ reps: null, notes: null });
    expect(result.success).toBe(true);
    expect(result.data?.reps).toBeNull();
    expect(result.data?.notes).toBeNull();
  });

  it("treats an absent field as undefined (unchanged)", () => {
    const result = updateSetSchema.safeParse({ weightKg: 80 });
    expect(result.success).toBe(true);
    expect(result.data?.weightKg).toBe(80);
    expect(result.data?.reps).toBeUndefined();
  });

  it("accepts 0 for weightKg (bodyweight set, not a clear)", () => {
    const result = updateSetSchema.safeParse({ weightKg: 0 });
    expect(result.success).toBe(true);
    expect(result.data?.weightKg).toBe(0);
  });

  // Negative weights are intentionally accepted — they represent assistance
  // weight (e.g. -20kg on assisted pull-ups), matching setSchema's rules.
  it("accepts a negative weightKg for assisted-exercise weight", () => {
    const result = updateSetSchema.safeParse({ weightKg: -20 });
    expect(result.success).toBe(true);
    expect(result.data?.weightKg).toBe(-20);
  });
});

describe("createRoutineSchema", () => {
  it("defaults startDay to MONDAY when omitted", () => {
    const result = createRoutineSchema.safeParse({
      name: "Weekly Routine",
      days: [{ dayOfWeek: "MONDAY", isRestDay: true }],
    });
    expect(result.success).toBe(true);
    expect(result.data?.startDay).toBe("MONDAY");
  });

  it("fails an empty days array", () => {
    const result = createRoutineSchema.safeParse({
      name: "Weekly Routine",
      days: [],
    });
    expect(result.success).toBe(false);
  });

  it("passes a valid 1-day routine", () => {
    const result = createRoutineSchema.safeParse({
      name: "Weekly Routine",
      startDay: "MONDAY",
      days: [
        {
          dayOfWeek: "MONDAY",
          templateId: "tpl-1",
          isRestDay: false,
        },
      ],
    });
    expect(result.success).toBe(true);
    expect(result.data?.days).toHaveLength(1);
  });
});

describe("foodSchema", () => {
  const baseFood = {
    name: "Grilled Chicken",
    servingUnit: "g",
    calories: 165,
    proteinGrams: 31,
    carbGrams: 0,
    fatGrams: 3.6,
  };

  it("coerces servingSize '100' to the number 100", () => {
    const result = foodSchema.safeParse({
      ...baseFood,
      servingSize: "100",
    });
    expect(result.success).toBe(true);
    expect(result.data?.servingSize).toBe(100);
  });

  it("fails a servingSize of 0", () => {
    const result = foodSchema.safeParse({ ...baseFood, servingSize: 0 });
    expect(result.success).toBe(false);
  });

  it("fails a negative servingSize", () => {
    const result = foodSchema.safeParse({ ...baseFood, servingSize: -5 });
    expect(result.success).toBe(false);
  });

  it("requires name", () => {
    const { servingUnit, calories, proteinGrams, carbGrams, fatGrams } =
      baseFood;
    const result = foodSchema.safeParse({
      servingUnit,
      calories,
      proteinGrams,
      carbGrams,
      fatGrams,
      servingSize: 100,
    });
    expect(result.success).toBe(false);
  });
});

describe("exerciseSchema", () => {
  it("requires name and primaryMuscleGroup", () => {
    const result = exerciseSchema.safeParse({
      name: "Bench Press",
      primaryMuscleGroup: "Chest",
    });
    expect(result.success).toBe(true);
  });

  it("fails a missing name", () => {
    const result = exerciseSchema.safeParse({ primaryMuscleGroup: "Chest" });
    expect(result.success).toBe(false);
  });

  it("fails a missing primaryMuscleGroup", () => {
    const result = exerciseSchema.safeParse({ name: "Bench Press" });
    expect(result.success).toBe(false);
  });

  it("fails an invalid category enum value", () => {
    const result = exerciseSchema.safeParse({
      name: "Bench Press",
      primaryMuscleGroup: "Chest",
      category: "PILATES",
    });
    expect(result.success).toBe(false);
  });
});
