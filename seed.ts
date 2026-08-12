/**
 * Seed script — populates the database with realistic workout data
 * so the AI coaching features have something to analyse.
 *
 * Usage: npx tsx seed.ts
 */

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const adapter = new PrismaPg({ connectionString });
const db = new PrismaClient({ adapter });

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(9, 0, 0, 0);
  return d;
}

function hoursAfter(date: Date, hours: number): Date {
  const d = new Date(date);
  d.setHours(d.getHours() + hours);
  return d;
}

function sessionDurationMinutes(start: Date, minutes: number): Date {
  const d = new Date(start);
  d.setMinutes(d.getMinutes() + minutes);
  return d;
}

/* -------------------------------------------------------------------------- */
/*  Seed data                                                                 */
/* -------------------------------------------------------------------------- */

interface ExerciseDef {
  name: string;
  primaryMuscleGroup: string;
  category: "STRENGTH" | "CARDIO" | "MOBILITY" | "BODYWEIGHT" | "OTHER";
  force: "PUSH" | "PULL" | "STATIC" | "OTHER";
  mechanic: "COMPOUND" | "ISOLATION" | "OTHER";
}

const exercises: ExerciseDef[] = [
  {
    name: "Bench Press",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
  },
  {
    name: "Squat",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
  },
  {
    name: "Deadlift",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
  },
  {
    name: "Overhead Press",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
  },
  {
    name: "Barbell Row",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
  },
  {
    name: "Pull-ups",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
  },
  {
    name: "Bicep Curls",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
  },
  {
    name: "Tricep Pushdowns",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
  },
  {
    name: "Leg Press",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
  },
  {
    name: "Lateral Raises",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
  },
];

/**
 * Session templates — which exercises to include per session.
 * Each entry: { name, exerciseIndex, sets: [{weightKg, reps}] }
 *
 * We create 12 sessions over 28 days (Mon/Wed/Fri for 4 weeks).
 * Progression is built into the weight/reps values:
 *   - Bench Press & Squat show clear progression
 *   - Overhead Press plateaus after week 2
 *   - Other exercises show steady but slower progression
 */
const weekSchedule: Array<{ label: string; exerciseIndices: number[] }> = [
  { label: "Push A", exerciseIndices: [0, 4, 3, 6, 7] }, // Bench, Row, OHP, Curls, Pushdowns
  { label: "Legs A", exerciseIndices: [1, 2, 8, 9] }, // Squat, Deadlift, LegPress, LateralRaises
  { label: "Push B", exerciseIndices: [0, 5, 3, 6, 7] }, // Bench, Pull-ups, OHP, Curls, Pushdowns
];

// Weight tables per exercise per session (sessionIndex 0..11)
// Format: [set1Weight, set2Weight, set3Weight] with reps after @
const progression: Record<
  string,
  Array<Array<{ weight: number; reps: number }>>
