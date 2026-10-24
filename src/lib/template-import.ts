import { randomBytes } from "node:crypto";

import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { AppError, NotFoundError } from "@/lib/api-helpers";
import {
  matchProgram,
  programExerciseNames,
  programRoutineDays,
  programTemplateRows,
  uniqueName,
  type Program,
} from "@/lib/programs";

/**
 * Copying workouts INTO a user's account: from a ready-made program, or from
 * another user's share link (one workout, or a whole weekly routine). All of
 * them create fresh rows the importer owns
 * — nothing ever points back at the source, so the source can be edited,
 * unshared or deleted without touching anyone's copy.
 */

// Several sequential writes on a possibly cold Neon branch; Prisma's 5 s
// default for interactive transactions is too tight.
const TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 };

/** 72 random bits as 12 URL-safe characters. Not guessable, not enumerable. */
export function newShareCode(): string {
  return randomBytes(9).toString("base64url");
}

const takenNames = (rows: Array<{ name: string }>) =>
  new Set(rows.map((row) => row.name.toLowerCase()));

export async function importProgram(
  userId: string,
  program: Program,
  { setAsRoutine }: { setAsRoutine: boolean },
) {
  const names = programExerciseNames(program);
  const library = await db.exercise.findMany({
    where: { isPublic: true, name: { in: names } },
    select: { id: true, name: true },
  });
  const ids = new Map(library.map((exercise) => [exercise.name, exercise.id]));
  const missing = names.filter((name) => !ids.has(name));
  if (missing.length > 0) {
    // The public library and programs.ts drifted apart (a test guards the
    // seed file; this guards a database seeded from an older list).
    console.error(
      "[PROGRAMS] Missing library exercises",
      program.slug,
      missing,
    );
    throw new AppError(
      "This program can't be added right now. Please try again later.",
      503,
      "PROGRAM_UNAVAILABLE",
    );
  }

  const [templates, routines] = await Promise.all([
    db.workoutTemplate.findMany({ where: { userId }, select: { name: true } }),
    setAsRoutine
      ? db.weeklyRoutine.findMany({ where: { userId }, select: { name: true } })
      : Promise.resolve([]),
  ]);
  const takenTemplates = takenNames(templates);

  return db.$transaction(async (tx) => {
    const created: Array<{ id: string; name: string }> = [];
    for (const workout of program.workouts) {
      created.push(
        await tx.workoutTemplate.create({
          data: {
            userId,
            name: uniqueName(workout.name, takenTemplates),
            description: `From the ${program.name} program.`,
            templateExercises: {
              create: programTemplateRows(workout, ids),
            },
          },
          select: { id: true, name: true },
        }),
      );
    }

    let routine: { id: string; name: string } | null = null;
    if (setAsRoutine) {
      await tx.weeklyRoutine.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });
      routine = await tx.weeklyRoutine.create({
        data: {
          userId,
          name: uniqueName(program.name, takenNames(routines)),
          isActive: true,
          startDay: "MONDAY",
          summaryDay: "SUNDAY",
          days: {
            create: programRoutineDays(
              program,
              created.map((template) => template.id),
            ),
          },
        },
        select: { id: true, name: true },
      });
    }

    return { templates: created, routine };
  }, TX_OPTIONS);
}

export const LINK_GONE = "This link doesn't work any more. Ask for a new one.";

/** Everything a share link needs from a template: the plan, plus enough of
 *  each exercise to recreate a custom one in the importer's library. */
const TEMPLATE_SELECT = {
  id: true,
  userId: true,
  name: true,
  description: true,
  templateExercises: {
    orderBy: { order: "asc" as const },
    select: {
      targetSets: true,
      targetRepsMin: true,
      targetRepsMax: true,
      targetRpe: true,
      targetPercent1RM: true,
      notes: true,
      exercise: {
        select: {
          id: true,
          userId: true,
          isPublic: true,
          name: true,
          category: true,
          primaryMuscleGroup: true,
          secondaryMuscles: true,
          equipment: true,
          force: true,
          mechanic: true,
          instructions: true,
          demoKey: true,
          videoUrl: true,
        },
      },
    },
  },
} satisfies Prisma.WorkoutTemplateSelect;

type SourceTemplate = Prisma.WorkoutTemplateGetPayload<{
  select: typeof TEMPLATE_SELECT;
}>;

export const ROUTINE_SELECT = {
  userId: true,
  name: true,
  startDay: true,
  summaryDay: true,
  days: {
    orderBy: { order: "asc" as const },
    select: {
      dayOfWeek: true,
      isRestDay: true,
      workoutTemplate: { select: TEMPLATE_SELECT },
    },
  },
} satisfies Prisma.WeeklyRoutineSelect;

export type SourceRoutine = Prisma.WeeklyRoutineGetPayload<{
  select: typeof ROUTINE_SELECT;
}>;

