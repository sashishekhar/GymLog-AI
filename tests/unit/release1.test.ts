import { describe, it, expect } from "vitest";
import {
  BARBELL_KG,
  buildSetUpdatePayload,
  rirFromRpe,
  snapWeight,
  weightIncrement,
} from "@/lib/training";
import {
  cloneExerciseSchema,
  exerciseNoteSchema,
  setSchema,
  updateExerciseSchema,
  updateSetSchema,
} from "@/lib/schemas";

describe("weightIncrement", () => {
  it("knows the smallest jump for each kind of equipment", () => {
    // Lightest plate is 2.5 kg and it goes on BOTH sides of a bar.
    expect(weightIncrement("Barbell")).toBe(5);
    expect(weightIncrement("EZ Bar")).toBe(5);
    expect(weightIncrement("Smith Machine")).toBe(5);
    expect(weightIncrement("Dumbbell", 8)).toBe(1);
    expect(weightIncrement("Dumbbell", 14)).toBe(2.5);
    expect(weightIncrement("Machine")).toBe(5);
    expect(weightIncrement("Cable")).toBe(5);
    expect(weightIncrement(null)).toBe(2.5);
  });
});

describe("snapWeight", () => {
  it("rounds model output to loadable plates", () => {
    expect(snapWeight(63.7, "Barbell")).toBe(65);
    expect(snapWeight(61, "Barbell")).toBe(60);
    expect(snapWeight(102.4, "Barbell")).toBe(100);
    expect(snapWeight(32.5, "Barbell")).not.toBe(32.5);
    expect(snapWeight(37, "Cable")).toBe(35);
  });

  it("never suggests less than an empty barbell", () => {
    expect(snapWeight(12, "Barbell")).toBe(BARBELL_KG);
  });

  it("snaps dumbbells to real pairs", () => {
    expect(snapWeight(13.3, "Dumbbell")).toBe(12.5);
    expect(snapWeight(7.4, "Dumbbell")).toBe(7);
  });

  it("snaps pin-stack machines to 5 kg", () => {
    expect(snapWeight(47, "Machine")).toBe(45);
    expect(snapWeight(48, "Machine")).toBe(50);
  });

  it("can round down (never overshoot)", () => {
    expect(snapWeight(64.9, "Barbell", "down")).toBe(60);
  });

  it("avoids floating-point drift", () => {
    expect(snapWeight(0.1 + 0.2 + 64.7, "Barbell")).toBe(65);
  });

  it("returns 0 for bodyweight / bad input", () => {
    expect(snapWeight(0, "Bodyweight")).toBe(0);
    expect(snapWeight(-5, "Barbell")).toBe(0);
    expect(snapWeight(Number.NaN, "Barbell")).toBe(0);
  });

  it("never rounds a small positive load down to nothing", () => {
    expect(snapWeight(0.3, "Cable")).toBe(5);
  });
});

describe("RPE", () => {
  it("maps RPE to reps in reserve", () => {
    expect(rirFromRpe(10)).toBe(0);
    expect(rirFromRpe(8)).toBe(2);
    expect(rirFromRpe(7.5)).toBe(2.5);
  });

  it("accepts picker values and rejects anything else", () => {
    expect(setSchema.safeParse({ reps: 5, rpe: 8.5 }).success).toBe(true);
    expect(setSchema.safeParse({ reps: 5, rpe: 11 }).success).toBe(false);
    expect(setSchema.safeParse({ reps: 5, rpe: 8.3 }).success).toBe(false);
    expect(setSchema.safeParse({ reps: 5, rpe: 3 }).success).toBe(false);
  });

  it("lets a PATCH clear RPE with null", () => {
    expect(updateSetSchema.safeParse({ rpe: null }).success).toBe(true);
    expect(updateSetSchema.safeParse({ rpe: 9 }).success).toBe(true);
  });

  it("buildSetUpdatePayload sends rpe only when the form provides it", () => {
    expect(buildSetUpdatePayload("60", "8", "")).not.toHaveProperty("rpe");
    expect(buildSetUpdatePayload("60", "8", "", null)).toMatchObject({
      rpe: null,
    });
    expect(buildSetUpdatePayload("60", "8", "", 9)).toMatchObject({ rpe: 9 });
  });
});

describe("exercise schemas", () => {
  it("clone needs a non-empty name under 80 characters", () => {
    expect(cloneExerciseSchema.safeParse({ name: "Tempo Bench" }).success).toBe(
      true,
    );
    expect(cloneExerciseSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(
      cloneExerciseSchema.safeParse({ name: "x".repeat(81) }).success,
    ).toBe(false);
  });

  it("update rejects an empty body", () => {
    expect(updateExerciseSchema.safeParse({}).success).toBe(false);
    expect(
      updateExerciseSchema.safeParse({ name: "Paused Squat" }).success,
    ).toBe(true);
  });

  it("form cue allows empty (= delete) and caps length", () => {
    expect(exerciseNoteSchema.safeParse({ cue: "" }).success).toBe(true);
    expect(
      exerciseNoteSchema.safeParse({ cue: "Drive through the heels" }).success,
    ).toBe(true);
    expect(exerciseNoteSchema.safeParse({ cue: "x".repeat(281) }).success).toBe(
      false,
    );
  });
});
