import { z } from "zod";

import { RPE_VALUES } from "@/lib/training";
import { INJURY_REGIONS } from "@/lib/injuries";
import { DELOAD_INTENSITY_CUTS, DELOAD_VOLUME_CUTS } from "@/lib/deload";

/**
 * Shared request-validation schemas. Everything here is imported by both
 * API routes and (where applicable) client forms, so validation rules can
 * never drift between the two.
 */

// ── Workout sessions ─────────────────────────────────────────────────────────

export const createSessionSchema = z.object({
  templateId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).optional(),
});

export const updateSessionSchema = z.object({
  status: z.enum(["IN_PROGRESS", "PAUSED", "COMPLETED", "CANCELED"]).optional(),
  notes: z.string().trim().optional(),
  durationSeconds: z.number().int().nonnegative().optional(),
});

export const addExerciseSchema = z.object({
  exerciseId: z.string().trim().min(1),
  order: z.number().int().positive().optional(),
  notes: z.string().trim().optional(),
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
  weightKg: z.number().optional(),
  reps: z.number().int().positive().optional(),
  durationSeconds: z.number().int().positive().optional(),
  distanceMeters: z.number().optional(),
  rpe: rpeSchema.optional(),
  isWarmup: z.boolean().optional(),
  isFailure: z.boolean().optional(),
  notes: z.string().trim().optional(),
});

// `.nullable()` on every field so a PATCH can distinguish "absent = leave
// unchanged" from "explicit null = clear the stored value". `0` still means
// zero (e.g. a bodyweight set), it is not treated as "clear".
export const updateSetSchema = z.object({
  weightKg: z.number().nullable().optional(),
  reps: z.number().int().positive().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
  rpe: rpeSchema.nullable().optional(),
});

// ── Workout templates ────────────────────────────────────────────────────────

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Template name is required"),
  description: z.string().trim().optional(),
  exercises: z
    .array(
      z.object({
        exerciseId: z.string().trim().min(1),
        // Accepted for backward compatibility only: both POST and PUT renumber
        // by array index (index + 1), so a client-supplied order — including
        // 0, which the pre-P5 seed stored — is ignored. `.min(0)` (not
        // `.positive()`) deliberately tolerates that legacy 0-based data.
        order: z.number().int().min(0).optional(),
        targetSets: z.number().int().positive().optional(),
        targetRepsMin: z.number().int().positive().optional(),
        targetRepsMax: z.number().int().positive().optional(),
        /** Planned effort per working set; drives next-set suggestions. */
        targetRpe: rpeSchema.optional(),
        /** Load as a % of recent estimated 1RM, resolved at workout start. */
        targetPercent1RM: z
          .number()
          .int()
          .min(30, "Use 30–100% of 1RM")
          .max(100, "Use 30–100% of 1RM")
          .optional(),
        notes: z.string().trim().optional(),
      }),
    )
    .default([]),
});

// ── Exercises ────────────────────────────────────────────────────────────────

export const exerciseSchema = z.object({
  name: z.string().trim().min(1, "Exercise name is required"),
  primaryMuscleGroup: z
    .string()
    .trim()
    .min(1, "Primary muscle group is required"),
  category: z
    .enum(["STRENGTH", "CARDIO", "MOBILITY", "BODYWEIGHT", "OTHER"])
    .optional(),
  equipment: z.string().trim().optional(),
  instructions: z.string().trim().optional(),
});

const exerciseNameSchema = z
  .string()
  .trim()
  .min(1, "Exercise name is required")
  .max(80, "Keep the name under 80 characters");

/** PATCH /api/exercises/[id] — edit a custom exercise. Every field optional,
 *  but at least one must be present. */
export const updateExerciseSchema = z
  .object({
    name: exerciseNameSchema.optional(),
    primaryMuscleGroup: z.string().trim().min(1).optional(),
    category: z
      .enum(["STRENGTH", "CARDIO", "MOBILITY", "BODYWEIGHT", "OTHER"])
      .optional(),
    equipment: z.string().trim().nullable().optional(),
    instructions: z.string().trim().nullable().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "Nothing to update",
  });