/** A template as a share preview shows it. Built field by field, so nothing
 *  about the sharer's account (ids, user id) ever reaches the viewer. */
function previewTemplate(template: SourceTemplate, viewerId: string) {
  return {
    name: template.name,
    description: template.description,
    exercises: template.templateExercises.map((item) => ({
      name: item.exercise.name,
      primaryMuscleGroup: item.exercise.primaryMuscleGroup,
      equipment: item.exercise.equipment,
      demoKey: item.exercise.demoKey,
      videoUrl: item.exercise.videoUrl,
      // A custom exercise the viewer doesn't have yet gets copied on import.
      custom: !item.exercise.isPublic && item.exercise.userId !== viewerId,
      targetSets: item.targetSets,
      targetRepsMin: item.targetRepsMin,
      targetRepsMax: item.targetRepsMax,
      targetRpe: item.targetRpe == null ? null : Number(item.targetRpe),
      targetPercent1RM: item.targetPercent1RM,
      notes: item.notes,
    })),
  };
}

/** The read-only view behind a workout share link. */
export async function sharedTemplatePreview(code: string, viewerId: string) {
  const template = await db.workoutTemplate.findUnique({
    where: { shareCode: code },
    select: TEMPLATE_SELECT,
  });
  if (!template) throw new NotFoundError(LINK_GONE);

  return {
    ...previewTemplate(template, viewerId),
    isOwn: template.userId === viewerId,
  };
}

/** Each workout once, in the order the week first uses it. */
function routineWorkouts(routine: SourceRoutine): SourceTemplate[] {
  const seen = new Map<string, SourceTemplate>();
  for (const day of routine.days) {
    if (day.workoutTemplate && !seen.has(day.workoutTemplate.id)) {
      seen.set(day.workoutTemplate.id, day.workoutTemplate);
    }
  }
  return [...seen.values()];
}

/** The built-in program a routine is an unchanged copy of, if any. Its link
 *  then opens that program's page instead of a copy of the user's routine. */
export function routineProgram(routine: SourceRoutine) {
  return matchProgram({
    days: routine.days.map((day) => ({
      dayOfWeek: day.dayOfWeek,
      isRestDay: day.isRestDay,
      exercises:
        day.workoutTemplate?.templateExercises.map((item) => ({
          name: item.exercise.name,
          isPublic: item.exercise.isPublic,
          sets: item.targetSets ?? null,
          repsMin: item.targetRepsMin ?? null,
          repsMax: item.targetRepsMax ?? null,
          rpe: item.targetRpe == null ? null : Number(item.targetRpe),
          percent1RM: item.targetPercent1RM ?? null,
        })) ?? null,
    })),
  });
}

/** For the share page: the program slug to redirect to, if the link is to
 *  an unchanged built-in program. A dead link is left to the page to show. */
export async function sharedRoutineProgramSlug(
  code: string,
): Promise<string | null> {
  const routine = await db.weeklyRoutine.findUnique({
    where: { shareCode: code },
    select: ROUTINE_SELECT,
  });
  return routine ? (routineProgram(routine)?.slug ?? null) : null;
}

/** The read-only view behind a routine share link. */
export async function sharedRoutinePreview(code: string, viewerId: string) {
  const routine = await db.weeklyRoutine.findUnique({
    where: { shareCode: code },
    select: ROUTINE_SELECT,
  });
  if (!routine) throw new NotFoundError(LINK_GONE);

  const workouts = routineWorkouts(routine);
  const index = new Map(workouts.map((w, i) => [w.id, i]));
  return {
    name: routine.name,
    isOwn: routine.userId === viewerId,
    program: routineProgram(routine)?.slug ?? null,
    startDay: routine.startDay,
    summaryDay: routine.summaryDay,
    days: routine.days.map((day) => ({
      dayOfWeek: day.dayOfWeek,
      isRestDay: day.isRestDay,
      workout: day.workoutTemplate
        ? (index.get(day.workoutTemplate.id) ?? null)
        : null,
    })),
    workouts: workouts.map((w) => previewTemplate(w, viewerId)),
  };
}

/**
 * Reads done before the write transaction: which of the sharer's custom
 * exercises the importer already has (same name, their own or public).
 */
async function prepareCopy(userId: string, sources: SourceTemplate[]) {
  const foreign = new Map(
    sources
      .flatMap((t) => t.templateExercises.map((item) => item.exercise))
      .filter((exercise) => !exercise.isPublic && exercise.userId !== userId)
      .map((exercise) => [exercise.id, exercise]),
  );

  const sameName =
    foreign.size === 0
      ? []
      : await db.exercise.findMany({
          where: {
            AND: [
              { OR: [{ userId }, { isPublic: true }] },
              {
                OR: [...foreign.values()].map((exercise) => ({
                  name: { equals: exercise.name, mode: "insensitive" as const },
                })),
              },
            ],
          },
          select: { id: true, name: true },
        });
  const existing = await db.workoutTemplate.findMany({
    where: { userId },
    select: { name: true },
  });

  return {
    foreign,
    mine: new Map(sameName.map((e) => [e.name.toLowerCase(), e.id])),
    takenTemplates: takenNames(existing),
  };
}

