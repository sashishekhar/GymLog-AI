import type { Prisma } from "@/generated/prisma/client";

/**
 * Deletes a user row and everything that belongs to it. Callers decide WHICH
 * user may be deleted (a demo workspace, or a real account by its Clerk id)
 * and run this inside a transaction.
 *
 * Order matters: TemplateExercise/WorkoutExercise reference Exercise with
 * ON DELETE RESTRICT, so sessions and templates go before the user's cascade
 * reaches their custom exercises. Meal-parser "estimate" foods are ownerless
 * (userId null) and keyed by the user id, so the user cascade would leave them
 * behind; they are removed explicitly once the meals pointing at them are gone.
 */
export async function deleteUserRows(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.workoutSession.deleteMany({ where: { userId } });
  await tx.workoutTemplate.deleteMany({ where: { userId } });
  await tx.meal.deleteMany({ where: { userId } });
  await tx.food.deleteMany({
    where: { userId: null, sourceKey: { startsWith: `estimate:${userId}:` } },
  });
  await tx.user.deleteMany({ where: { id: userId } });
}

/**
 * Deletes a real (Clerk) account's data. Idempotent: returns false when there
 * is nothing to delete (never signed in to the app, or already deleted — the
 * in-app delete and Clerk's user.deleted webhook can both arrive). Never
 * touches demo workspaces.
 */
export async function deleteAccountData(
  tx: Prisma.TransactionClient,
  clerkUserId: string,
): Promise<boolean> {
  const user = await tx.user.findFirst({
    where: { externalId: clerkUserId, isDemo: false },
    select: { id: true },
  });
  if (!user) return false;
  await deleteUserRows(tx, user.id);
  return true;
}

/** Large accounts can hold thousands of sets; give the deletes room. */
export const DELETE_TX_OPTIONS = { timeout: 60_000, maxWait: 10_000 };
