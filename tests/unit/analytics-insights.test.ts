import { describe, it, expect } from "vitest";
import {
  buildHighlights,
  getConsistencyInsights,
  getExerciseTrend,
  getMeasurementChanges,
  getMuscleBalanceInsights,
  getNutritionInsights,
  getStrengthInsights,
  getVolumeInsight,
} from "@/lib/analytics-insights";
import type {
  ConsistencyPayload,
  ExerciseSessionBest,
  MuscleGroupsPayload,
  NutritionPayload,
  PrsPayload,
  VolumePayload,
} from "@/lib/analytics-types";

function session(date: string, e1rm: number): ExerciseSessionBest {
  return {
    date: `${date}T10:00:00.000Z`,
    estimated1RM: e1rm,
    weightKg: e1rm * 0.86,
    reps: 5,
  };
}

describe("getExerciseTrend", () => {
  it("needs 3 sessions over 2 weeks", () => {
    expect(
      getExerciseTrend([session("2026-10-01", 100), session("2026-10-20", 120)])
        .status,
    ).toBe("insufficient_data");
    expect(
      getExerciseTrend([
        session("2026-10-01", 100),
        session("2026-10-03", 105),
        session("2026-10-05", 110),
      ]).status,
    ).toBe("insufficient_data");
  });

  it("detects a rising lift", () => {
    const trend = getExerciseTrend([
      session("2026-09-01", 100),
      session("2026-09-08", 101),
      session("2026-09-15", 106),
      session("2026-09-22", 108),
    ]);
    expect(trend.status).toBe("trending_up");
    expect(trend.deltaKg).toBeCloseTo(6.5);
  });

  it("calls 3+ flat weeks a plateau, but not 2", () => {
    const flat = [100, 100.5, 99.5, 100].map((v, i) =>
      session(`2026-09-${String(1 + i * 8).padStart(2, "0")}`, v),
    );
    expect(getExerciseTrend(flat).status).toBe("plateaued");
    const short = [100, 100.5, 100].map((v, i) =>
      session(`2026-09-${String(1 + i * 8).padStart(2, "0")}`, v),
    );
    expect(getExerciseTrend(short).status).toBe("insufficient_data");
  });

  it("detects regression", () => {
    expect(
      getExerciseTrend([
        session("2026-09-01", 110),
        session("2026-09-08", 109),
        session("2026-09-15", 102),
        session("2026-09-22", 100),
      ]).status,
    ).toBe("regressing");
  });
});

describe("getStrengthInsights", () => {
  it("reports PRs and trending lifts", () => {
    const prs: PrsPayload = {
      totalPRs: 2,
      exercisesWithPRs: 1,
      recentPRs: [],
      exercises: [
        {
          exerciseId: "bench",
          exercise: "Bench Press",
          sessions: [
            session("2026-09-01", 100),
            session("2026-09-08", 101),
            session("2026-09-15", 106),
            session("2026-09-22", 108),
          ],
        },
      ],
    };
    const insights = getStrengthInsights(prs);
    expect(insights[0]).toMatchObject({ tone: "positive" });
    expect(insights[0].text).toContain("2 personal records");
    expect(insights[1].text).toContain("Bench Press");
  });
});

function volume(
  points: number[],
  bucket: VolumePayload["bucket"] = "week",
): VolumePayload {
  const series = points.map((v, i) => ({
    key: `k${i}`,
    volume: v,
    sessions: v > 0 ? 1 : 0,
  }));
  return {
    bucket,
    series,
    currentKey: series[series.length - 1].key,
    totalVolume: points.reduce((a, b) => a + b, 0),
    totalSets: 10,
    completedSessions: 5,
  };
}

describe("getVolumeInsight", () => {
  it("ignores the in-progress bucket — a half-empty week is not a drop", () => {
    // Steady 10k weeks, current week only 1k so far.
    expect(
      getVolumeInsight(volume([10000, 10000, 10000, 10000, 1000])).tone,
    ).toBe("neutral");
  });

  it("flags a real increase and a real decrease", () => {
    expect(getVolumeInsight(volume([8000, 8000, 12000, 12000, 0])).tone).toBe(
      "positive",
    );
    expect(getVolumeInsight(volume([12000, 12000, 8000, 8000, 0])).tone).toBe(
      "warning",
    );
  });

  it("doesn't claim a trend from a single week of daily bars", () => {
    expect(
      getVolumeInsight(volume([0, 5000, 0, 6000, 0, 0, 0], "day")).tone,
    ).toBe("neutral");
  });
});

