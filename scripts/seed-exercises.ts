/**
 * Seed script — populates the public exercise library with common exercises.
 *
 * Usage: npx tsx scripts/seed-exercises.ts
 */

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { LIBRARY_DEMO_KEYS } from "@/lib/exercise-demos";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const adapter = new PrismaPg({ connectionString });
const db = new PrismaClient({ adapter });

type Category = "STRENGTH" | "CARDIO" | "MOBILITY" | "BODYWEIGHT" | "OTHER";
type Force = "PUSH" | "PULL" | "STATIC" | "OTHER";
type Mechanic = "COMPOUND" | "ISOLATION" | "OTHER";

interface ExerciseDef {
  name: string;
  primaryMuscleGroup: string;
  category: Category;
  force: Force;
  mechanic: Mechanic;
  equipment?: string;
}

const exercises: ExerciseDef[] = [
  // ── Chest ──
  {
    name: "Bench Press",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Incline Bench Press",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Decline Bench Press",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Dumbbell Bench Press",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Incline Dumbbell Press",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Dumbbell Fly",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Cable Fly",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Push-ups",
    primaryMuscleGroup: "Chest",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Pec Deck",
    primaryMuscleGroup: "Chest",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Machine",
  },
  {
    name: "Chest Dip",
    primaryMuscleGroup: "Chest",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },

  // ── Back ──
  {
    name: "Deadlift",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Barbell Row",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Pendlay Row",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "T-Bar Row",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Seated Cable Row",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Cable",
  },
  {
    name: "Lat Pulldown",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Cable",
  },
  {
    name: "Pull-ups",
    primaryMuscleGroup: "Back",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Chin-ups",
    primaryMuscleGroup: "Back",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Dumbbell Row",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Face Pull",
    primaryMuscleGroup: "Back",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },

  // ── Shoulders ──
  {
    name: "Overhead Press",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Seated Dumbbell Press",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Arnold Press",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Lateral Raise",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Front Raise",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Reverse Fly",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Face Pull (Shoulders)",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Shrug",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Barbell",
  },
  {
    name: "Upright Row",
    primaryMuscleGroup: "Shoulders",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Pike Push-ups",
    primaryMuscleGroup: "Shoulders",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  // ── No-equipment basics (added for the Home Bodyweight program) ──
  {
    name: "Bodyweight Squat",
    primaryMuscleGroup: "Quads",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Bodyweight Lunge",
    primaryMuscleGroup: "Quads",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Inverted Row",
    primaryMuscleGroup: "Back",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },

  // ── Quads / Legs ──
  {
    name: "Squat",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Front Squat",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Goblet Squat",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Bulgarian Split Squat",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Leg Press",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Machine",
  },
  {
    name: "Hack Squat",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Machine",
  },
  {
    name: "Leg Extension",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Machine",
  },
  {
    name: "Lunge",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Walking Lunge",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Box Jump",
    primaryMuscleGroup: "Quads",
    category: "CARDIO",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Box",
  },

  // ── Hamstrings / Glutes ──
  {
    name: "Romanian Deadlift",
    primaryMuscleGroup: "Hamstrings",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Stiff-Leg Deadlift",
    primaryMuscleGroup: "Hamstrings",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Leg Curl",
    primaryMuscleGroup: "Hamstrings",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Machine",
  },
  {
    name: "Nordic Curl",
    primaryMuscleGroup: "Hamstrings",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "Hip Thrust",
    primaryMuscleGroup: "Glutes",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Glute Bridge",
    primaryMuscleGroup: "Glutes",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Cable Kickback",
    primaryMuscleGroup: "Glutes",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Good Morning",
    primaryMuscleGroup: "Hamstrings",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },

  // ── Calves ──
  {
    name: "Standing Calf Raise",
    primaryMuscleGroup: "Calves",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Machine",
  },
  {
    name: "Seated Calf Raise",
    primaryMuscleGroup: "Calves",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Machine",
  },
  {
    name: "Donkey Calf Raise",
    primaryMuscleGroup: "Calves",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Machine",
  },

  // ── Biceps ──
  {
    name: "Barbell Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Barbell",
  },
  {
    name: "Dumbbell Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Hammer Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Preacher Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Barbell",
  },
  {
    name: "Cable Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Concentration Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Incline Dumbbell Curl",
    primaryMuscleGroup: "Biceps",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Chin-up (Biceps)",
    primaryMuscleGroup: "Biceps",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },

  // ── Triceps ──
  {
    name: "Tricep Pushdown",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Overhead Tricep Extension",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Dumbbell",
  },
  {
    name: "Skull Crushers",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Barbell",
  },
  {
    name: "Close-Grip Bench Press",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Barbell",
  },
  {
    name: "Tricep Dip",
    primaryMuscleGroup: "Triceps",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "French Press",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Barbell",
  },
  {
    name: "Pushdown (V-bar)",
    primaryMuscleGroup: "Triceps",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Diamond Push-ups",
    primaryMuscleGroup: "Triceps",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },

  // ── Core ──
  {
    name: "Plank",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "STATIC",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "Cable Crunch",
    primaryMuscleGroup: "Core",
    category: "STRENGTH",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Hanging Leg Raise",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Russian Twist",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "OTHER",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "Ab Wheel Rollout",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },
  {
    name: "Pallof Press",
    primaryMuscleGroup: "Core",
    category: "STRENGTH",
    force: "STATIC",
    mechanic: "ISOLATION",
    equipment: "Cable",
  },
  {
    name: "Leg Raise",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "Sit-up",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "Crunch",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "PULL",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },
  {
    name: "Dead Bug",
    primaryMuscleGroup: "Core",
    category: "BODYWEIGHT",
    force: "STATIC",
    mechanic: "ISOLATION",
    equipment: "Bodyweight",
  },

  // ── Cardio / Conditioning ──
  {
    name: "Running",
    primaryMuscleGroup: "Cardio",
    category: "CARDIO",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Bodyweight",
  },
  {
    name: "Cycling",
    primaryMuscleGroup: "Cardio",
    category: "CARDIO",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Machine",
  },
  {
    name: "Rowing Machine",
    primaryMuscleGroup: "Back",
    category: "CARDIO",
    force: "PULL",
    mechanic: "COMPOUND",
    equipment: "Machine",
  },
  {
    name: "Jump Rope",
    primaryMuscleGroup: "Cardio",
    category: "CARDIO",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Other",
  },
  {
    name: "Battle Ropes",
    primaryMuscleGroup: "Cardio",
    category: "CARDIO",
    force: "PULL",
    mechanic: "OTHER",
    equipment: "Other",
  },
  {
    name: "Sled Push",
    primaryMuscleGroup: "Quads",
    category: "STRENGTH",
    force: "PUSH",
    mechanic: "COMPOUND",
    equipment: "Other",
  },
  {
    name: "Farmer's Walk",
    primaryMuscleGroup: "Core",
    category: "STRENGTH",
    force: "STATIC",
    mechanic: "COMPOUND",
    equipment: "Dumbbell",
  },
  {
    name: "Burpee",
    primaryMuscleGroup: "Cardio",
    category: "CARDIO",
    force: "OTHER",
    mechanic: "COMPOUND",
    equipment: "Bodyweight",
  },

  // ── Mobility / Stretching ──
  {
    name: "Cat-Cow Stretch",
    primaryMuscleGroup: "Back",
    category: "MOBILITY",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Bodyweight",
  },
  {
    name: "World's Greatest Stretch",
    primaryMuscleGroup: "Full Body",
    category: "MOBILITY",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Bodyweight",
  },
  {
    name: "Hip Flexor Stretch",
    primaryMuscleGroup: "Hip Flexors",
    category: "MOBILITY",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Bodyweight",
  },
  {
    name: "Shoulder Dislocates",
    primaryMuscleGroup: "Shoulders",
    category: "MOBILITY",
    force: "OTHER",
    mechanic: "OTHER",
    equipment: "Band",
  },
];

/**
 * Helper muscles per public exercise (½ credit in analytics muscle balance).
 * Keep in sync with prisma/migrations/20261007121000_public_exercise_secondary_muscles.
 */
const SECONDARY_MUSCLES: Record<string, string[]> = {
  "Bench Press": ["Triceps", "Shoulders"],
  "Incline Bench Press": ["Shoulders", "Triceps"],
  "Decline Bench Press": ["Triceps", "Shoulders"],
  "Dumbbell Bench Press": ["Triceps", "Shoulders"],
  "Incline Dumbbell Press": ["Shoulders", "Triceps"],
  "Dumbbell Fly": ["Shoulders"],
  "Cable Fly": ["Shoulders"],
  "Push-ups": ["Triceps", "Shoulders", "Core"],
  "Chest Dip": ["Triceps", "Shoulders"],
  Deadlift: ["Hamstrings", "Glutes", "Quads", "Core"],
  "Barbell Row": ["Biceps", "Shoulders"],
  "Pendlay Row": ["Biceps", "Shoulders"],
  "T-Bar Row": ["Biceps", "Shoulders"],
  "Seated Cable Row": ["Biceps", "Shoulders"],
  "Lat Pulldown": ["Biceps"],
  "Pull-ups": ["Biceps"],
  "Chin-ups": ["Biceps"],
  "Dumbbell Row": ["Biceps", "Shoulders"],
  "Face Pull": ["Shoulders"],
  "Overhead Press": ["Triceps", "Core"],
  "Seated Dumbbell Press": ["Triceps"],
  "Arnold Press": ["Triceps"],
  "Reverse Fly": ["Back"],
  "Face Pull (Shoulders)": ["Back"],
  Shrug: ["Back"],
  "Upright Row": ["Biceps"],
  "Pike Push-ups": ["Triceps"],
  "Bodyweight Squat": ["Glutes", "Hamstrings"],
  "Bodyweight Lunge": ["Glutes", "Hamstrings"],
  "Inverted Row": ["Biceps", "Shoulders"],
  Squat: ["Glutes", "Hamstrings", "Core"],
  "Front Squat": ["Glutes", "Core"],
  "Goblet Squat": ["Glutes", "Core"],
  "Bulgarian Split Squat": ["Glutes", "Hamstrings"],
  "Leg Press": ["Glutes", "Hamstrings"],
  "Hack Squat": ["Glutes"],
  Lunge: ["Glutes", "Hamstrings"],
  "Walking Lunge": ["Glutes", "Hamstrings"],
  "Box Jump": ["Glutes", "Calves"],
  "Sled Push": ["Glutes", "Calves"],
  "Romanian Deadlift": ["Glutes", "Back"],
  "Stiff-Leg Deadlift": ["Glutes", "Back"],
  "Good Morning": ["Glutes", "Back"],
  "Hip Thrust": ["Hamstrings"],
  "Glute Bridge": ["Hamstrings"],
  "Cable Kickback": ["Hamstrings"],
  "Hammer Curl": ["Forearms"],
  "Chin-up (Biceps)": ["Back"],
  "Close-Grip Bench Press": ["Chest", "Shoulders"],
  "Tricep Dip": ["Chest", "Shoulders"],
  "Diamond Push-ups": ["Chest", "Shoulders"],
  "Hanging Leg Raise": ["Hip Flexors"],
  "Ab Wheel Rollout": ["Shoulders"],
  "Farmer's Walk": ["Forearms", "Back"],
  "Rowing Machine": ["Biceps", "Quads", "Hamstrings"],
  Burpee: ["Chest", "Quads"],
};

async function main() {
  console.log("🏋️  Seeding public exercise library...\n");

  // Delete existing public exercises to avoid duplicates
  const deleted = await db.exercise.deleteMany({
    where: { isPublic: true, userId: null },
  });
  if (deleted.count > 0) {
    console.log(`   Removed ${deleted.count} existing public exercises`);
  }

  // Insert all exercises in bulk
  await db.exercise.createMany({
    data: exercises.map((ex) => ({
      ...ex,
      isPublic: true,
      userId: null,
      secondaryMuscles: SECONDARY_MUSCLES[ex.name] ?? [],
      equipment: ex.equipment ?? null,
      demoKey: LIBRARY_DEMO_KEYS[ex.name] ?? null,
    })),
  });

  console.log(`   ✅ ${exercises.length} public exercises created`);
  console.log(
    `\n📊 Groups: ${new Set(exercises.map((e) => e.primaryMuscleGroup)).size} muscle groups`,
  );
  console.log(
    `   Categories: ${[...new Set(exercises.map((e) => e.category))].join(", ")}`,
  );
}

main()
  .catch((e) => {
    console.error("❌ Seeding failed:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
