/**
 * Builds the exercise demo media from free-exercise-db (public domain,
 * Unlicense: https://github.com/yuhonas/free-exercise-db).
 *
 * For every demo key in LIBRARY_DEMO_KEYS it downloads the dataset's start
 * and end photos, converts them to phone-sized WebP (plus a small square
 * thumbnail), and writes the step-by-step instructions to
 * src/lib/exercise-demo-steps.ts. Re-run after changing a mapping, and bump
 * DEMO_MEDIA_VERSION when photos change so cached copies are replaced.
 *
 * Usage: npx tsx --tsconfig tsconfig.json scripts/import-exercise-media.ts
 */

import { mkdir, writeFile, readFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

import {
  DEMO_MEDIA_VERSION,
  DEMOS_WITHOUT_PHOTOS,
  LIBRARY_DEMO_KEYS,
} from "@/lib/exercise-demos";

const DATASET =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main";

/** Demo key → the free-exercise-db exercise whose photos and steps it uses. */
const SOURCES: Record<string, string> = {
  "bench-press": "Barbell Bench Press - Medium Grip",
  "incline-bench-press": "Barbell Incline Bench Press - Medium Grip",
  "decline-bench-press": "Decline Barbell Bench Press",
  "dumbbell-bench-press": "Dumbbell Bench Press",
  "incline-dumbbell-press": "Incline Dumbbell Press",
  "dumbbell-fly": "Dumbbell Flyes",
  "cable-fly": "Cable Crossover",
  "push-ups": "Pushups",
  "pec-deck": "Butterfly",
  "chest-dip": "Dips - Chest Version",
  deadlift: "Barbell Deadlift",
  "barbell-row": "Bent Over Barbell Row",
  "t-bar-row": "T-Bar Row with Handle",
  "seated-cable-row": "Seated Cable Rows",
  "lat-pulldown": "Wide-Grip Lat Pulldown",
  "pull-ups": "Pullups",
  "chin-ups": "Chin-Up",
  "dumbbell-row": "One-Arm Dumbbell Row",
  "face-pull": "Face Pull",
  "inverted-row": "Inverted Row",
  "overhead-press": "Standing Military Press",
  "seated-dumbbell-press": "Seated Dumbbell Press",
  "arnold-press": "Arnold Dumbbell Press",
  "lateral-raise": "Side Lateral Raise",
  "front-raise": "Front Dumbbell Raise",
  "reverse-fly": "Reverse Flyes",
  shrug: "Barbell Shrug",
  "upright-row": "Upright Barbell Row",
  squat: "Barbell Squat",
  "front-squat": "Front Barbell Squat",
  "goblet-squat": "Goblet Squat",
  "bodyweight-squat": "Bodyweight Squat",
  "bulgarian-split-squat": "Split Squat with Dumbbells",
  "leg-press": "Leg Press",
  "hack-squat": "Hack Squat",
  "leg-extension": "Leg Extensions",
  lunge: "Dumbbell Lunges",
  "walking-lunge": "Bodyweight Walking Lunge",
  "box-jump": "Front Box Jump",
  "romanian-deadlift": "Romanian Deadlift",
  "stiff-leg-deadlift": "Stiff-Legged Barbell Deadlift",
  "leg-curl": "Lying Leg Curls",
  "nordic-curl": "Natural Glute Ham Raise",
  "hip-thrust": "Barbell Hip Thrust",
  "glute-bridge": "Butt Lift (Bridge)",
  "cable-kickback": "One-Legged Cable Kickback",
  "good-morning": "Good Morning",
  "standing-calf-raise": "Standing Calf Raises",
  "seated-calf-raise": "Seated Calf Raise",
  "donkey-calf-raise": "Donkey Calf Raises",
  "barbell-curl": "Barbell Curl",
  "dumbbell-curl": "Dumbbell Bicep Curl",
  "hammer-curl": "Hammer Curls",
  "preacher-curl": "Preacher Curl",
  "cable-curl": "Standing Biceps Cable Curl",
  "concentration-curl": "Concentration Curls",
  "incline-dumbbell-curl": "Incline Dumbbell Curl",
  "tricep-pushdown": "Triceps Pushdown",
  "overhead-tricep-extension": "Standing Dumbbell Triceps Extension",
  "skull-crushers": "EZ-Bar Skullcrusher",
  "close-grip-bench-press": "Close-Grip Barbell Bench Press",
  "tricep-dip": "Dips - Triceps Version",
  "french-press": "Standing Overhead Barbell Triceps Extension",
  "pushdown-v-bar": "Triceps Pushdown - V-Bar Attachment",
  "diamond-push-ups": "Push-Ups - Close Triceps Position",
  plank: "Plank",
  "cable-crunch": "Cable Crunch",
  "hanging-leg-raise": "Hanging Leg Raise",
  "russian-twist": "Russian Twist",
  "ab-wheel-rollout": "Ab Roller",
  "pallof-press": "Pallof Press",
  "leg-raise": "Flat Bench Lying Leg Raise",
  "sit-up": "Sit-Up",
  crunch: "Crunches",
  "dead-bug": "Dead Bug",
  running: "Running, Treadmill",
  cycling: "Bicycling, Stationary",
  "rowing-machine": "Rowing, Stationary",
  "jump-rope": "Rope Jumping",
  "battle-ropes": "Battling Ropes",
  "sled-push": "Sled Push",
  "farmers-walk": "Farmer's Walk",
  "cat-cow-stretch": "Cat Stretch",
  "worlds-greatest-stretch": "World's Greatest Stretch",
  "hip-flexor-stretch": "Kneeling Hip Flexor",
};

interface DatasetExercise {
  name: string;
  images: string[];
  instructions: string[];
}

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "exercise-media", DEMO_MEDIA_VERSION);
const STEPS_FILE = path.join(ROOT, "src", "lib", "exercise-demo-steps.ts");
// Downloads are untrusted input: they go to their own temp folder and are
// only parsed as JSON or decoded as images, never executed.
const CACHE_DIR = path.join(tmpdir(), "gymlog-free-exercise-db");

