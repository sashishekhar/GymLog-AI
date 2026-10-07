import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Runs the real /api/analytics/* handlers against an in-memory stand-in for
 * Prisma, so the aggregation logic (PR detection, streaks, bucketing, unit
 * handling) is tested without a database. Ownership/where-clause behaviour is
 * covered by the integration suite; here `findMany` returns the fixtures.
 */

const fixtures = vi.hoisted(() => ({
  sessions: [] as unknown[],
  routine: null as unknown,
  meals: [] as unknown[],
  weightLogs: [] as unknown[],
  measurements: [] as unknown[],
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "user-1" }),
}));

vi.mock("@/lib/db", () => ({
  db: {
    workoutSession: { findMany: vi.fn(async () => fixtures.sessions) },
    weeklyRoutine: { findFirst: vi.fn(async () => fixtures.routine) },
    meal: { findMany: vi.fn(async () => fixtures.meals) },
    weightLog: { findMany: vi.fn(async () => fixtures.weightLogs) },
    bodyMeasurement: { findMany: vi.fn(async () => fixtures.measurements) },
  },
}));

import { GET as getPrs } from "@/app/api/analytics/prs/route";
import { GET as getConsistency } from "@/app/api/analytics/consistency/route";
import { GET as getVolume } from "@/app/api/analytics/volume/route";
import { GET as getMuscles } from "@/app/api/analytics/muscle-groups/route";
import { GET as getNutrition } from "@/app/api/analytics/nutrition/route";
import type {
  ConsistencyPayload,
  MuscleGroupsPayload,
  NutritionPayload,
  PrsPayload,
  VolumePayload,
} from "@/lib/analytics-types";

// "Now" is Wednesday 2026-10-07, 12:00 UTC.
const NOW = new Date("2026-10-07T12:00:00Z");

type SetFixture = {
  weightKg: number | null;
  reps: number | null;
  durationSeconds?: number | null;
  isWarmup?: boolean;
};

function workout(
  completedAt: string,
  exercises: Array<{
    id?: string;
    name?: string;
    primary?: string;
    secondary?: string[];
    sets: SetFixture[];
  }>,
) {
  return {
    completedAt: new Date(completedAt),
    startedAt: new Date(completedAt),
    workoutExercises: exercises.map((e) => ({
      exercise: {
        id: e.id ?? "bench",
        name: e.name ?? "Bench Press",
        primaryMuscleGroup: e.primary ?? "Chest",
        secondaryMuscles: e.secondary ?? [],
      },
      sets: e.sets.map((s) => ({
        durationSeconds: null,
        isWarmup: false,
        ...s,
      })),
    })),
  };
}

async function call<T>(
  handler: (
    req: Request,
    ctx: { params: Promise<Record<string, string>> },
  ) => Promise<Response>,
  path: string,
): Promise<T> {
  const res = await handler(
    new Request(`http://localhost/api/analytics/${path}`),
    {
      params: Promise.resolve({}),
    },
  );
  expect(res.status).toBe(200);
  return (await res.json()) as T;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  fixtures.sessions = [];
  fixtures.routine = null;
  fixtures.meals = [];
  fixtures.weightLogs = [];
  fixtures.measurements = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/analytics/prs", () => {
  it("counts a PR only when a session beats every earlier one", async () => {
    // Newest first, like the real query.
    fixtures.sessions = [
      workout("2026-10-05T10:00:00Z", [{ sets: [{ weightKg: 100, reps: 5 }] }]), // PR
      workout("2026-09-28T10:00:00Z", [{ sets: [{ weightKg: 90, reps: 5 }] }]), // below best
      workout("2026-09-20T10:00:00Z", [{ sets: [{ weightKg: 95, reps: 5 }] }]), // PR
      workout("2026-01-10T10:00:00Z", [
        { sets: [{ weightKg: 92.5, reps: 5 }] },
      ]), // baseline
    ];

    const data = await call<PrsPayload>(getPrs, "prs?range=30d&tz=0");

    expect(data.totalPRs).toBe(2);
    expect(data.recentPRs[0]).toMatchObject({ weightKg: 100, reps: 5 });
    expect(data.recentPRs[0].previousBest).toBeCloseTo(110.8, 1);
    // Only in-range sessions are charted; the January baseline is history.
    expect(data.exercises[0].sessions).toHaveLength(3);
  });

  it("does not call the first-ever session a PR, and ignores warm-ups", async () => {
    fixtures.sessions = [
      workout("2026-10-05T10:00:00Z", [
        {
          sets: [
            { weightKg: 140, reps: 3, isWarmup: true },
            { weightKg: 80, reps: 5 },
          ],
        },
      ]),
      workout("2026-10-01T10:00:00Z", [{ sets: [{ weightKg: 80, reps: 8 }] }]),
    ];

    const data = await call<PrsPayload>(getPrs, "prs?range=30d&tz=0");

    expect(data.totalPRs).toBe(0);
    expect(data.exercises[0].sessions.map((s) => s.weightKg)).toEqual([80, 80]);
  });
});