> = {
  "Bench Press": [
    // Warm-up + 3 working sets. Progression: 60→67.5 over 12 sessions
    [
      { weight: 60, reps: 8 },
      { weight: 60, reps: 8 },
      { weight: 60, reps: 8 },
    ],
    [
      { weight: 60, reps: 8 },
      { weight: 60, reps: 8 },
      { weight: 62.5, reps: 8 },
    ],
    [
      { weight: 62.5, reps: 8 },
      { weight: 62.5, reps: 7 },
      { weight: 62.5, reps: 7 },
    ],
    [
      { weight: 62.5, reps: 8 },
      { weight: 62.5, reps: 8 },
      { weight: 62.5, reps: 8 },
    ],
    [
      { weight: 62.5, reps: 8 },
      { weight: 65, reps: 7 },
      { weight: 65, reps: 6 },
    ],
    [
      { weight: 65, reps: 7 },
      { weight: 65, reps: 7 },
      { weight: 65, reps: 7 },
    ],
    [
      { weight: 65, reps: 8 },
      { weight: 65, reps: 8 },
      { weight: 65, reps: 7 },
    ],
    [
      { weight: 65, reps: 8 },
      { weight: 65, reps: 8 },
      { weight: 67.5, reps: 6 },
    ],
    [
      { weight: 67.5, reps: 6 },
      { weight: 67.5, reps: 6 },
      { weight: 67.5, reps: 6 },
    ],
    [
      { weight: 67.5, reps: 7 },
      { weight: 67.5, reps: 7 },
      { weight: 67.5, reps: 6 },
    ],
    [
      { weight: 67.5, reps: 8 },
      { weight: 67.5, reps: 7 },
      { weight: 67.5, reps: 7 },
    ],
    [
      { weight: 67.5, reps: 8 },
      { weight: 67.5, reps: 8 },
      { weight: 67.5, reps: 8 },
    ],
  ],
  Squat: [
    [
      { weight: 80, reps: 6 },
      { weight: 80, reps: 6 },
      { weight: 80, reps: 5 },
    ],
    [
      { weight: 80, reps: 6 },
      { weight: 82.5, reps: 5 },
      { weight: 82.5, reps: 5 },
    ],
    [
      { weight: 82.5, reps: 6 },
      { weight: 82.5, reps: 5 },
      { weight: 82.5, reps: 5 },
    ],
    [
      { weight: 82.5, reps: 6 },
      { weight: 85, reps: 5 },
      { weight: 85, reps: 4 },
    ],
    [
      { weight: 85, reps: 5 },
      { weight: 85, reps: 5 },
      { weight: 85, reps: 5 },
    ],
    [
      { weight: 85, reps: 6 },
      { weight: 85, reps: 5 },
      { weight: 87.5, reps: 4 },
    ],
    [
      { weight: 87.5, reps: 5 },
      { weight: 87.5, reps: 5 },
      { weight: 87.5, reps: 4 },
    ],
    [
      { weight: 87.5, reps: 5 },
      { weight: 87.5, reps: 5 },
      { weight: 90, reps: 4 },
    ],
    [
      { weight: 90, reps: 4 },
      { weight: 90, reps: 4 },
      { weight: 90, reps: 4 },
    ],
    [
      { weight: 90, reps: 5 },
      { weight: 90, reps: 4 },
      { weight: 90, reps: 4 },
    ],
    [
      { weight: 90, reps: 5 },
      { weight: 90, reps: 5 },
      { weight: 92.5, reps: 4 },
    ],
    [
      { weight: 92.5, reps: 4 },
      { weight: 92.5, reps: 4 },
      { weight: 92.5, reps: 4 },
    ],
  ],
  Deadlift: [
    [
      { weight: 100, reps: 5 },
      { weight: 100, reps: 5 },
    ],
    [
      { weight: 105, reps: 5 },
      { weight: 105, reps: 4 },
    ],
    [
      { weight: 105, reps: 5 },
      { weight: 105, reps: 5 },
    ],
    [
      { weight: 110, reps: 4 },
      { weight: 110, reps: 4 },
    ],
    [
      { weight: 110, reps: 5 },
      { weight: 110, reps: 4 },
    ],
    [
      { weight: 115, reps: 4 },
      { weight: 115, reps: 3 },
    ],
    [
      { weight: 115, reps: 4 },
      { weight: 115, reps: 4 },
    ],
    [
      { weight: 120, reps: 3 },
      { weight: 120, reps: 3 },
    ],
    [
      { weight: 120, reps: 4 },
      { weight: 120, reps: 3 },
    ],
    [
      { weight: 122.5, reps: 3 },
      { weight: 122.5, reps: 3 },
    ],
    [
      { weight: 122.5, reps: 4 },
      { weight: 122.5, reps: 3 },
    ],
    [
      { weight: 125, reps: 3 },
      { weight: 125, reps: 3 },
    ],
  ],
  "Overhead Press": [
    // Plateaus at 35kg×5 after session 6
    [
      { weight: 30, reps: 8 },
      { weight: 30, reps: 7 },
      { weight: 30, reps: 7 },
    ],
    [
      { weight: 30, reps: 8 },
      { weight: 32.5, reps: 6 },
      { weight: 32.5, reps: 5 },
    ],
    [
      { weight: 32.5, reps: 6 },
      { weight: 32.5, reps: 6 },
      { weight: 32.5, reps: 5 },
    ],
    [
      { weight: 32.5, reps: 7 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 4 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 4 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
    ],
    // Plateau starts here — stuck at 35×5 for sessions 6-11
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 4 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 4 },
      { weight: 35, reps: 4 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 4 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
      { weight: 35, reps: 5 },
    ],
    [
      { weight: 35, reps: 5 },
      { weight: 35, reps: 4 },
      { weight: 35, reps: 4 },
    ],
  ],
  "Barbell Row": [
    [
      { weight: 50, reps: 8 },
      { weight: 50, reps: 8 },
    ],
    [
      { weight: 50, reps: 8 },
      { weight: 52.5, reps: 7 },
    ],
    [
      { weight: 52.5, reps: 7 },
      { weight: 52.5, reps: 7 },
    ],
    [
      { weight: 52.5, reps: 8 },
      { weight: 52.5, reps: 7 },
    ],
    [
      { weight: 55, reps: 7 },
      { weight: 55, reps: 6 },
    ],
    [
      { weight: 55, reps: 7 },
      { weight: 55, reps: 7 },
    ],
    [
      { weight: 55, reps: 8 },
      { weight: 55, reps: 7 },
    ],
    [
      { weight: 57.5, reps: 6 },
      { weight: 57.5, reps: 6 },
    ],
    [
      { weight: 57.5, reps: 7 },
      { weight: 57.5, reps: 6 },
    ],
    [
      { weight: 57.5, reps: 7 },
      { weight: 60, reps: 5 },
    ],
    [
      { weight: 60, reps: 6 },
      { weight: 60, reps: 5 },
    ],
    [
      { weight: 60, reps: 6 },
      { weight: 60, reps: 6 },
    ],
  ],
  "Pull-ups": [
    [
      { weight: 0, reps: 8 },
      { weight: 0, reps: 7 },
    ],
    [
      { weight: 0, reps: 8 },
      { weight: 0, reps: 8 },
    ],
    [
      { weight: 0, reps: 9 },
      { weight: 0, reps: 7 },
    ],
    [
      { weight: 0, reps: 9 },
      { weight: 0, reps: 8 },
    ],
    [
      { weight: 0, reps: 10 },
      { weight: 0, reps: 8 },
    ],
    [
      { weight: 0, reps: 10 },
      { weight: 0, reps: 9 },
    ],
    [
      { weight: 2.5, reps: 8 },
      { weight: 2.5, reps: 7 },
    ],
    [
      { weight: 2.5, reps: 8 },
      { weight: 5, reps: 6 },
    ],
    [
      { weight: 5, reps: 6 },
      { weight: 5, reps: 6 },
    ],
    [
      { weight: 5, reps: 7 },
      { weight: 5, reps: 6 },
    ],
    [
      { weight: 5, reps: 7 },
      { weight: 5, reps: 7 },
    ],
    [
      { weight: 7.5, reps: 6 },
      { weight: 7.5, reps: 5 },
    ],
  ],
  "Bicep Curls": [
    [
      { weight: 12, reps: 12 },
      { weight: 12, reps: 10 },
    ],
    [
      { weight: 12, reps: 12 },
      { weight: 12, reps: 11 },
    ],
    [
      { weight: 12, reps: 12 },
      { weight: 14, reps: 9 },
    ],
    [
      { weight: 14, reps: 10 },
      { weight: 14, reps: 9 },
    ],
    [
      { weight: 14, reps: 10 },
      { weight: 14, reps: 10 },
    ],
    [
      { weight: 14, reps: 11 },
      { weight: 16, reps: 8 },
    ],
    [
      { weight: 16, reps: 8 },
      { weight: 16, reps: 8 },
    ],
    [
      { weight: 16, reps: 9 },
      { weight: 16, reps: 8 },
    ],
    [
      { weight: 16, reps: 9 },
      { weight: 16, reps: 9 },
    ],
    [
      { weight: 18, reps: 7 },
      { weight: 18, reps: 7 },
    ],
    [
      { weight: 18, reps: 8 },
      { weight: 18, reps: 7 },
    ],
    [
      { weight: 18, reps: 8 },
      { weight: 20, reps: 6 },
    ],
  ],
  "Tricep Pushdowns": [
    [
      { weight: 15, reps: 12 },
      { weight: 15, reps: 11 },
    ],
    [
      { weight: 15, reps: 12 },
      { weight: 17.5, reps: 9 },
    ],
    [
      { weight: 17.5, reps: 10 },
      { weight: 17.5, reps: 9 },
    ],
    [
      { weight: 17.5, reps: 10 },
      { weight: 17.5, reps: 10 },
    ],
    [
      { weight: 20, reps: 8 },
      { weight: 20, reps: 8 },
    ],
    [
      { weight: 20, reps: 9 },
      { weight: 20, reps: 8 },
    ],
    [
      { weight: 20, reps: 9 },
      { weight: 22.5, reps: 7 },
    ],
    [
      { weight: 22.5, reps: 7 },
      { weight: 22.5, reps: 7 },
    ],
    [
      { weight: 22.5, reps: 8 },
      { weight: 22.5, reps: 7 },
    ],
    [
      { weight: 25, reps: 6 },
      { weight: 25, reps: 6 },
    ],
    [
      { weight: 25, reps: 7 },
      { weight: 25, reps: 6 },
    ],
    [
      { weight: 25, reps: 7 },
      { weight: 27.5, reps: 5 },
    ],
  ],
  "Leg Press": [
    [
      { weight: 140, reps: 10 },
      { weight: 140, reps: 10 },
    ],
    [
      { weight: 150, reps: 9 },
      { weight: 150, reps: 8 },
    ],
    [
      { weight: 150, reps: 10 },
      { weight: 160, reps: 8 },
    ],
    [
      { weight: 160, reps: 9 },
      { weight: 160, reps: 8 },
    ],
    [
      { weight: 160, reps: 10 },
      { weight: 170, reps: 7 },
    ],
    [
      { weight: 170, reps: 8 },
      { weight: 170, reps: 8 },
    ],
    [
      { weight: 170, reps: 8 },
      { weight: 180, reps: 7 },
    ],
    [
      { weight: 180, reps: 7 },
      { weight: 180, reps: 7 },
    ],
    [
      { weight: 180, reps: 8 },
      { weight: 190, reps: 6 },
    ],
    [
      { weight: 190, reps: 6 },
      { weight: 190, reps: 6 },
    ],
    [
      { weight: 190, reps: 7 },
      { weight: 200, reps: 5 },
    ],
    [
      { weight: 200, reps: 5 },
      { weight: 200, reps: 5 },
    ],
  ],
  "Lateral Raises": [
    [
      { weight: 8, reps: 15 },
      { weight: 8, reps: 14 },
    ],
    [
      { weight: 8, reps: 15 },
      { weight: 10, reps: 12 },
    ],
    [
      { weight: 10, reps: 12 },
      { weight: 10, reps: 12 },
    ],
    [
      { weight: 10, reps: 13 },
      { weight: 10, reps: 12 },
    ],
    [
      { weight: 10, reps: 14 },
      { weight: 12, reps: 10 },
    ],
    [
      { weight: 12, reps: 10 },
      { weight: 12, reps: 10 },
    ],
    [
      { weight: 12, reps: 11 },
      { weight: 12, reps: 10 },
    ],
    [
      { weight: 12, reps: 12 },
      { weight: 12, reps: 11 },
    ],
    [
      { weight: 12, reps: 12 },
      { weight: 14, reps: 9 },
    ],
    [
      { weight: 14, reps: 10 },
      { weight: 14, reps: 9 },
    ],
    [
      { weight: 14, reps: 10 },
      { weight: 14, reps: 10 },
    ],
    [
      { weight: 14, reps: 11 },
      { weight: 14, reps: 10 },
    ],
  ],
};

