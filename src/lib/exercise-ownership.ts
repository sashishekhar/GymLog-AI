import { db } from "@/lib/db";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-helpers";

/**
 * Rejects any exerciseId that is neither owned by the user nor part of the
 * public library — a cross-user `exerciseId` must never be linked to the
 * user's template/session. Shared by the template POST and PUT routes so the
 * two can never drift apart on what is linkable.
 */
export async function assertExercisesUsable(
  userId: string,
  exerciseIds: string[],
): Promise<void> {
  const owned = await db.exercise.findMany({
    where: {
      id: { in: exerciseIds },
      OR: [{ userId }, { isPublic: true }],
    },
    select: { id: true },
  });

  const ownedIds = new Set(owned.map((exercise) => exercise.id));
  const unknownIds = exerciseIds.filter((id) => !ownedIds.has(id));

  if (unknownIds.length > 0) {
    throw new ValidationError(
      `Invalid exercise ID(s): ${unknownIds.join(", ")}`,
    );
  }
}

/**
 * Loads an exercise the user may READ: their own or a public library one.
 * Anything else — including another user's private exercise — is a 404, so
 * the response never confirms that a foreign id exists.
 */
export async function findUsableExercise(userId: string, exerciseId: string) {
  const exercise = await db.exercise.findFirst({
    where: { id: exerciseId, OR: [{ userId }, { isPublic: true }] },
  });
  if (!exercise) throw new NotFoundError("Exercise not found");
  return exercise;
}

/**
 * Rejects a name that already exists in the user's visible library (their
 * own exercises or the public ones), case-insensitively. Two "Bench Press"
 * entries in one picker are indistinguishable, and their progress would be
 * split between them without the user noticing.
 */
export async function assertExerciseNameFree(
  userId: string,
  name: string,
  excludeId?: string,
): Promise<void> {
  const clash = await db.exercise.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      OR: [{ userId }, { isPublic: true }],
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (clash) {
    throw new ConflictError(`You already have an exercise called "${name}".`);
  }
}

/**
 * Rejects routine days pointing at templates the user doesn't own. Without
 * it, a foreign template id could be linked into a routine and "today's
 * workout" would then return that template's full exercise list.
 */
export async function assertTemplatesOwned(
  userId: string,
  templateIds: Array<string | null | undefined>,
): Promise<void> {
  const ids = [
    ...new Set(templateIds.filter((id): id is string => Boolean(id))),
  ];
  if (ids.length === 0) return;
  const owned = await db.workoutTemplate.count({
    where: { id: { in: ids }, userId },
  });
  if (owned !== ids.length) {
    throw new ValidationError("One of the selected templates doesn't exist.");
  }
}
