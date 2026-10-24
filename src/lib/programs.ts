/**
 * Ready-made training programs. They live in code (reviewed like any other
 * change) rather than in the database: "Use this program" copies them into
 * ordinary templates the user owns, so a later edit here never changes
 * anyone's workouts, and there is nothing for users to tamper with.
 *
 * The programs themselves are in program-data.ts; this file has their types,
 * labels and the helpers that read them.
 *
 * Targets use RPE rather than % of max: a new user has no 1RM history yet,
 * and "leave 2 reps in the tank" works from the very first session. Main
 * lifts carry the RPE target; accessories are left to the rep range.
 */

import { PROGRAMS } from "@/lib/program-data";

export const WEEK = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;
export type Weekday = (typeof WEEK)[number];

export type ProgramLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type ProgramGoal = "STRENGTH" | "MUSCLE" | "FAT_LOSS" | "GENERAL";
export type ProgramEquipment = "GYM" | "MACHINES" | "DUMBBELLS" | "BODYWEIGHT";

export const LEVEL_LABELS: Record<ProgramLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};
export const GOAL_LABELS: Record<ProgramGoal, string> = {
  STRENGTH: "Strength",
  MUSCLE: "Muscle",
  FAT_LOSS: "Fat loss",
  GENERAL: "General fitness",
};
export const EQUIPMENT_LABELS: Record<ProgramEquipment, string> = {
  GYM: "Full gym",
  MACHINES: "Machines & cables",
  DUMBBELLS: "Dumbbells only",
  BODYWEIGHT: "No equipment",
};

export interface ProgramExercise {
  /** Exact name in the public exercise library. */
  name: string;
  sets: number;
  reps: [min: number, max: number];
  rpe?: number;
  notes?: string;
}

export interface ProgramWorkout {
  /** The template name the user gets. */
  name: string;
  /** One word for the week strip ("Push", "A"). */
  short: string;
  exercises: ProgramExercise[];
}

export interface Program {
  slug: string;
  name: string;
  summary: string;
  /** Who it's for and how to progress. */
  about: string;
  level: ProgramLevel;
  goal: ProgramGoal;
  equipment: ProgramEquipment;
  workouts: ProgramWorkout[];
  /** Weekday → index into `workouts`. Days not listed are rest days. */
  schedule: Partial<Record<Weekday, number>>;
  /** Short rests (about 45 s) between sets, circuit style. */
  circuit?: boolean;
}

export { PROGRAMS };

export function findProgram(slug: string): Program | undefined {
  return PROGRAMS.find((program) => program.slug === slug);
}

export function daysPerWeek(program: Program): number {
  return Object.keys(program.schedule).length;
}

// ── Size and time, for the filters and the cards ──

const WORK_SECONDS = 40;
const SETUP_SECONDS = 60; // per exercise: walk over, load, adjust
const WARMUP_SECONDS = 5 * 60;

/** Rest after a set: heavy sets need longer; circuits keep it short. */
export function restSeconds(repsMax: number, circuit = false): number {
  if (circuit) return 45;
  if (repsMax <= 6) return 180;
  if (repsMax <= 10) return 120;
  return 75;
}

/** Rough length of one workout in minutes, to the nearest 5. */
export function workoutMinutes(workout: ProgramWorkout, circuit = false) {
  const seconds = workout.exercises.reduce(
    (sum, e) =>
      sum +
      SETUP_SECONDS +
      e.sets * (WORK_SECONDS + restSeconds(e.reps[1], circuit)),
    WARMUP_SECONDS,
  );
  return Math.max(5, Math.round(seconds / 300) * 5);
}

/** Typical workout length for the program (average of its workouts). */
export function programMinutes(program: Program): number {
  const each = program.workouts.map((w) => workoutMinutes(w, program.circuit));
  return Math.round(each.reduce((a, b) => a + b, 0) / each.length / 5) * 5;
}

/** Fewest and most exercises in any one of the program's workouts. */
export function exercisesPerWorkout(program: Program): [number, number] {
  const counts = program.workouts.map((w) => w.exercises.length);
  return [Math.min(...counts), Math.max(...counts)];
}

/** "8–9 exercises" / "5 exercises" */
export function formatExerciseRange([min, max]: [number, number]): string {
  return `${min === max ? min : `${min}–${max}`} exercises`;
}

export interface Bucket {
  value: string;
  label: string;
}

export const SIZE_BUCKETS: Bucket[] = [
  { value: "small", label: "Up to 4" },
  { value: "medium", label: "5–6" },
  { value: "large", label: "7+" },
];

/** Bucket by the average workout, rounded. */
export function sizeBucket(program: Program): string {
  const counts = program.workouts.map((w) => w.exercises.length);
  const average = Math.round(counts.reduce((a, b) => a + b, 0) / counts.length);
  return average <= 4 ? "small" : average <= 6 ? "medium" : "large";
}