/**
 * Creates the importer's copies of `sources`. Public exercises are reused;
 * the sharer's custom ones are matched by name against the importer's
 * library and copied only when missing — a copied template never references
 * another user's private exercise. Planned weights are not copied: they
 * belong to the sharer's strength. Returns source template id → new id.
 */
async function copyTemplates(
  tx: Prisma.TransactionClient,
  userId: string,
  sources: SourceTemplate[],
  { foreign, mine, takenTemplates }: Awaited<ReturnType<typeof prepareCopy>>,
) {
  const resolved = new Map<string, string>();
  let copiedExercises = 0;
  for (const [sourceId, exercise] of foreign) {
    const match = mine.get(exercise.name.toLowerCase());
    if (match) {
      resolved.set(sourceId, match);
      continue;
    }
    const copy = await tx.exercise.create({
      data: {
        userId,
        isPublic: false,
        name: exercise.name,
        category: exercise.category,
        primaryMuscleGroup: exercise.primaryMuscleGroup,
        secondaryMuscles: exercise.secondaryMuscles,
        equipment: exercise.equipment,
        force: exercise.force,
        mechanic: exercise.mechanic,
        instructions: exercise.instructions,
        demoKey: exercise.demoKey,
        videoUrl: exercise.videoUrl,
      },
      select: { id: true },
    });
    mine.set(exercise.name.toLowerCase(), copy.id);
    resolved.set(sourceId, copy.id);
    copiedExercises++;
  }

  const created = new Map<string, { id: string; name: string }>();
  for (const source of sources) {
    created.set(
      source.id,
      await tx.workoutTemplate.create({
        data: {
          userId,
          name: uniqueName(source.name, takenTemplates),
          description: source.description,
          templateExercises: {
            create: source.templateExercises.map((item, index) => ({
              exerciseId: resolved.get(item.exercise.id) ?? item.exercise.id,
              order: index + 1,
              targetSets: item.targetSets,
              targetRepsMin: item.targetRepsMin,
              targetRepsMax: item.targetRepsMax,
              targetRpe: item.targetRpe,
              targetPercent1RM: item.targetPercent1RM,
              notes: item.notes,
            })),
          },
        },
        select: { id: true, name: true },
      }),
    );
  }

  return { created, copiedExercises };
}

/** Copies a shared workout into `userId`'s templates. */
export async function importSharedTemplate(userId: string, code: string) {
  const source = await db.workoutTemplate.findUnique({
    where: { shareCode: code },
    select: TEMPLATE_SELECT,
  });
  if (!source) throw new NotFoundError(LINK_GONE);

  const prep = await prepareCopy(userId, [source]);
  return db.$transaction(async (tx) => {
    const { created, copiedExercises } = await copyTemplates(
      tx,
      userId,
      [source],
      prep,
    );
    return { template: created.get(source.id)!, copiedExercises };
  }, TX_OPTIONS);
}

/**
 * Copies a shared weekly routine: every workout in it (once each, even if it
 * repeats in the week) plus the week itself, pointing at the new copies.
 * `setAsRoutine` makes it the importer's active week; otherwise it's added
 * alongside their current one.
 */
export async function importSharedRoutine(
  userId: string,
  code: string,
  { setAsRoutine }: { setAsRoutine: boolean },
) {
  const source = await db.weeklyRoutine.findUnique({
    where: { shareCode: code },
    select: ROUTINE_SELECT,
  });
  if (!source) throw new NotFoundError(LINK_GONE);

  const workouts = routineWorkouts(source);
  const [prep, routines] = await Promise.all([
    prepareCopy(userId, workouts),
    db.weeklyRoutine.findMany({ where: { userId }, select: { name: true } }),
  ]);

  return db.$transaction(async (tx) => {
    const { created, copiedExercises } = await copyTemplates(
      tx,
      userId,
      workouts,
      prep,
    );

    if (setAsRoutine) {
      await tx.weeklyRoutine.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });
    }
    const routine = await tx.weeklyRoutine.create({
      data: {
        userId,
        name: uniqueName(source.name, takenNames(routines)),
        isActive: setAsRoutine,
        startDay: source.startDay,
        summaryDay: source.summaryDay,
        days: {
          create: source.days.map((day, order) => ({
            dayOfWeek: day.dayOfWeek,
            order,
            isRestDay: day.isRestDay,
            templateId: day.workoutTemplate
              ? (created.get(day.workoutTemplate.id)?.id ?? null)
              : null,
          })),
        },
      },
      select: { id: true, name: true },
    });

    return { routine, templates: [...created.values()], copiedExercises };
  }, TX_OPTIONS);
}
