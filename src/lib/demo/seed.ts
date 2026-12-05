import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { curatedByKey } from "@/lib/nutrition/food-table";
import { ensureReferenceFood } from "@/lib/nutrition/persist";

/**
 * The starter workspace every demo begins with (and that "Reset demo"
 * restores): three weeks of push/pull/legs training with steady progression,
 * a few weigh-ins and meals — enough that the dashboard, progress charts, PRs,
 * analytics and AI coach all have something real to show.
 *
 * Deterministic: the same records every time, with dates relative to the
 * moment of seeding (so "3 weeks ago" stays 3 weeks ago). Entirely invented —
 * nothing is copied from any real account. Exercises come from the shared
 * public library (read-only reference data); the workspace only links to
 * them. Foods are the curated reference rows from the nutrition table.
 *
 * Written as a handful of `createMany` calls with ids generated here, so the
 * whole seed is ~15 queries and fits comfortably in one transaction.
 */

interface Lift {
  name: string;
  /** Only used if the public library lacks this exercise (fresh databases). */
  muscle: string;
  reps: [min: number, max: number];
  rpe: number;
  /** Working weight in the first week, and the weekly increase. */
  startKg: number;
  stepKg: number;
}

interface Day {
  name: string;
  description: string;
  lifts: Lift[];
}

const PLAN: Day[] = [
  {
    name: "Push Day",
    description: "Chest, shoulders and triceps.",
    lifts: [
      {
        name: "Bench Press",
        muscle: "Chest",
        reps: [6, 8],
        rpe: 8,
        startKg: 70,
        stepKg: 2.5,
      },
      {
        name: "Overhead Press",
        muscle: "Shoulders",
        reps: [8, 10],
        rpe: 8,
        startKg: 40,
        stepKg: 1.25,
      },
      {
        name: "Incline Dumbbell Press",
        muscle: "Chest",
        reps: [10, 12],
        rpe: 8,
        startKg: 24,
        stepKg: 2,
      },
      {
        name: "Lateral Raise",
        muscle: "Shoulders",
        reps: [12, 15],
        rpe: 9,
        startKg: 8,
        stepKg: 1,
      },
      {
        name: "Tricep Pushdown",
        muscle: "Triceps",
        reps: [10, 12],
        rpe: 8,
        startKg: 25,
        stepKg: 2.5,
      },
    ],
  },
  {
    name: "Pull Day",
    description: "Back and biceps.",
    lifts: [
      {
        name: "Deadlift",
        muscle: "Back",
        reps: [5, 5],
        rpe: 8,
        startKg: 110,
        stepKg: 5,
      },
      {
        name: "Lat Pulldown",
        muscle: "Back",
        reps: [8, 10],
        rpe: 8,
        startKg: 55,
        stepKg: 2.5,
      },
      {
        name: "Barbell Row",
        muscle: "Back",
        reps: [8, 10],
        rpe: 8,
        startKg: 55,
        stepKg: 2.5,
      },
      {
        name: "Face Pull",
        muscle: "Shoulders",
        reps: [12, 15],
        rpe: 8,
        startKg: 20,
        stepKg: 2.5,
      },
      {
        name: "Barbell Curl",
        muscle: "Biceps",
        reps: [10, 12],
        rpe: 9,
        startKg: 25,
        stepKg: 1.25,
      },
    ],
  },
  {
    name: "Leg Day",
    description: "Quads, hamstrings and calves.",
    lifts: [
      {
        name: "Squat",
        muscle: "Quads",
        reps: [5, 7],
        rpe: 8,
        startKg: 90,
        stepKg: 5,
      },
      {
        name: "Romanian Deadlift",
        muscle: "Hamstrings",
        reps: [8, 10],
        rpe: 8,
        startKg: 70,
        stepKg: 2.5,
      },
      {
        name: "Leg Press",
        muscle: "Quads",
        reps: [10, 12],
        rpe: 8,
        startKg: 140,
        stepKg: 10,
      },
      {
        name: "Leg Curl",
        muscle: "Hamstrings",
        reps: [10, 12],
        rpe: 9,
        startKg: 35,
        stepKg: 2.5,
      },
      {
        name: "Standing Calf Raise",
        muscle: "Calves",
        reps: [12, 15],
        rpe: 9,
        startKg: 60,
        stepKg: 5,
      },
    ],
  },
];

/** Nine completed workouts over the last three weeks, rotating the plan. */
const WORKOUT_DAYS_AGO = [20, 18, 16, 13, 11, 9, 6, 4, 2];

const WEIGH_INS: Array<[daysAgo: number, kg: number]> = [
  [20, 78.6],
  [17, 78.3],
  [13, 78.1],
  [10, 77.8],
  [6, 77.6],
  [2, 77.3],
];

const MEASUREMENTS = [
  {
    daysAgo: 20,
    chestCm: 104,
    waistCm: 86,
    armsCm: 37,
    thighsCm: 58,
    shouldersCm: 120,
  },
  {
    daysAgo: 2,
    chestCm: 104.5,
    waistCm: 84.5,
    armsCm: 37.5,
    thighsCm: 58.5,
    shouldersCm: 121,
  },
];

