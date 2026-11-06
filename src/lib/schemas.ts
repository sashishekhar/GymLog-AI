import { z } from "zod";
import { birthYearRange } from "@/lib/nutrition/targets";

import { RPE_VALUES } from "@/lib/training";
import { INJURY_REGIONS } from "@/lib/injuries";
import { canonicalYouTubeUrl, parseYouTubeUrl } from "@/lib/youtube";
import { DELOAD_INTENSITY_CUTS, DELOAD_VOLUME_CUTS } from "@/lib/deload";

/**
 * Shared request-validation schemas. Everything here is imported by both
 * API routes and (where applicable) client forms, so validation rules can
 * never drift between the two.
 */

// ── Shared limits ────────────────────────────────────────────────────────────
// Every number is bounded below its Decimal column's capacity, so absurd input
// is a clear 400 instead of a database overflow (500) or a negative weight
// silently corrupting volume and analytics. Every string has a length cap.

/** Optional free text, trimmed and length-capped. */
const text = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`);
/** A required short name. */
const nameField = (label: string, max = 80) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `Keep it under ${max} characters`);

/** Load on the bar/machine. 0 = bodyweight; negative = assistance (an
 *  assisted pull-up at -20 kg). World records are ~500 kg. */
const setWeightKg = z
  .number()
  .min(-300, "That assistance weight looks wrong")
  .max(1000, "That weight looks wrong");
const setReps = z.number().int().positive().max(1000, "That's a lot of reps");
const setSeconds = z.number().int().positive().max(86_400);
const setMeters = z.number().min(0).max(1_000_000);

/** An ISO date-time string that actually parses. */
export const isoDateTime = z
  .string()
  .trim()
  .min(1, "Date is required")
  .refine((v) => !Number.isNaN(Date.parse(v)), "That isn't a valid date");

// ── Workout sessions ─────────────────────────────────────────────────────────

export const createSessionSchema = z.object({
  templateId: z.string().trim().min(1).optional(),
  name: nameField("Workout name").optional(),
});

export const updateSessionSchema = z.object({
  status: z.enum(["IN_PROGRESS", "PAUSED", "COMPLETED", "CANCELED"]).optional(),
  notes: text(2000).optional(),
  durationSeconds: z.number().int().nonnegative().max(86_400).optional(),
});

export const addExerciseSchema = z.object({
  exerciseId: z.string().trim().min(1),
  /** Ignored: the server assigns position (max + 1). Kept for old clients. */
  order: z.number().int().positive().optional(),
  notes: text(500).optional(),
});

// ── Sets ─────────────────────────────────────────────────────────────────────

/** RPE must be one of the picker's values (6–10 in the listed steps). */
export const rpeSchema = z
  .number()
  .refine((value) => (RPE_VALUES as readonly number[]).includes(value), {
    message: `RPE must be one of ${RPE_VALUES.join(", ")}`,
  });

export const setSchema = z.object({
  // `order` is SERVER-ASSIGNED (the POST route derives _max.order + 1), so a
  // client may send it but never needs to — and must not be trusted to, since
  // a "sets.length + 1" guess collides with @@unique([workoutExerciseId, order])
  // after a delete leaves gaps or two rapid logs race.
  order: z.number().int().positive().optional(),
  weightKg: setWeightKg.optional(),
  reps: setReps.optional(),
  durationSeconds: setSeconds.optional(),
  distanceMeters: setMeters.optional(),
  rpe: rpeSchema.optional(),
  isWarmup: z.boolean().optional(),
  isFailure: z.boolean().optional(),
  notes: text(500).optional(),
  /** Phone-generated id that makes a retried POST idempotent. */
  clientId: z.string().trim().min(8).max(64).optional(),
});

// `.nullable()` on every field so a PATCH can distinguish "absent = leave
// unchanged" from "explicit null = clear the stored value". `0` still means
// zero (e.g. a bodyweight set), it is not treated as "clear".
export const updateSetSchema = z.object({
  weightKg: setWeightKg.nullable().optional(),
  reps: setReps.nullable().optional(),
  notes: text(500).nullable().optional(),
  rpe: rpeSchema.nullable().optional(),
});

// ── Workout templates ────────────────────────────────────────────────────────

export const templateSchema = z.object({
  name: nameField("Template name"),
  description: text(500).optional(),
  exercises: z
    .array(
      z.object({
        exerciseId: z.string().trim().min(1),
        // Accepted for backward compatibility only: both POST and PUT renumber
        // by array index (index + 1), so a client-supplied order — including
        // 0, which the pre-P5 seed stored — is ignored. `.min(0)` (not
        // `.positive()`) deliberately tolerates that legacy 0-based data.
        order: z.number().int().min(0).optional(),
        targetSets: z.number().int().positive().max(20).optional(),
        targetRepsMin: z.number().int().positive().max(100).optional(),
        targetRepsMax: z.number().int().positive().max(100).optional(),
        /** Planned effort per working set; drives next-set suggestions. */
        targetRpe: rpeSchema.optional(),
        /** Load as a % of recent estimated 1RM, resolved at workout start. */
        targetPercent1RM: z
          .number()
          .int()
          .min(30, "Use 30–100% of 1RM")
          .max(100, "Use 30–100% of 1RM")
          .optional(),
        notes: text(500).optional(),
      }),
    )
    .max(30, "A template can have at most 30 exercises")
    .default([]),
});

/** "Use this program": just the workouts, or also make it the active week. */
export const importProgramSchema = z.object({
  setAsRoutine: z.boolean().optional().default(false),
});

/** The Programs page "never include" list (exercise names). */
export const excludedExercisesSchema = z.object({
  names: z.array(z.string().trim().min(1).max(80)).max(200),
});

/** The code in a /share/<code> link (12 base64url characters). */
export const shareCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{12}$/);

// ── Exercises ────────────────────────────────────────────────────────────────

export const exerciseSchema = z.object({
  name: nameField("Exercise name"),
  primaryMuscleGroup: nameField("Primary muscle group", 50),
  category: z
    .enum(["STRENGTH", "CARDIO", "MOBILITY", "BODYWEIGHT", "OTHER"])
    .optional(),
  equipment: text(50).optional(),
  instructions: text(2000).optional(),
});

const exerciseNameSchema = z
  .string()
  .trim()
  .min(1, "Exercise name is required")
  .max(80, "Keep the name under 80 characters");

/** PATCH /api/exercises/[id] — edit a custom exercise. Every field optional,
 *  but at least one must be present. */
/**
 * A YouTube link for the owner's own exercise. Stored in canonical form; ""
 * or null removes it. Only YouTube is accepted — it's the only thing the app
 * will ever put in a video player.
 */
export const youtubeLinkSchema = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .transform((value, ctx) => {
    if (!value) return null;
    const ref = parseYouTubeUrl(value);
    if (!ref) {
      ctx.addIssue({
        code: "custom",
        message: "Paste a YouTube link (youtube.com or youtu.be)",
      });
      return z.NEVER;
    }
    return canonicalYouTubeUrl(ref);
  });

export const updateExerciseSchema = z
  .object({
    name: exerciseNameSchema.optional(),
    videoUrl: youtubeLinkSchema.optional(),
    primaryMuscleGroup: nameField("Primary muscle group", 50).optional(),
    category: z
      .enum(["STRENGTH", "CARDIO", "MOBILITY", "BODYWEIGHT", "OTHER"])
      .optional(),
    equipment: text(50).nullable().optional(),
    instructions: text(2000).nullable().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "Nothing to update",
  });

/** POST /api/exercises/[id]/clone — the copy needs its own name. */
export const cloneExerciseSchema = z.object({ name: exerciseNameSchema });

/**
 * PUT /api/exercises/[id]/note — the user's own notes on an exercise: a form
 * cue and/or their pick of video. Send either or both; "" / null clears one.
 */
export const exerciseNoteSchema = z
  .object({
    cue: z
      .string()
      .trim()
      .max(280, "Keep the cue under 280 characters")
      .optional(),
    videoUrl: youtubeLinkSchema.optional(),
  })
  .refine((data) => data.cue !== undefined || data.videoUrl !== undefined, {
    message: "Nothing to update",
  });

// ── Nutrition ────────────────────────────────────────────────────────────────

export const foodSchema = z.object({
  name: nameField("Food name", 120),
  brand: text(80).optional(),
  servingSize: z.coerce
    .number()
    .positive("Serving size must be greater than zero")
    .max(10_000),
  servingUnit: nameField("Serving unit", 20),
  calories: z.coerce
    .number()
    .nonnegative("Calories must be zero or greater")
    .max(10_000),
  proteinGrams: z.coerce
    .number()
    .nonnegative("Protein must be zero or greater")
    .max(1000),
  carbGrams: z.coerce
    .number()
    .nonnegative("Carbs must be zero or greater")
    .max(1000),
  fatGrams: z.coerce
    .number()
    .nonnegative("Fat must be zero or greater")
    .max(1000),
});

const mealTypeSchema = z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]);

/** Free-text meal description. Short is fine now ("2 roti, dal" is a meal)
 *  because the parser no longer needs prose to guess calories from. */
export const mealDescriptionSchema = z
  .string()
  .trim()
  .min(3, "Describe what you ate")
  .max(1000, "Keep the description under 1000 characters");

/** POST /api/nutrition/meals/parse — read a description into a draft. */
export const parseMealSchema = z.object({ description: mealDescriptionSchema });

/**
 * One reviewed draft line. The server trusts only `grams`, `enabled` and
 * `name` from the client; numbers for curated / USDA / user foods are
 * re-derived from `sourceKey` when saving.
 */
export const mealDraftItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  grams: z.number().min(1).max(3000),
  source: z.enum(["USER", "CURATED", "USDA", "ESTIMATE"]),
  sourceKey: z.string().trim().min(1).max(200),
  per100g: z.object({
    calories: z.number().min(0).max(900),
    protein: z.number().min(0).max(100),
    carbs: z.number().min(0).max(100),
    fat: z.number().min(0).max(100),
  }),
  enabled: z.boolean().optional(),
  hiddenFat: z.boolean().optional(),
});

export const mealItemsSchema = z.array(mealDraftItemSchema).min(1).max(30);

/** POST /api/nutrition/meals. Without `items` the server parses and saves in
 *  one step (quick log); with `items` it saves the reviewed draft. */
export const mealSchema = z.object({
  type: mealTypeSchema,
  eatenAt: isoDateTime,
  description: mealDescriptionSchema,
  items: mealItemsSchema.optional(),
  /** Logged from a saved "regular meal" — bumps its usage for ordering. */
  savedMealId: z.string().trim().min(1).optional(),
});

/** PATCH /api/nutrition/meals?id= — every field optional. A new description
 *  without items is re-parsed; items replace the meal's items. */
export const updateMealSchema = z.object({
  type: mealTypeSchema.optional(),
  eatenAt: isoDateTime.optional(),
  description: mealDescriptionSchema.optional(),
  items: mealItemsSchema.optional(),
});

/** PUT /api/nutrition/targets — what daily targets are worked out from. */
export const nutritionProfileSchema = z.object({
  sex: z.enum(["MALE", "FEMALE"]),
  birthYear: z
    .number()
    .int()
    .refine(
      (year) => {
        const { min, max } = birthYearRange();
        return year >= min && year <= max;
      },
      { message: "Enter a birth year for an age between 13 and 100" },
    ),
  heightCm: z
    .number()
    .min(120, "Height must be at least 120 cm")
    .max(230, "Height must be at most 230 cm"),
  weightKg: z
    .number()
    .min(30, "Weight must be at least 30 kg")
    .max(300, "Weight must be at most 300 kg"),
  activityLevel: z.enum([
    "SEDENTARY",
    "LIGHT",
    "MODERATE",
    "ACTIVE",
    "VERY_ACTIVE",
  ]),
  goal: z.enum(["CUT", "MAINTAIN", "BULK"]),
});

/** POST /api/nutrition/saved-meals — save a logged meal as a regular one. */
export const savedMealSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give it a name")
    .max(60, "Keep the name under 60 characters"),
  mealId: z.string().trim().min(1),
});

// ── Weekly routines ──────────────────────────────────────────────────────────

export const dayOfWeekEnum = z.enum([
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);

export const routineDaySchema = z.object({
  dayOfWeek: dayOfWeekEnum,
  templateId: z.string().trim().min(1).optional().nullable(),
  isRestDay: z.boolean().optional(),
});

/** 1-7 days, each weekday at most once (the DB enforces it too, but as a
 *  vague 409 instead of a clear message). */
const routineDaysSchema = z
  .array(routineDaySchema)
  .min(1)
  .max(7)
  .refine(
    (days) => new Set(days.map((d) => d.dayOfWeek)).size === days.length,
    "Each day of the week can appear only once",
  );

export const createRoutineSchema = z.object({
  name: nameField("Routine name"),
  startDay: dayOfWeekEnum.optional().default("MONDAY"),
  summaryDay: dayOfWeekEnum.optional().default("SUNDAY"),
  days: routineDaysSchema,
});

export const updateRoutineSchema = z.object({
  name: nameField("Routine name").optional(),
  startDay: dayOfWeekEnum.optional(),
  summaryDay: dayOfWeekEnum.optional(),
  days: routineDaysSchema.optional(),
});

export const activateRoutineSchema = z.object({
  routineId: z.string().trim().min(1),
});

// ── Progress ─────────────────────────────────────────────────────────────────

export const weightLogSchema = z.object({
  weightKg: z.coerce
    .number()
    .min(20, "Weight must be at least 20 kg")
    .max(400, "That weight looks wrong"),
  loggedAt: isoDateTime,
  notes: text(500).optional(),
});

const optionalPositiveNumber = z.preprocess(
  (val) => (val === "" || val === null ? undefined : Number(val)),
  z.number().positive().max(300, "That measurement looks wrong").optional(),
);

export const bodyMeasurementSchema = z
  .object({
    chestCm: optionalPositiveNumber,
    waistCm: optionalPositiveNumber,
    armsCm: optionalPositiveNumber,
    thighsCm: optionalPositiveNumber,
    shouldersCm: optionalPositiveNumber,
    loggedAt: isoDateTime,
    notes: text(500).optional(),
  })
  .superRefine((data, ctx) => {
    const hasAnyMeasurement =
      data.chestCm !== undefined ||
      data.waistCm !== undefined ||
      data.armsCm !== undefined ||
      data.thighsCm !== undefined ||
      data.shouldersCm !== undefined;

    if (!hasAnyMeasurement) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one measurement must be provided",
        path: ["chestCm"],
      });
    }
  });

// ── Training adjustments ─────────────────────────────────────────────────────

/** POST /api/injuries — flag a body area to protect. */
export const injurySchema = z.object({
  region: z.enum(INJURY_REGIONS),
  note: z.string().trim().max(200).optional(),
});

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date");

const oneOf = (values: readonly number[], label: string) =>
  z.number().refine((v) => values.includes(v), {
    message: `${label} must be one of ${values.join(", ")}%`,
  });

/** POST /api/deloads — schedule a deload of 1 or 2 weeks. */
export const deloadSchema = z.object({
  startDate: dateKeySchema,
  weeks: z.union([z.literal(1), z.literal(2)]),
  volumeCut: oneOf(DELOAD_VOLUME_CUTS, "Volume cut"),
  intensityCut: oneOf(DELOAD_INTENSITY_CUTS, "Weight cut"),
});