async function cached(url: string, file: string): Promise<Buffer> {
  const target = path.join(CACHE_DIR, file);
  try {
    await access(target);
    return readFile(target);
  } catch {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
    return bytes;
  }
}

async function main() {
  const keys = [...new Set(Object.values(LIBRARY_DEMO_KEYS))].filter(
    (key) => !DEMOS_WITHOUT_PHOTOS.has(key),
  );
  const unmapped = keys.filter((key) => !SOURCES[key]);
  if (unmapped.length) throw new Error(`No source for: ${unmapped.join(", ")}`);

  const dataset = JSON.parse(
    (await cached(`${DATASET}/dist/exercises.json`, "exercises.json")).toString(
      "utf8",
    ),
  ) as DatasetExercise[];
  const byName = new Map(dataset.map((e) => [e.name, e]));

  await mkdir(OUT_DIR, { recursive: true });
  const steps: Record<string, string[]> = {};

  for (const key of keys.sort()) {
    const source = byName.get(SOURCES[key]);
    if (!source || source.images.length < 2) {
      throw new Error(
        `"${SOURCES[key]}" (for ${key}) is missing or has <2 photos`,
      );
    }
    for (const frame of [0, 1] as const) {
      const image = await cached(
        `${DATASET}/exercises/${source.images[frame]}`,
        source.images[frame],
      );
      // Landscape and portrait photos both fit a 640px box.
      await sharp(image)
        .resize(640, 640, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 70 })
        .toFile(path.join(OUT_DIR, `${key}-${frame}.webp`));
      if (frame === 0) {
        await sharp(image)
          .resize(160, 160, { fit: "cover", position: "attention" })
          .webp({ quality: 65 })
          .toFile(path.join(OUT_DIR, `${key}-t.webp`));
      }
    }
    steps[key] = source.instructions.map((s) => s.trim()).filter(Boolean);
    process.stdout.write(".");
  }

  const body = Object.entries(steps)
    .map(([key, list]) => `  ${JSON.stringify(key)}: ${JSON.stringify(list)},`)
    .join("\n");
  await writeFile(
    STEPS_FILE,
    `/**
 * Step-by-step instructions for each exercise demo, from free-exercise-db
 * (public domain). Generated by scripts/import-exercise-media.ts — edit the
 * mapping there, not this file. Loaded on demand (dynamic import), so it
 * isn't in every page's bundle.
 */
export const DEMO_STEPS: Record<string, string[]> = {
${body}
};
`,
  );
  console.log(
    `\n${keys.length} demos written to ${path.relative(ROOT, OUT_DIR)}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
