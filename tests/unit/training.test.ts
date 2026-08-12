import { describe, it, expect } from "vitest";
import {
  toNumber,
  getSessionVolume,
  computeConsistencyScore,
  buildSetUpdatePayload,
} from "@/lib/training";

describe("toNumber", () => {
  it("returns the number for an integer input", () => {
    expect(toNumber(42)).toBe(42);
  });

  it("returns the number for a decimal input", () => {
    expect(toNumber(62.5)).toBe(62.5);
  });

  it("parses a numeric string", () => {
    expect(toNumber("42")).toBe(42);
  });

  it("parses a decimal string", () => {
    expect(toNumber("62.5")).toBe(62.5);
  });

  it('parses the string "0"', () => {
    expect(toNumber("0")).toBe(0);
  });

  it("parses a negative string", () => {
    expect(toNumber("-5")).toBe(-5);
  });

  it("returns 0 for null", () => {
    expect(toNumber(null)).toBe(0);
  });

  it("returns 0 for undefined", () => {
    expect(toNumber(undefined)).toBe(0);
  });

  it("returns 0 for an empty string", () => {
    expect(toNumber("")).toBe(0);
  });

  it("returns 0 for an unparseable string", () => {
    expect(toNumber("abc")).toBe(0);
  });

  it("returns 0 for Infinity", () => {
    expect(toNumber(Infinity)).toBe(0);
  });

  it("returns 0 for NaN", () => {
    expect(toNumber(NaN)).toBe(0);
  });
});

describe("getSessionVolume", () => {
  it("returns 0 for an empty workoutExercises array", () => {
    expect(getSessionVolume({ workoutExercises: [] })).toBe(0);
  });

  it("sums a single set 60 * 8 = 480", () => {
    const session = {
      workoutExercises: [{ sets: [{ weightKg: 60, reps: 8 }] }],
    };
    expect(getSessionVolume(session)).toBe(480);
  });

  it("sums across multiple exercises", () => {
    const session = {
      workoutExercises: [
        { sets: [{ weightKg: 60, reps: 8 }] },
        {
          sets: [
            { weightKg: 40, reps: 10 },
            { weightKg: 50, reps: 6 },
          ],
        },
      ],
    };
    expect(getSessionVolume(session)).toBe(480 + 400 + 300);
  });

  it("handles weight as a pg Decimal string", () => {
    const session = {
      workoutExercises: [{ sets: [{ weightKg: "62.5", reps: 6 }] }],
    };
    expect(getSessionVolume(session)).toBe(375);
  });

  it("treats a null weightKg as a 0 contribution", () => {
    const session = {
      workoutExercises: [{ sets: [{ weightKg: null, reps: 8 }] }],
    };
    expect(getSessionVolume(session)).toBe(0);
  });

  it("treats null reps as a 0 contribution", () => {
    const session = {
      workoutExercises: [{ sets: [{ weightKg: 60, reps: null }] }],
    };
    expect(getSessionVolume(session)).toBe(0);
  });

  it("mixes valid and invalid entries, counting invalid as 0", () => {
    const session = {
      workoutExercises: [
        {
          sets: [
            { weightKg: 60, reps: 8 },
            { weightKg: "abc", reps: 5 },
          ],
        },
        {
          sets: [
            { weightKg: 40, reps: 10 },
            { weightKg: 20, reps: "x" },
          ],
        },
      ],
    };
    expect(getSessionVolume(session)).toBe(480 + 0 + 400 + 0);
  });

  it("counts a 0 weight with 8 reps as 0", () => {
    const session = {
      workoutExercises: [{ sets: [{ weightKg: 0, reps: 8 }] }],
    };
    expect(getSessionVolume(session)).toBe(0);
  });
});

describe("computeConsistencyScore", () => {
  it("returns 0 for a period with no sessions", () => {
    expect(computeConsistencyScore(0, 30)).toBe(0);
  });

  it("returns 100 when training every day", () => {
    expect(computeConsistencyScore(30, 30)).toBe(100);
  });

  it("caps at 100 when sessions exceed the number of days", () => {
    expect(computeConsistencyScore(60, 30)).toBe(100);
  });

  it("returns 0 when the period has no days", () => {
    expect(computeConsistencyScore(10, 0)).toBe(0);
  });

  it("rounds partial training to a percentage", () => {
    expect(computeConsistencyScore(15, 30)).toBe(50);
    expect(computeConsistencyScore(1, 30)).toBe(3);
  });

  it("never returns a negative score", () => {
    expect(computeConsistencyScore(-3, 30)).toBe(0);
  });
});

describe("buildSetUpdatePayload", () => {
  it("maps empty weight + whitespace notes to explicit null (clear)", () => {
    expect(buildSetUpdatePayload("", "12", "  ")).toEqual({
      weightKg: null,
      reps: 12,
      notes: null,
    });
  });

  it("parses numeric inputs and trims notes", () => {
    expect(buildSetUpdatePayload("62.5", "8", "  PR set  ")).toEqual({
      weightKg: 62.5,
      reps: 8,
      notes: "PR set",
    });
  });

  it("keeps 0 as a number, not a clear", () => {
    expect(buildSetUpdatePayload("0", "15", "")).toEqual({
      weightKg: 0,
      reps: 15,
      notes: null,
    });
  });

  it("clears reps but keeps weight", () => {
    expect(buildSetUpdatePayload("60", "", "last set")).toEqual({
      weightKg: 60,
      reps: null,
      notes: "last set",
    });
  });

  it("clears all three fields when every input is blank", () => {
    expect(buildSetUpdatePayload("", "", "")).toEqual({
      weightKg: null,
      reps: null,
      notes: null,
    });
  });

  it("passes a non-finite weight through as Infinity (caller guards before mutating)", () => {
    // Number("1e999") = Infinity. The caller (saveEditedSet) rejects non-finite
    // inputs with a toast before this payload is sent, so the mapping itself is
    // a straight number coercion — this pins that so a future "helpful" null
    // coercion (which JSON.stringify would then send as a silent CLEAR) is caught.
    expect(buildSetUpdatePayload("1e999", "8", "")).toEqual({
      weightKg: Infinity,
      reps: 8,
      notes: null,
    });
  });
});