/** POST /api/exercises/[id]/clone — the copy needs its own name. */
export const cloneExerciseSchema = z.object({ name: exerciseNameSchema });

/** PUT /api/exercises/[id]/note — a personal form cue. Empty clears it. */
export const exerciseNoteSchema = z.object({
  cue: z.string().trim().max(280, "Keep the cue under 280 characters"),
});

// ── Nutrition ────────────────────────────────────────────────────────────────

export const foodSchema = z.object({
  name: z.string().trim().min(1, "Food name is required"),
  brand: z.string().trim().optional(),
  servingSize: z.coerce
    .number()
    .positive("Serving size must be greater than zero"),
  servingUnit: z.string().trim().min(1, "Serving unit is required"),
  calories: z.coerce.number().nonnegative("Calories must be zero or greater"),
  proteinGrams: z.coerce
    .number()
    .nonnegative("Protein must be zero or greater"),
  carbGrams: z.coerce.number().nonnegative("Carbs must be zero or greater"),
  fatGrams: z.coerce.number().nonnegative("Fat must be zero or greater"),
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
  eatenAt: z.string().trim().min(1, "Meal time is required"),
  description: mealDescriptionSchema,
  items: mealItemsSchema.optional(),
  /** Logged from a saved "regular meal" — bumps its usage for ordering. */
  savedMealId: z.string().trim().min(1).optional(),
});

/** PATCH /api/nutrition/meals?id= — every field optional. A new description
 *  without items is re-parsed; items replace the meal's items. */
export const updateMealSchema = z.object({
  type: mealTypeSchema.optional(),
  eatenAt: z.string().trim().min(1).optional(),
  description: mealDescriptionSchema.optional(),
  items: mealItemsSchema.optional(),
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

export const createRoutineSchema = z.object({
  name: z.string().trim().min(1, "Routine name is required"),
  startDay: dayOfWeekEnum.optional().default("MONDAY"),
  summaryDay: dayOfWeekEnum.optional().default("SUNDAY"),
  days: z.array(routineDaySchema).min(1),
});

export const updateRoutineSchema = z.object({
  name: z.string().trim().min(1).optional(),
  startDay: dayOfWeekEnum.optional(),
  summaryDay: dayOfWeekEnum.optional(),
  days: z.array(routineDaySchema).optional(),
});

export const activateRoutineSchema = z.object({
  routineId: z.string().trim().min(1),
});

// ── Progress ─────────────────────────────────────────────────────────────────

export const weightLogSchema = z.object({
  weightKg: z.coerce.number().positive("Weight must be greater than zero"),
  loggedAt: z.string().min(1, "Date is required"),
  notes: z.string().optional(),
});

const optionalPositiveNumber = z.preprocess(
  (val) => (val === "" || val === null ? undefined : Number(val)),
  z.number().positive().optional(),
);

export const bodyMeasurementSchema = z
  .object({
    chestCm: optionalPositiveNumber,
    waistCm: optionalPositiveNumber,
    armsCm: optionalPositiveNumber,
    thighsCm: optionalPositiveNumber,
    shouldersCm: optionalPositiveNumber,
    loggedAt: z.string().min(1, "Date is required"),
    notes: z.string().optional(),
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

// ── Suggestion box (temporary customer feedback) ──────────────────────────────
// Used by both the POST /api/suggestions route and the client panel so the
// rules stay in sync. Types mirror the SuggestionType Prisma enum.

export const suggestionTypeSchema = z.enum([
  "FEEDBACK",
  "COMPLAINT",
  "BUG",
  "FEATURE",
]);

export const suggestionSchema = z.object({
  type: suggestionTypeSchema.default("FEEDBACK"),
  message: z
    .string()
    .trim()
    .min(3, "Please write at least a few words.")
    .max(2000, "Message is too long (2000 characters max)."),
  page: z.string().trim().max(255).optional(),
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