/* -------------------------------------------------------------------------- */
/*  Main                                                                      */
/* -------------------------------------------------------------------------- */

async function main() {
  console.log("🌱 Seeding database...\n");

  // 1. Find or create the demo user
  let user = await db.user.findUnique({ where: { id: "development_user_id" } });
  if (!user) {
    user = await db.user.findFirst({ where: { email: "demo@gymlog.ai" } });
  }
  if (!user) {
    user = await db.user.create({
      data: {
        id: "development_user_id",
        email: "demo@gymlog.ai",
        name: "Demo User",
      },
    });
  }
  console.log(`📋 Using user: ${user.id} (${user.email})`);

  // 2. Clean existing data for this user to avoid duplicates
  console.log("   Cleaning existing data...");
  await db.workoutSet.deleteMany({
    where: { workoutExercise: { workoutSession: { userId: user.id } } },
  });
  await db.workoutExercise.deleteMany({
    where: { workoutSession: { userId: user.id } },
  });
  await db.workoutSession.deleteMany({ where: { userId: user.id } });
  await db.templateExercise.deleteMany({
    where: { workoutTemplate: { userId: user.id } },
  });
  await db.workoutTemplate.deleteMany({ where: { userId: user.id } });
  await db.exercise.deleteMany({ where: { userId: user.id } });
  await db.weightLog.deleteMany({ where: { userId: user.id } });

  // 3. Create exercises
  console.log("   Creating exercises...");
  const exerciseRecords: Record<string, string> = {};
  for (const ex of exercises) {
    const record = await db.exercise.create({
      data: {
        userId: user.id,
        name: ex.name,
        primaryMuscleGroup: ex.primaryMuscleGroup,
        category: ex.category,
        force: ex.force,
        mechanic: ex.mechanic,
        isPublic: false,
      },
    });
    exerciseRecords[ex.name] = record.id;
  }
  console.log(`   ✅ ${exercises.length} exercises created`);

  // 4. Create a workout template
  const template = await db.workoutTemplate.create({
    data: {
      userId: user.id,
      name: "Upper/Lower Split",
      description:
        "A standard upper/lower split targeting all major muscle groups",
    },
  });

  // Template exercises — just link all exercises
  for (let i = 0; i < exercises.length; i++) {
    await db.templateExercise.create({
      data: {
        templateId: template.id,
        exerciseId: exerciseRecords[exercises[i].name],
        order: i,
        targetSets: 3,
        targetRepsMin: 5,
        targetRepsMax: 12,
      },
    });
  }

  // 5. Create 12 workout sessions (Mon/Wed/Fri over 4 weeks)
  console.log("   Creating workout sessions...");
  let sessionCount = 0;

  for (let week = 0; week < 4; week++) {
    const weekStart = daysAgo((4 - week) * 7); // 28, 21, 14, 7 days ago

    for (let day = 0; day < 3; day++) {
      const sessionDef = weekSchedule[day];
      const sessionIndex = week * 3 + day;

      // Calculate date: Mon=weekStart, Wed=+2, Fri=+4
      const sessionDate = new Date(weekStart);
      sessionDate.setDate(sessionDate.getDate() + day * 2);
      // Add some offset so sessions aren't all at the same second
      sessionDate.setHours(7 + day, 15 + ((sessionIndex * 3) % 60));

      // Deterministic: varies by session index so repeated seeds are identical.
      const durationMinutes = 45 + (sessionIndex % 3) * 10;
      const completedAt = sessionDurationMinutes(sessionDate, durationMinutes);

      const session = await db.workoutSession.create({
        data: {
          userId: user.id,
          templateId: template.id,
          name: `${sessionDef.label} — Week ${week + 1}`,
          status: "COMPLETED",
          startedAt: sessionDate,
          completedAt,
          durationSeconds: durationMinutes * 60,
        },
      });

      // Create workout exercises for this session
      for (let order = 0; order < sessionDef.exerciseIndices.length; order++) {
        const exIdx = sessionDef.exerciseIndices[order];
        const exerciseName = exercises[exIdx].name;
        const sets = progression[exerciseName]?.[sessionIndex];

        if (!sets) continue;

        const we = await db.workoutExercise.create({
          data: {
            sessionId: session.id,
            exerciseId: exerciseRecords[exerciseName],
            order,
          },
        });

        // Create sets for this exercise
        for (let s = 0; s < sets.length; s++) {
          const set = sets[s];
          await db.workoutSet.create({
            data: {
              workoutExerciseId: we.id,
              order: s,
              weightKg: set.weight,
              reps: set.reps,
              isWarmup: s === 0,
              isFailure: false,
              completedAt: new Date(sessionDate.getTime() + s * 3 * 60 * 1000), // 3 min between sets
            },
          });
        }
      }

      sessionCount++;
    }
  }
  console.log(`   ✅ ${sessionCount} workout sessions created`);

  // 6. Add some weight logs showing realistic body weight progression
  console.log("   Creating weight logs...");
  const bodyWeightStart = 82;
  for (let i = 28; i >= 0; i -= 3) {
    const day = daysAgo(i);
    const weight = bodyWeightStart + (28 - i) * 0.07; // slight upward trend over 4 weeks
    await db.weightLog.create({
      data: {
        userId: user.id,
        weightKg: Math.round(weight * 10) / 10,
        loggedAt: new Date(
          day.getFullYear(),
          day.getMonth(),
          day.getDate(),
          7,
          0,
        ),
      },
    });
  }
  console.log("   ✅ 10 weight logs created");

  console.log("\n🎉 Seeding complete!");
  console.log(`   - ${exercises.length} exercises`);
  console.log(`   - 1 template with ${exercises.length} template exercises`);
  console.log(`   - ${sessionCount} completed workout sessions`);
  console.log(`   - 10 body weight logs`);
  console.log("\n📊 Data summary for AI coaching:");
  console.log("   - Bench Press:  sessions 0-11, 60kg→67.5kg (progression)");
  console.log("   - Squat:        sessions 0-11, 80kg→92.5kg (progression)");
  console.log("   - Deadlift:     sessions 0-11, 100kg→125kg (progression)");
  console.log(
    "   - OHP:          sessions 0-11, 30kg→35kg (PLATEAU at session 6)",
  );
  console.log(
    "   - Barbell Row:  sessions 0-11, 50kg→60kg (steady progression)",
  );
  console.log("   - Pull-ups:     sessions 0-11, BW→+7.5kg (progression)");
  console.log("   - Accessories:  steady linear progression over 12 sessions");
}

main()
  .catch((e) => {
    console.error("❌ Seeding failed:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
