import { describe, it, expect, vi } from "vitest";
import {
  percentOfMax,
  setE1rm,
  suggestNextSet,
  weightForPercent,
} from "@/lib/autoregulation";
import { templateSchema } from "@/lib/schemas";

describe("RPE chart", () => {
  it("matches the published RTS values", () => {
    expect(percentOfMax(1, 10)).toBeCloseTo(1);
    expect(percentOfMax(5, 8)).toBeCloseTo(0.811); // 5 reps + 2 RIR = 7 to failure
    expect(percentOfMax(7, 10)).toBeCloseTo(0.811); // same 7 to failure
    expect(percentOfMax(3, 9.5)).toBeCloseTo(0.907);
    expect(percentOfMax(12, 6)).toBeCloseTo(0.574);
  });

  it("refuses inputs outside the chart", () => {
    expect(percentOfMax(13, 8)).toBeNull();
    expect(percentOfMax(0, 8)).toBeNull();
    expect(percentOfMax(5, 8.3)).toBeNull();
    expect(percentOfMax(5, 5)).toBeNull();
  });

  it("estimates 1RM from RPE when present, Epley otherwise", () => {
    expect(setE1rm({ weightKg: 100, reps: 5, rpe: 8 })).toBeCloseTo(123.3, 1);
    expect(setE1rm({ weightKg: 100, reps: 5, rpe: null })).toBeCloseTo(
      116.7,
      1,
    );
    expect(setE1rm({ weightKg: 0, reps: 10 })).toBeNull();
  });
});

describe("suggestNextSet", () => {
  const plan = { repsMin: 5, repsMax: 5, rpe: 8, sets: 3 };

  it("drops the weight when a set was harder than planned", () => {
    const s = suggestNextSet({
      sets: [{ weightKg: 100, reps: 5, rpe: 9 }],
      target: plan,
      equipment: "Barbell",
    });
    // e1RM 100/0.837 = 119.5 → 5 @ 8 = 96.9 → nearest 5 kg (2.5 a side) = 95
    expect(s).toMatchObject({
      kind: "adjust",
      weightKg: 95,
      reps: 5,
      deltaKg: -5,
    });
    expect(s?.reason).toMatch(/harder than planned/);
  });

  it("raises the weight when a set was easier than planned", () => {
    const s = suggestNextSet({
      sets: [{ weightKg: 100, reps: 5, rpe: 7 }],
      target: plan,
      equipment: "Barbell",
    });
    expect(s?.weightKg).toBe(105);
    expect(s?.reason).toMatch(/easier/);
  });

  it("repeats the weight when the set was on target", () => {
    const s = suggestNextSet({
      sets: [{ weightKg: 100, reps: 5, rpe: 8 }],
      target: plan,
      equipment: "Barbell",
    });
    expect(s).toMatchObject({ kind: "same", weightKg: 100, deltaKg: 0 });
  });

  it("keeps the weight when the change is smaller than one plate", () => {
    const s = suggestNextSet({
      sets: [{ weightKg: 12, reps: 10, rpe: 8.5 }],
      target: { repsMin: 10, repsMax: 10, rpe: 8 },
      equipment: "Machine", // 5 kg pin stack
    });
    expect(s?.kind).toBe("same");
    expect(s?.reason).toMatch(/one 5 kg plate on the stack/);
  });

  it("never suggests a barbell weight you can't load (35 kg bench stays on the 5 kg grid)", () => {
    const rpes = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];
    for (let kg = 20; kg <= 150; kg += 5) {
      for (const rpe of rpes) {
        for (const targetRpe of rpes) {
          const s = suggestNextSet({
            sets: [{ weightKg: kg, reps: 8, rpe }],
            target: { repsMin: 8, repsMax: 8, rpe: targetRpe },
            equipment: "Barbell",
          });
          if (!s) continue;
          expect(s.weightKg % 5, `${kg} kg @ ${rpe} → ${s.weightKg}`).toBe(0);
          expect(s.weightKg).toBeGreaterThanOrEqual(20);
        }
      }
    }
    // The reported case: 35 kg felt hard → keep 35, never 32.5.
    const s = suggestNextSet({
      sets: [{ weightKg: 35, reps: 8, rpe: 9.5 }],
      target: { repsMin: 8, repsMax: 8, rpe: 8 },
      equipment: "Barbell",
    });
    expect(s?.weightKg).toBe(35);
    expect(s?.reason).toMatch(/2.5 kg plate each side/);
  });

  it("cable suggestions move in whole 5 kg stack plates", () => {
    for (let kg = 5; kg <= 80; kg += 5) {
      for (const rpe of [6, 7, 8, 9, 10]) {
        const s = suggestNextSet({
          sets: [{ weightKg: kg, reps: 12, rpe }],
          target: { repsMin: 12, repsMax: 12, rpe: 8 },
          equipment: "Cable",
        });
        if (s) expect(s.weightKg % 5).toBe(0);
      }
    }
  });

  it("caps a wild swing at 10% per set", () => {
    const s = suggestNextSet({
      sets: [{ weightKg: 100, reps: 3, rpe: 6 }],
      target: { repsMin: 8, repsMax: 8, rpe: 10 },
      equipment: "Barbell",
    });
    expect(s!.weightKg).toBeLessThanOrEqual(110);
  });

  it("keeps reps inside the planned range", () => {
    const s = suggestNextSet({
      sets: [{ weightKg: 60, reps: 12, rpe: 7 }],
      target: { repsMin: 6, repsMax: 8, rpe: 8 },
      equipment: "Barbell",
    });
    expect(s?.reps).toBe(8);
    expect(s!.weightKg).toBeGreaterThan(60);
  });

  it("offers the planned starting weight before the first set", () => {
    expect(
      suggestNextSet({
        sets: [],
        target: { ...plan, weightKg: 82.5 },
        equipment: "Barbell",
      }),
    ).toMatchObject({ kind: "start", weightKg: 82.5, reps: 5 });
  });

  it("says nothing without an RPE, for bodyweight, or when all sets are done", () => {
    expect(
      suggestNextSet({
        sets: [{ weightKg: 100, reps: 5, rpe: null }],
        target: plan,
        equipment: "Barbell",
      }),
    ).toBeNull();
    expect(
      suggestNextSet({
        sets: [{ weightKg: 0, reps: 10, rpe: 8 }],
        target: {},
        equipment: "Bodyweight",
      }),
    ).toBeNull();
    const done = Array.from({ length: 3 }, () => ({
      weightKg: 100,
      reps: 5,
      rpe: 8,
    }));
    expect(
      suggestNextSet({ sets: done, target: plan, equipment: "Barbell" }),
    ).toBeNull();
  });
});

