import { db } from "@/lib/db";
import { ValidationError } from "@/lib/api-helpers";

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