describe("getMuscleBalanceInsights", () => {
  const group = (name: string, sets: number, setsPerWeek = sets / 4) => ({
    name,
    sets,
    setsPerWeek,
    percentage: 0,
  });

  it("flags a push-heavy split and missing groups", () => {
    const mg: MuscleGroupsPayload = {
      muscleGroups: [
        group("Chest", 40),
        group("Shoulders", 20),
        group("Triceps", 20),
        group("Back", 20),
      ],
      totalSets: 100,
      weeks: 4,
    };
    const texts = getMuscleBalanceInsights(mg).map((i) => i.text);
    expect(texts.some((t) => t.includes("more pushing than pulling"))).toBe(
      true,
    );
    expect(
      texts.some((t) => t.includes("Quads") && t.includes("Hamstrings")),
    ).toBe(true);
  });

  it("praises a balanced program", () => {
    const mg: MuscleGroupsPayload = {
      // Chest + Shoulders (push) vs Back + Biceps (pull): 80 vs 80 sets.
      muscleGroups: [
        "Chest",
        "Back",
        "Shoulders",
        "Biceps",
        "Quads",
        "Hamstrings",
      ].map((n) => group(n, 40, 10)),
      totalSets: 240,
      weeks: 4,
    };
    const insights = getMuscleBalanceInsights(mg);
    expect(insights.every((i) => i.tone === "positive")).toBe(true);
  });
});

describe("getConsistencyInsights", () => {
  const base: ConsistencyPayload = {
    completedSessions: 12,
    sessionsPerWeek: 3,
    currentStreak: 4,
    longestStreak: 4,
    plannedPerWeek: 4,
    adherenceRate: 75,
    weeklyActivity: [],
  };

  it("celebrates a streak and reports adherence against the plan", () => {
    const insights = getConsistencyInsights(base);
    expect(insights[0].text).toContain("4 weeks in a row");
    expect(insights[1].text).toContain("75%");
  });

  it("nudges toward a routine when there is none", () => {
    const insights = getConsistencyInsights({
      ...base,
      plannedPerWeek: null,
      adherenceRate: null,
    });
    expect(insights.some((i) => i.text.includes("weekly routine"))).toBe(true);
  });
});

describe("getNutritionInsights", () => {
  const n: NutritionPayload = {
    bucket: "day",
    series: [],
    averages: { calories: 2400, protein: 100, carbs: 280, fat: 70 },
    loggedDays: 10,
    rangeDays: 30,
  };

  it("warns when most days are unlogged", () => {
    expect(getNutritionInsights(n)[0]).toMatchObject({ tone: "warning" });
  });

  it("judges protein per kg of bodyweight", () => {
    const full = { ...n, loggedDays: 30 };
    expect(getNutritionInsights(full, 100)[0].tone).toBe("warning"); // 1.0 g/kg
    expect(getNutritionInsights(full, 75)[0].tone).toBe("neutral"); // 1.33 g/kg
    expect(getNutritionInsights(full, 60)[0].tone).toBe("positive"); // 1.67 g/kg
  });
});

describe("getMeasurementChanges", () => {
  it("compares the first and latest LOGGED value of each field", () => {
    const changes = getMeasurementChanges({
      weight: [],
      measurements: [
        {
          loggedAt: "a",
          chestCm: 100,
          waistCm: null,
          armsCm: 38,
          thighsCm: null,
          shouldersCm: null,
        },
        {
          loggedAt: "b",
          chestCm: null,
          waistCm: 85,
          armsCm: null,
          thighsCm: null,
          shouldersCm: null,
        },
        {
          loggedAt: "c",
          chestCm: 102,
          waistCm: 83,
          armsCm: null,
          thighsCm: null,
          shouldersCm: null,
        },
      ],
    });
    expect(changes.map((c) => [c.label, c.delta])).toEqual([
      ["Chest", 2],
      ["Waist", -2],
      ["Arms", 0],
    ]);
  });
});

describe("buildHighlights", () => {
  it("falls back to a friendly message with no data", () => {
    expect(buildHighlights({})).toEqual([
      expect.objectContaining({ tone: "neutral" }),
    ]);
  });

  it("puts good news first and caps at four", () => {
    const highlights = buildHighlights({
      prs: {
        totalPRs: 3,
        exercisesWithPRs: 2,
        recentPRs: [],
        exercises: [
          {
            exerciseId: "x",
            exercise: "Squat",
            sessions: [session("2026-10-01", 100)],
          },
        ],
      },
      volume: volume([12000, 12000, 8000, 8000, 0]),
      muscleGroups: {
        muscleGroups: [
          { name: "Chest", sets: 10, setsPerWeek: 2.5, percentage: 100 },
        ],
        totalSets: 10,
        weeks: 4,
      },
    });
    expect(highlights[0].tone).toBe("positive");
    expect(highlights.length).toBeLessThanOrEqual(4);
  });
});
