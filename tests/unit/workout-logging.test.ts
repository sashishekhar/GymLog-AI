import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  clampRest,
  defaultSetValues,
  formatClock,
  formatElapsed,
  formatKg,
  parseNumber,
  remainingSeconds,
  stepReps,
  stepWeight,
  upcomingPlannedSets,
} from "@/lib/workout-logging";

const v = (weightKg: number | null, reps: number | null) => ({
  weightKg,
  reps,
});

describe("defaultSetValues — the next set is pre-filled", () => {
  it("repeats the set you just logged", () => {
    expect(
      defaultSetValues({
        index: 1,
        logged: [v(60, 8)],
        previous: [v(55, 10)],
        plan: {},
      }),
    ).toEqual(v(60, 8));
  });

  it("first set: plan weight beats last time (it already includes %1RM / deload)", () => {
    expect(
      defaultSetValues({
        index: 0,
        logged: [],
        previous: [v(100, 5)],
        plan: { targetWeightKg: 90, targetRepsMin: 5, targetRepsMax: 5 },
      }),
    ).toEqual(v(90, 5));
  });

  it("first set without a plan weight: last time's set for that number", () => {
    expect(
      defaultSetValues({
        index: 0,
        logged: [],
        previous: [v(60, 8), v(62.5, 6)],
        plan: {},
      }),
    ).toEqual(v(60, 8));
  });

  it("uses the plan's reps when last time's reps fall outside the range", () => {
    expect(
      defaultSetValues({
        index: 0,
        logged: [],
        previous: [v(60, 15)],
        plan: { targetRepsMin: 6, targetRepsMax: 8 },
      }),
    ).toEqual(v(60, 8));
  });

  it("is empty for a brand-new exercise with no plan", () => {
    expect(
      defaultSetValues({ index: 0, logged: [], previous: [], plan: {} }),
    ).toEqual(v(null, null));
  });
});

describe("upcomingPlannedSets — the checklist below the current set", () => {
  it("lists the planned sets after the current one", () => {
    expect(
      upcomingPlannedSets({
        loggedCount: 1,
        targetSets: 4,
        current: v(60, 8),
        previous: [],
      }),
    ).toEqual([
      { setNumber: 3, weightKg: 60, reps: 8 },
      { setNumber: 4, weightKg: 60, reps: 8 },
    ]);
  });

  it("is empty without a plan or once the plan is done", () => {
    expect(
      upcomingPlannedSets({
        loggedCount: 0,
        targetSets: null,
        current: v(60, 8),
        previous: [],
      }),
    ).toEqual([]);
    expect(
      upcomingPlannedSets({
        loggedCount: 4,
        targetSets: 4,
        current: v(60, 8),
        previous: [],
      }),
    ).toEqual([]);
  });
});

describe("steppers", () => {
  it("moves by the equipment's smallest real jump", () => {
    expect(stepWeight(60, 1, "Barbell")).toBe(65); // 2.5 kg plate each side
    expect(stepWeight(60, -1, "Barbell")).toBe(55);
    expect(stepWeight(35, -1, "Barbell")).toBe(30);
    expect(stepWeight(25, 1, "Cable")).toBe(30);
    expect(stepWeight(40, 1, "Machine")).toBe(45);
    expect(stepWeight(8, 1, "Dumbbell")).toBe(9);
    expect(stepWeight(10, -1, "Dumbbell")).toBe(9); // below 10 kg dumbbells go in 1s
    expect(stepWeight(10, 1, "Dumbbell")).toBe(12.5);
  });

  it("never steps below zero, starts from empty", () => {
    expect(stepWeight(1, -1, "Barbell")).toBe(0);
    expect(stepWeight(null, 1, "Barbell")).toBe(20); // starts at the empty bar
    expect(stepWeight(null, 1, "Cable")).toBe(5);
    expect(stepReps(1, -1)).toBe(1);
    expect(stepReps(null, 1)).toBe(1);
    expect(stepReps(8, 1)).toBe(9);
  });

  it("formats and parses numbers the way people type them", () => {
    expect(formatKg(62.5)).toBe("62.5");
    expect(formatKg(60)).toBe("60");
    expect(formatKg(null)).toBe("—");
    expect(parseNumber("62,5")).toBe(62.5);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
  });
});

describe("rest timer maths", () => {
  it("counts down from an absolute end time", () => {
    expect(remainingSeconds(10_000, 0)).toBe(10);
    expect(remainingSeconds(10_000, 9_001)).toBe(1);
    expect(remainingSeconds(10_000, 12_000)).toBe(0);
  });

  it("clamps durations and formats clocks", () => {
    expect(clampRest(5)).toBe(15);
    expect(clampRest(10_000)).toBe(600);
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(9)).toBe("0:09");
    expect(formatElapsed(605)).toBe("10:05");
    expect(formatElapsed(3725)).toBe("1:02:05");
  });
});

// ── Idempotent set logging (retries after a lost reply) ─────────────────────

const st = vi.hoisted(() => ({
  sets: [] as Array<Record<string, unknown>>,
  createCalls: 0,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "me" }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    workoutExercise: { findFirst: vi.fn(async () => ({ id: "we1" })) },
    workoutSet: {
      findFirst: vi.fn(
        async ({ where }: { where: { clientId: string } }) =>
          st.sets.find((s) => s.clientId === where.clientId) ?? null,
      ),
      aggregate: vi.fn(async () => ({
        _max: { order: st.sets.length || null },
      })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        st.createCalls++;
        const row = { id: `set-${st.sets.length + 1}`, ...data };
        st.sets.push(row);
        return row;
      }),
    },
  },
}));

import { POST as logSet } from "@/app/api/workouts/exercises/[id]/sets/route";

const post = (body: unknown) =>
  logSet(
    new Request("http://x/api/workouts/exercises/we1/sets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "we1" }) },
  );

beforeEach(() => {
  st.sets = [];
  st.createCalls = 0;
});

describe("POST sets with a clientId", () => {
  it("a retried request returns the already-saved set instead of a duplicate", async () => {
    const body = {
      weightKg: 60,
      reps: 8,
      clientId: "6f1c2a3b-0000-4000-8000-000000000001",
    };
    const first = await post(body);
    const retry = await post(body);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect((await retry.json()).id).toBe((await first.json()).id);
    expect(st.createCalls).toBe(1);
  });

  it("different clientIds are different sets", async () => {
    await post({
      weightKg: 60,
      reps: 8,
      clientId: "6f1c2a3b-0000-4000-8000-000000000001",
    });
    await post({
      weightKg: 60,
      reps: 8,
      clientId: "6f1c2a3b-0000-4000-8000-000000000002",
    });
    expect(st.createCalls).toBe(2);
  });
});