export const TIME_BUCKETS: Bucket[] = [
  { value: "30", label: "Up to 30 min" },
  { value: "45", label: "30–45 min" },
  { value: "60", label: "45–60 min" },
  { value: "60+", label: "Over 60 min" },
];

export function timeBucket(program: Program): string {
  const minutes = programMinutes(program);
  return minutes <= 30
    ? "30"
    : minutes <= 45
      ? "45"
      : minutes <= 60
        ? "60"
        : "60+";
}

/** Every exercise name used by any program, A–Z (the "never include" list). */
export function allProgramExerciseNames(): string[] {
  return [...new Set(PROGRAMS.flatMap(programExerciseNames))].sort((a, b) =>
    a.localeCompare(b),
  );
}

/** The program's exercises that are on the user's never-include list. */
export function excludedIn(program: Program, excluded: Set<string>): string[] {
  return programExerciseNames(program).filter((name) => excluded.has(name));
}

/** Every distinct library exercise the program uses. */
export function programExerciseNames(program: Program): string[] {
  return [
    ...new Set(program.workouts.flatMap((w) => w.exercises.map((e) => e.name))),
  ];
}

/** "4 × 6–8 @ RPE 8" */
export function formatPrescription(exercise: {
  sets: number | null;
  reps: [number | null, number | null];
  rpe?: number | null;
  percent1RM?: number | null;
}): string {
  const [min, max] = exercise.reps;
  const reps =
    min != null && max != null && min !== max
      ? `${min}–${max}`
      : String(min ?? max ?? "—");
  let text = `${exercise.sets ?? "—"} × ${reps}`;
  if (exercise.rpe != null) text += ` @ RPE ${exercise.rpe}`;
  if (exercise.percent1RM != null) text += ` · ${exercise.percent1RM}% of max`;
  return text;
}

/** Template create rows for one workout, given library ids by name. */
export function programTemplateRows(
  workout: ProgramWorkout,
  exerciseIds: Map<string, string>,
) {
  return workout.exercises.map((exercise, index) => {
    const exerciseId = exerciseIds.get(exercise.name);
    if (!exerciseId) throw new Error(`Unknown exercise "${exercise.name}"`);
    return {
      exerciseId,
      order: index + 1,
      targetSets: exercise.sets,
      targetRepsMin: exercise.reps[0],
      targetRepsMax: exercise.reps[1],
      targetRpe: exercise.rpe ?? null,
      notes: exercise.notes ?? null,
    };
  });
}

/** All seven routine days; `templateIds` is parallel to `program.workouts`. */
export function programRoutineDays(program: Program, templateIds: string[]) {
  return WEEK.map((dayOfWeek, order) => {
    const workout = program.schedule[dayOfWeek];
    return {
      dayOfWeek,
      order,
      isRestDay: workout === undefined,
      templateId: workout === undefined ? null : templateIds[workout],
    };
  });
}

/**
 * `name`, or `name (2)`, `name (3)`… — whichever isn't taken yet
 * (case-insensitive). Records the result in `taken`, so several calls in a
 * row never hand out the same name twice.
 */
export function uniqueName(name: string, taken: Set<string>): string {
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) {
    candidate = `${name} (${n})`;
  }
  taken.add(candidate.toLowerCase());
  return candidate;
}

/** A weekly routine reduced to what decides whether it IS a program. */
export interface RoutineShape {
  days: Array<{
    dayOfWeek: string;
    isRestDay: boolean;
    exercises: Array<{
      name: string;
      isPublic: boolean;
      sets: number | null;
      repsMin: number | null;
      repsMax: number | null;
      rpe: number | null;
      percent1RM: number | null;
    }> | null;
  }>;
}

/**
 * The program this routine is an unchanged copy of, if any: the same library
 * exercises with the same sets, reps and RPE, on the same weekdays. Template
 * names, notes and the summary day don't matter. One swapped exercise or
 * moved day and it's the user's own routine.
 */
export function matchProgram(routine: RoutineShape): Program | null {
  return (
    PROGRAMS.find((program) =>
      WEEK.every((weekday) => {
        const day = routine.days.find((d) => d.dayOfWeek === weekday);
        const index = program.schedule[weekday];
        if (index === undefined) {
          return !day || day.isRestDay || !day.exercises;
        }
        const planned = program.workouts[index].exercises;
        const actual = day?.isRestDay ? null : day?.exercises;
        return (
          !!actual &&
          actual.length === planned.length &&
          actual.every((e, i) => {
            const p = planned[i];
            return (
              e.isPublic &&
              e.name === p.name &&
              e.sets === p.sets &&
              e.repsMin === p.reps[0] &&
              e.repsMax === p.reps[1] &&
              e.rpe === (p.rpe ?? null) &&
              e.percent1RM === null
            );
          })
        );
      }),
    ) ?? null
  );
}