describe("% of 1RM", () => {
  it("rounds to the nearest loadable weight", () => {
    expect(weightForPercent(120, 75, "Barbell")).toBe(90);
    expect(weightForPercent(123, 75, "Barbell")).toBe(90); // 92.25 → nearest 5 kg
    expect(weightForPercent(30, 70, "Dumbbell")).toBe(20); // 21 → 2.5 kg dumbbell steps
    expect(weightForPercent(12, 70, "Dumbbell")).toBe(8); // 8.4 → 1 kg steps below 10
  });

  it("template schema accepts RPE and % targets in range", () => {
    const base = { name: "Push", exercises: [{ exerciseId: "e1" }] };
    const ok = templateSchema.safeParse({
      ...base,
      exercises: [{ exerciseId: "e1", targetRpe: 8, targetPercent1RM: 75 }],
    });
    expect(ok.success).toBe(true);
    expect(
      templateSchema.safeParse({
        ...base,
        exercises: [{ exerciseId: "e1", targetPercent1RM: 120 }],
      }).success,
    ).toBe(false);
    expect(
      templateSchema.safeParse({
        ...base,
        exercises: [{ exerciseId: "e1", targetRpe: 11 }],
      }).success,
    ).toBe(false);
  });
});

// ── Session start resolves % targets from recent history ─────────────────

const db = vi.hoisted(() => ({
  template: null as unknown,
  sets: [] as unknown[],
  created: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "me" }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    workoutTemplate: { findFirst: vi.fn(async () => db.template) },
    workoutSession: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: "s1" })),
      findUniqueOrThrow: vi.fn(async () => ({
        id: "s1",
        workoutExercises: [],
      })),
    },
    workoutSet: { findMany: vi.fn(async () => db.sets) },
    deload: { findMany: vi.fn(async () => []) },
    injury: { findMany: vi.fn(async () => []) },
    exercise: { findMany: vi.fn(async () => []) },
    workoutExercise: {
      createMany: vi.fn(
        async ({ data }: { data: Array<Record<string, unknown>> }) => {
          db.created.push(...data);
          return { count: data.length };
        },
      ),
    },
  },
}));

import { POST as startSession } from "@/app/api/workouts/sessions/route";

describe("POST /api/workouts/sessions with % of 1RM targets", () => {
  it("turns 75% into kg from the best recent set, and copies the plan", async () => {
    db.template = {
      id: "t1",
      name: "Heavy day",
      templateExercises: [
        {
          exerciseId: "squat",
          order: 1,
          notes: null,
          targetSets: 3,
          targetRepsMin: 5,
          targetRepsMax: 5,
          targetRpe: "8",
          targetPercent1RM: 75,
          targetWeightKg: null,
          exercise: { id: "squat", name: "Squat", equipment: "Barbell" },
        },
        {
          exerciseId: "curl",
          order: 2,
          notes: null,
          targetSets: 3,
          targetRepsMin: 10,
          targetRepsMax: 12,
          targetRpe: null,
          targetPercent1RM: 70,
          targetWeightKg: null,
          exercise: {
            id: "curl",
            name: "Dumbbell Curl",
            equipment: "Dumbbell",
          },
        },
      ],
    };
    // Squat: 100 × 5 @ 8 → e1RM 123.3; curl has no history.
    db.sets = [
      {
        weightKg: "100",
        reps: 5,
        rpe: "8",
        workoutExercise: { exerciseId: "squat" },
      },
    ];

    const res = await startSession(
      new Request("http://x/api/workouts/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: "t1" }),
      }),
      { params: Promise.resolve({}) },
    );
    expect(res.status).toBe(201);

    const squat = db.created.find((c) => c.exerciseId === "squat")!;
    expect(squat).toMatchObject({
      targetWeightKg: 90, // 75% of 123.3 = 92.5 → nearest loadable (5 kg steps)
      targetRepsMin: 5,
      targetRpe: 8,
      targetSets: 3,
    });
    expect(Number(squat.targetBasisE1rm)).toBeCloseTo(123.3, 1);

    const curl = db.created.find((c) => c.exerciseId === "curl")!;
    expect(curl.targetWeightKg).toBeNull(); // no history → no guess
  });
});