type MealFixture = {
  type: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";
  hoursAgo: number;
  notes: string;
  items: Array<[curatedKey: string, grams: number, label: string]>;
};

const MEALS: MealFixture[] = [
  {
    type: "BREAKFAST",
    hoursAgo: 27,
    notes: "Oats with milk and a scoop of whey",
    items: [
      ["oats-cooked", 250, "Oats"],
      ["milk", 200, "Milk"],
      ["whey", 30, "Whey protein"],
    ],
  },
  {
    type: "LUNCH",
    hoursAgo: 22,
    notes: "Rice, dal, chicken curry and salad",
    items: [
      ["white-rice", 200, "Rice"],
      ["dal", 180, "Dal"],
      ["chicken-curry", 150, "Chicken curry"],
      ["salad", 100, "Salad"],
    ],
  },
  {
    type: "DINNER",
    hoursAgo: 16,
    notes: "Two rotis with palak paneer",
    items: [
      ["roti", 80, "Roti"],
      ["palak-paneer", 200, "Palak paneer"],
    ],
  },
  {
    type: "BREAKFAST",
    hoursAgo: 3,
    notes: "Eggs on toast with a glass of milk",
    items: [
      ["egg", 100, "Boiled eggs"],
      ["brown-bread", 60, "Brown bread"],
      ["milk", 250, "Milk"],
    ],
  },
];

const DAY_MS = 86_400_000;
const round = (value: number, step: number) => Math.round(value / step) * step;

/** Food row ids for the curated keys the meals use, keyed by curated key. */
export type DemoFoods = Map<string, string>;

/**
 * Finds or creates the shared curated Food rows the starter meals point at.
 * Runs BEFORE the seeding transaction (like the meal-logging route does):
 * these ownerless reference rows are idempotent, and a unique-violation race
 * inside an interactive transaction would abort the whole seed.
 */
export async function prepareDemoFoods(): Promise<DemoFoods> {
  const keys = [
    ...new Set(MEALS.flatMap((meal) => meal.items.map(([key]) => key))),
  ];
  const entries = await Promise.all(
    keys.map(async (key) => {
      const curated = curatedByKey(key);
      if (!curated) throw new Error(`Demo seed: unknown curated food "${key}"`);
      const id = await ensureReferenceFood({
        sourceKey: `curated:${curated.key}`,
        source: "CURATED",
        name: curated.name,
        per100g: curated.per100g,
      });
      return [key, id] as const;
    }),
  );
  return new Map(entries);
}

