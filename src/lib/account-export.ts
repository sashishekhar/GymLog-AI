import { db } from "@/lib/db";
import { toNumber } from "@/lib/training";

/**
 * "Download your data": one CSV file per area, built from the user's rows.
 * Plain CSV so it opens in Excel, Numbers or Google Sheets. Times are UTC
 * (ISO 8601) so they sort correctly and never shift with a time zone.
 */

type Cell = string | number | boolean | Date | null | undefined;

/** Characters that make a spreadsheet treat a text cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One CSV cell. Text that starts like a formula gets a leading apostrophe,
 * so opening the file can't run a "formula" typed into a note or a name
 * (CSV injection). Numbers are written as numbers — a negative weight stays
 * a number.
 */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number")
    return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  let text = value;
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A whole file. The BOM makes Excel read it as UTF-8 (accents, ₹, etc.). */
export function toCsv(header: string[], rows: Cell[][]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** Decimal column → number, keeping "not set" empty. */
const dec = (value: unknown) =>
  value === null || value === undefined ? null : toNumber(value);
const round = (value: number, places = 1) =>
  Math.round(value * 10 ** places) / 10 ** places;

interface ExportFile {
  label: string;
  description: string;
  group: "Training" | "Nutrition" | "Body" | "Other";
  header: string[];
  rows: (userId: string) => Promise<Cell[][]>;
}

export const EXPORT_FILES = {
  sets: {
    label: "Logged sets",
    description: "Every set: workout, exercise, weight, reps, RPE.",
    group: "Training",
    header: [
      "workout_started_at",
      "workout",
      "workout_status",
      "exercise",
      "set",
      "weight_kg",
      "reps",
      "rpe",
      "warmup",
      "to_failure",
      "duration_seconds",
      "distance_m",
      "notes",
      "logged_at",
    ],
    rows: async (userId) => {
      const sessions = await db.workoutSession.findMany({
        where: { userId },
        orderBy: { startedAt: "asc" },
        select: {
          name: true,
          status: true,
          startedAt: true,
          workoutExercises: {
            orderBy: { order: "asc" },
            select: {
              exercise: { select: { name: true } },
              sets: { orderBy: { order: "asc" } },
            },
          },
        },
      });
      return sessions.flatMap((s) =>
        s.workoutExercises.flatMap((we) =>
          we.sets.map((set) => [
            s.startedAt,
            s.name,
            s.status,
            we.exercise.name,
            set.order,
            dec(set.weightKg),
            set.reps,
            dec(set.rpe),
            set.isWarmup,
            set.isFailure,
            set.durationSeconds,
            dec(set.distanceMeters),
            set.notes,
            set.completedAt,
          ]),
        ),
      );
    },
  },
  workouts: {
    label: "Workouts",
    description: "Each workout's date, length, status and notes.",
    group: "Training",
    header: [
      "started_at",
      "completed_at",
      "workout",
      "status",
      "duration_minutes",
      "exercises",
      "sets",
      "notes",
    ],
    rows: async (userId) => {
      const sessions = await db.workoutSession.findMany({
        where: { userId },
        orderBy: { startedAt: "asc" },
        select: {
          name: true,
          status: true,
          startedAt: true,
          completedAt: true,
          durationSeconds: true,
          notes: true,
          workoutExercises: { select: { _count: { select: { sets: true } } } },
        },
      });
      return sessions.map((s) => [
        s.startedAt,
        s.completedAt,
        s.name,
        s.status,
        s.durationSeconds === null ? null : round(s.durationSeconds / 60),
        s.workoutExercises.length,
        s.workoutExercises.reduce((n, we) => n + we._count.sets, 0),
        s.notes,
      ]);
    },
  },
  templates: {
    label: "Templates",
    description: "Your workout templates and their targets.",
    group: "Training",
    header: [
      "template",
      "archived",
      "position",
      "exercise",
      "target_sets",
      "reps_min",
      "reps_max",
      "weight_kg",
      "rpe",
      "percent_1rm",
      "notes",
    ],
    rows: async (userId) => {
      const templates = await db.workoutTemplate.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          name: true,
          isArchived: true,
          templateExercises: {
            orderBy: { order: "asc" },
            include: { exercise: { select: { name: true } } },
          },
        },
      });
      return templates.flatMap((t) =>
        t.templateExercises.map((te) => [
          t.name,
          t.isArchived,
          te.order,
          te.exercise.name,
          te.targetSets,
          te.targetRepsMin,
          te.targetRepsMax,
          dec(te.targetWeightKg),
          dec(te.targetRpe),
          te.targetPercent1RM,
          te.notes,
        ]),
      );
    },
  },
  routines: {
    label: "Weekly routines",
    description: "Which template is on which day.",
    group: "Training",
    header: ["routine", "active", "day", "workout"],
    rows: async (userId) => {
      const routines = await db.weeklyRoutine.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: {
          name: true,
          isActive: true,
          days: {
            orderBy: { order: "asc" },
            select: {
              dayOfWeek: true,
              isRestDay: true,
              workoutTemplate: { select: { name: true } },
            },
          },
        },
      });
      return routines.flatMap((r) =>
        r.days.map((d) => [
          r.name,
          r.isActive,
          d.dayOfWeek,
          d.isRestDay ? "Rest" : (d.workoutTemplate?.name ?? ""),
        ]),
      );
    },
  },
  exercises: {
    label: "Custom exercises",
    description: "Exercises you created, with your form cues.",
    group: "Training",
    header: [
      "exercise",
      "category",
      "primary_muscle",
      "secondary_muscles",
      "equipment",
      "instructions",
      "video_url",
    ],
    rows: async (userId) => {
      const exercises = await db.exercise.findMany({
        where: { userId },
        orderBy: { name: "asc" },
      });
      return exercises.map((e) => [
        e.name,
        e.category,
        e.primaryMuscleGroup,
        e.secondaryMuscles.join("; "),
        e.equipment,
        e.instructions,
        e.videoUrl,
      ]);
    },
  },
  "form-cues": {
    label: "Form cues",
    description: "Cues and videos you pinned to exercises.",
    group: "Training",
    header: ["exercise", "cue", "video_url", "updated_at"],
    rows: async (userId) => {
      const notes = await db.exerciseNote.findMany({
        where: { userId },
        include: { exercise: { select: { name: true } } },
        orderBy: { updatedAt: "asc" },
      });
      return notes.map((n) => [
        n.exercise.name,
        n.cue,
        n.videoUrl,
        n.updatedAt,
      ]);
    },
  },
  meals: {
    label: "Meals",
    description: "Every food you logged, with calories and macros.",
    group: "Nutrition",
    header: [
      "eaten_at",
      "meal",
      "food",
      "your_label",
      "grams",
      "calories",
      "protein_g",
      "carbs_g",
      "fat_g",
      "meal_notes",
    ],
    rows: async (userId) => {
      const meals = await db.meal.findMany({
        where: { userId },
        orderBy: { eatenAt: "asc" },
        include: { items: { include: { food: true } } },
      });
      return meals.flatMap((m) =>
        m.items.map((item) => {
          // Same maths as the app: the food's per-serving numbers × quantity.
          const qty = toNumber(item.quantity);
          return [
            m.eatenAt,
            m.type,
            item.food.name,
            item.label,
            dec(item.grams),
            round(toNumber(item.food.calories) * qty),
            round(toNumber(item.food.proteinGrams) * qty),
            round(toNumber(item.food.carbGrams) * qty),
            round(toNumber(item.food.fatGrams) * qty),
            m.notes,
          ];
        }),
      );
    },
  },
  "saved-meals": {
    label: "Saved meals",
    description: "Meals you saved to log again in one tap.",
    group: "Nutrition",
    header: ["name", "description", "times_used", "items_json"],
    rows: async (userId) => {
      const saved = await db.savedMeal.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      });
      return saved.map((s) => [
        s.name,
        s.description,
        s.timesUsed,
        JSON.stringify(s.items),
      ]);
    },
  },
  "nutrition-profile": {
    label: "Nutrition profile",
    description: "The details your calorie targets come from.",
    group: "Nutrition",
    header: [
      "sex",
      "birth_year",
      "height_cm",
      "weight_kg",
      "activity",
      "goal",
      "updated_at",
    ],
    rows: async (userId) => {
      const p = await db.nutritionProfile.findUnique({ where: { userId } });
      return p
        ? [
            [
              p.sex,
              p.birthYear,
              dec(p.heightCm),
              dec(p.weightKg),
              p.activityLevel,
              p.goal,
              p.updatedAt,
            ],
          ]
        : [];
    },
  },
  weight: {
    label: "Body weight",
    description: "Every weigh-in.",
    group: "Body",
    header: ["logged_at", "weight_kg", "notes"],
    rows: async (userId) => {
      const logs = await db.weightLog.findMany({
        where: { userId },
        orderBy: { loggedAt: "asc" },
      });
      return logs.map((l) => [l.loggedAt, dec(l.weightKg), l.notes]);
    },
  },
  measurements: {
    label: "Body measurements",
    description: "Chest, waist, arms, thighs and shoulders.",
    group: "Body",
    header: [
      "logged_at",
      "chest_cm",
      "waist_cm",
      "arms_cm",
      "thighs_cm",
      "shoulders_cm",
      "notes",
    ],
    rows: async (userId) => {
      const rows = await db.bodyMeasurement.findMany({
        where: { userId },
        orderBy: { loggedAt: "asc" },
      });
      return rows.map((m) => [
        m.loggedAt,
        dec(m.chestCm),
        dec(m.waistCm),
        dec(m.armsCm),
        dec(m.thighsCm),
        dec(m.shouldersCm),
        m.notes,
      ]);
    },
  },
  injuries: {
    label: "Injuries",
    description: "Areas you flagged, and when they cleared.",
    group: "Other",
    header: ["area", "note", "flagged_at", "resolved_at"],
    rows: async (userId) => {
      const injuries = await db.injury.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      });
      return injuries.map((i) => [i.region, i.note, i.createdAt, i.resolvedAt]);
    },
  },
  deloads: {
    label: "Deload weeks",
    description: "Deloads you scheduled.",
    group: "Other",
    header: [
      "start_date",
      "end_date",
      "volume_cut_percent",
      "intensity_cut_percent",
    ],
    rows: async (userId) => {
      const deloads = await db.deload.findMany({
        where: { userId },
        orderBy: { startDate: "asc" },
      });
      return deloads.map((d) => [
        d.startDate,
        d.endDate,
        d.volumeCut,
        d.intensityCut,
      ]);
    },
  },
} satisfies Record<string, ExportFile>;

export type ExportKey = keyof typeof EXPORT_FILES;

export const isExportKey = (value: string): value is ExportKey =>
  Object.prototype.hasOwnProperty.call(EXPORT_FILES, value);

/** "gymlog-sets-2026-12-07.csv" */
export const exportFileName = (key: ExportKey, now = new Date()) =>
  `gymlog-${key}-${now.toISOString().slice(0, 10)}.csv`;

export async function buildExport(key: ExportKey, userId: string) {
  const file: ExportFile = EXPORT_FILES[key];
  return toCsv(file.header, await file.rows(userId));
}