describe("GET /api/analytics/consistency", () => {
  it("does not break the streak just because this week has no workout yet", async () => {
    fixtures.sessions = [
      workout("2026-10-02T10:00:00Z", [{ sets: [] }]), // week of Sep 28
      workout("2026-09-23T10:00:00Z", [{ sets: [] }]), // week of Sep 21
      workout("2026-09-16T10:00:00Z", [{ sets: [] }]), // week of Sep 14
    ];

    const data = await call<ConsistencyPayload>(
      getConsistency,
      "consistency?range=30d&tz=0",
    );

    expect(data.currentStreak).toBe(3);
    expect(data.weeklyActivity.at(-1)).toMatchObject({
      week: "2026-10-05",
      isCurrent: true,
    });
  });

  it("starts 'all time' at the first workout instead of 1970", async () => {
    fixtures.sessions = [
      workout("2026-10-06T10:00:00Z", [{ sets: [] }]),
      workout("2026-09-09T10:00:00Z", [{ sets: [] }]),
    ];

    const data = await call<ConsistencyPayload>(
      getConsistency,
      "consistency?range=all&tz=0",
    );

    expect(data.weeklyActivity.length).toBeLessThan(10);
    expect(data.sessionsPerWeek).toBeGreaterThan(0.3);
  });

  it("caps adherence per week so extra sessions can't exceed 100%", async () => {
    fixtures.routine = {
      days: [
        { isRestDay: false, templateId: "a" },
        { isRestDay: false, templateId: "b" },
        { isRestDay: true, templateId: null },
      ],
    };
    // 7d range → full week of Sep 28 + current week. Five sessions in a
    // week planned for two still only scores 100%.
    fixtures.sessions = [
      "2026-09-28",
      "2026-09-29",
      "2026-09-30",
      "2026-10-01",
      "2026-10-02",
    ].map((d) => workout(`${d}T10:00:00Z`, [{ sets: [] }]));

    const data = await call<ConsistencyPayload>(
      getConsistency,
      "consistency?range=7d&tz=0",
    );

    expect(data.plannedPerWeek).toBe(2);
    expect(data.adherenceRate).toBe(100);
  });
});

describe("GET /api/analytics/volume", () => {
  it("zero-fills the range and excludes warm-up sets", async () => {
    fixtures.sessions = [
      workout("2026-10-06T10:00:00Z", [
        {
          sets: [
            { weightKg: 20, reps: 10, isWarmup: true },
            { weightKg: 100, reps: 5 },
          ],
        },
      ]),
    ];

    const data = await call<VolumePayload>(getVolume, "volume?range=7d&tz=0");

    expect(data.bucket).toBe("day");
    expect(data.series).toHaveLength(7);
    expect(data.totalVolume).toBe(500);
    expect(data.totalSets).toBe(1);
    expect(data.series.find((p) => p.key === "2026-10-06")?.volume).toBe(500);
    expect(data.currentKey).toBe("2026-10-07");
  });

  it("buckets on the user's calendar day", async () => {
    // 20:00 UTC Oct 5 is already Oct 6 in India.
    fixtures.sessions = [
      workout("2026-10-05T20:00:00Z", [{ sets: [{ weightKg: 50, reps: 10 }] }]),
    ];

    const data = await call<VolumePayload>(
      getVolume,
      "volume?range=7d&tz=-330",
    );

    expect(data.series.find((p) => p.volume > 0)?.key).toBe("2026-10-06");
  });
});

describe("GET /api/analytics/muscle-groups", () => {
  it("credits sets (bodyweight included), merges name casing, halves secondaries", async () => {
    fixtures.sessions = [
      workout("2026-10-06T10:00:00Z", [
        {
          primary: "Back",
          secondary: ["Biceps"],
          sets: [
            { weightKg: null, reps: 8 },
            { weightKg: null, reps: 8 },
          ],
        },
        { primary: "back ", sets: [{ weightKg: 60, reps: 10 }] },
      ]),
    ];

    const data = await call<MuscleGroupsPayload>(
      getMuscles,
      "muscle-groups?range=7d&tz=0",
    );

    expect(data.muscleGroups.map((g) => [g.name, g.sets])).toEqual([
      ["Back", 3],
      ["Biceps", 1],
    ]);
    expect(data.muscleGroups[0].percentage).toBe(75);
  });
});

describe("GET /api/analytics/nutrition", () => {
  it("averages per logged day and leaves unlogged days empty", async () => {
    const meal = (eatenAt: string, calories: number, protein: number) => ({
      eatenAt: new Date(eatenAt),
      items: [
        {
          quantity: 2,
          food: { calories, proteinGrams: protein, carbGrams: 0, fatGrams: 0 },
        },
      ],
    });
    fixtures.meals = [
      meal("2026-10-06T19:00:00Z", 500, 40), // 2 servings → 1000 kcal
      meal("2026-10-06T08:00:00Z", 250, 10), // → 500 kcal (same day)
      meal("2026-10-04T08:00:00Z", 1000, 50), // → 2000 kcal
    ];

    const data = await call<NutritionPayload>(
      getNutrition,
      "nutrition?range=7d&tz=0",
    );

    expect(data.loggedDays).toBe(2);
    expect(data.rangeDays).toBe(7);
    expect(data.averages.calories).toBe(1750); // (1500 + 2000) / 2, not / 7
    expect(
      data.series.find((p) => p.key === "2026-10-05")?.calories,
    ).toBeNull();
    expect(data.series.find((p) => p.key === "2026-10-06")).toMatchObject({
      calories: 1500,
      protein: 100,
    });
  });
});