export async function seedDemoWorkspace(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
  foods: DemoFoods,
): Promise<void> {
  const at = (daysAgo: number, hourUtc = 12) => {
    const date = new Date(now.getTime() - daysAgo * DAY_MS);
    date.setUTCHours(hourUtc, 0, 0, 0);
    // Never in the future, whatever the time of day the demo starts.
    return date > now ? new Date(now.getTime() - 60_000) : date;
  };

  // ── Exercises: link to the shared library; fall back to private copies ──
  const allLifts = PLAN.flatMap((day) => day.lifts);
  const library = await tx.exercise.findMany({
    where: { isPublic: true, name: { in: allLifts.map((lift) => lift.name) } },
    select: { id: true, name: true },
  });
  const exerciseId = new Map(library.map((ex) => [ex.name, ex.id]));
  const missing = allLifts.filter((lift) => !exerciseId.has(lift.name));
  if (missing.length > 0) {
    const copies = missing.map((lift) => ({
      id: randomUUID(),
      userId,
      name: lift.name,
      primaryMuscleGroup: lift.muscle,
    }));
    await tx.exercise.createMany({ data: copies });
    for (const copy of copies) exerciseId.set(copy.name, copy.id);
  }
  const idOf = (lift: Lift) => exerciseId.get(lift.name)!;

  // ── Templates + an active weekly routine ──
  const templateIds = PLAN.map(() => randomUUID());
  await tx.workoutTemplate.createMany({
    data: PLAN.map((day, i) => ({
      id: templateIds[i],
      userId,
      name: day.name,
      description: day.description,
    })),
  });
  const lastWeek = Math.floor((WORKOUT_DAYS_AGO.length - 1) / PLAN.length);
  await tx.templateExercise.createMany({
    data: PLAN.flatMap((day, i) =>
      day.lifts.map((lift, order) => ({
        templateId: templateIds[i],
        exerciseId: idOf(lift),
        order: order + 1,
        targetSets: 3,
        targetRepsMin: lift.reps[0],
        targetRepsMax: lift.reps[1],
        targetRpe: lift.rpe,
        // Plan next week's weight: one step past the latest logged session.
        targetWeightKg: lift.startKg + (lastWeek + 1) * lift.stepKg,
      })),
    ),
  });

  const routineId = randomUUID();
  await tx.weeklyRoutine.create({
    data: { id: routineId, userId, name: "Push / Pull / Legs", isActive: true },
  });
  const week: Array<[string, number | null]> = [
    ["MONDAY", 0],
    ["TUESDAY", 1],
    ["WEDNESDAY", 2],
    ["THURSDAY", null],
    ["FRIDAY", 0],
    ["SATURDAY", 1],
    ["SUNDAY", null],
  ];
  await tx.routineDay.createMany({
    data: week.map(([dayOfWeek, planIndex], order) => ({
      routineId,
      dayOfWeek: dayOfWeek as "MONDAY",
      templateId: planIndex === null ? null : templateIds[planIndex],
      isRestDay: planIndex === null,
      order,
    })),
  });

  // ── Completed workouts with progressive overload ──
  const sessions: Prisma.WorkoutSessionCreateManyInput[] = [];
  const entries: Prisma.WorkoutExerciseCreateManyInput[] = [];
  const sets: Prisma.WorkoutSetCreateManyInput[] = [];

  WORKOUT_DAYS_AGO.forEach((daysAgo, index) => {
    const day = PLAN[index % PLAN.length];
    const weekIndex = Math.floor(index / PLAN.length);
    const startedAt = at(daysAgo, 12);
    const durationSeconds = 52 * 60 + index * 90;
    const completedAt = new Date(startedAt.getTime() + durationSeconds * 1000);
    const sessionId = randomUUID();
    sessions.push({
      id: sessionId,
      userId,
      templateId: templateIds[index % PLAN.length],
      name: day.name,
      status: "COMPLETED",
      startedAt,
      completedAt,
      durationSeconds,
    });

    day.lifts.forEach((lift, order) => {
      const entryId = randomUUID();
      const weight = round(lift.startKg + weekIndex * lift.stepKg, 0.25);
      entries.push({
        id: entryId,
        sessionId,
        exerciseId: idOf(lift),
        order: order + 1,
        targetSets: 3,
        targetRepsMin: lift.reps[0],
        targetRepsMax: lift.reps[1],
        targetRpe: lift.rpe,
        targetWeightKg: weight,
      });
      // Top of the range on set 1, one rep fewer as fatigue builds.
      for (let set = 0; set < 3; set++) {
        sets.push({
          workoutExerciseId: entryId,
          order: set + 1,
          weightKg: weight,
          reps: Math.max(lift.reps[0], lift.reps[1] - set),
          rpe: Math.min(10, lift.rpe - 1 + set),
          completedAt: new Date(
            startedAt.getTime() + (order * 10 + set * 3) * 60_000,
          ),
        });
      }
    });
  });

  await tx.workoutSession.createMany({ data: sessions });
  await tx.workoutExercise.createMany({ data: entries });
  await tx.workoutSet.createMany({ data: sets });

  // A pinned form cue, so the "how to" sheet shows the personal-note feature.
  const squat = PLAN[2].lifts[0];
  await tx.exerciseNote.create({
    data: {
      userId,
      exerciseId: idOf(squat),
      cue: "Brace first, then sit down between the hips. Drive through mid-foot.",
    },
  });

  // ── Body tracking ──
  await tx.weightLog.createMany({
    data: WEIGH_INS.map(([daysAgo, kg]) => ({
      userId,
      weightKg: kg,
      loggedAt: at(daysAgo, 7),
    })),
  });
  await tx.bodyMeasurement.createMany({
    data: MEASUREMENTS.map(({ daysAgo, ...cm }) => ({
      userId,
      ...cm,
      loggedAt: at(daysAgo, 7),
    })),
  });
  await tx.nutritionProfile.create({
    data: {
      userId,
      sex: "MALE",
      birthYear: now.getUTCFullYear() - 29,
      heightCm: 178,
      weightKg: WEIGH_INS[0][1],
      activityLevel: "MODERATE",
      goal: "CUT",
    },
  });

  // ── Meals (per-100 g reference foods: quantity = grams / 100) ──
  const mealIds = MEALS.map(() => randomUUID());
  await tx.meal.createMany({
    data: MEALS.map((meal, i) => ({
      id: mealIds[i],
      userId,
      type: meal.type,
      eatenAt: new Date(now.getTime() - meal.hoursAgo * 3_600_000),
      notes: meal.notes,
    })),
  });
  await tx.mealItem.createMany({
    data: MEALS.flatMap((meal, i) =>
      meal.items.map(([key, grams, label]) => {
        const foodId = foods.get(key);
        if (!foodId) throw new Error(`Demo seed: food "${key}" not prepared`);
        return {
          mealId: mealIds[i],
          foodId,
          quantity: grams / 100,
          grams,
          label,
        };
      }),
    ),
  });
}

/** Row counts of a freshly seeded workspace — the contract tests check. */
export const DEMO_SEED_COUNTS = {
  workoutTemplates: PLAN.length,
  templateExercises: PLAN.reduce((n, day) => n + day.lifts.length, 0),
  workoutSessions: WORKOUT_DAYS_AGO.length,
  workoutSets: WORKOUT_DAYS_AGO.reduce(
    (n, _d, i) => n + PLAN[i % PLAN.length].lifts.length * 3,
    0,
  ),
  weeklyRoutines: 1,
  weightLogs: WEIGH_INS.length,
  bodyMeasurements: MEASUREMENTS.length,
  meals: MEALS.length,
  exerciseNotes: 1,
} as const;
