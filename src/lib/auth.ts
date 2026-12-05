import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/api-helpers";
import { requireDemoUser } from "@/lib/demo/session";

/**
 * Gets the currently authenticated user from the local database. Every API
 * route resolves its identity here, so this is the one authorization
 * decision in the app:
 *
 * 1. Signed in with Clerk → that account's user. Unchanged by demo mode, and
 *    it wins if a demo cookie is also present: a real account must never see
 *    (or write into) a demo workspace because of a leftover cookie.
 * 2. Otherwise, a valid demo session → its demo workspace user
 *    (src/lib/demo/session.ts). A demo user has no Clerk id, so step 1 can
 *    never resolve to one.
 * 3. Neither → `UnauthorizedError` (or `DemoExpiredError` for a dead demo
 *    cookie) — middleware handles redirect for pages; API routes map it to a
 *    401 via `withApi`.
 *
 * Clerk path details:
 * - Fast path: looks up existing user by Clerk externalId
 * - First sign-in: creates a local User record synced from Clerk profile data
 * - Seed migration (dev only): transfers data from the demo seed user
 */
export async function getCurrentUser() {
  const { userId: clerkUserId } = await auth();

  if (!clerkUserId) {
    return requireDemoUser();
  }

  // Fast path — existing user
  let user = await db.user.findUnique({
    where: { externalId: clerkUserId },
  });

  if (user) {
    return user;
  }

  // First-time sign-in — sync from Clerk and create local user
  const client = await clerkClient();
  const clerkUser = await client.users.getUser(clerkUserId);

  try {
    user = await db.user.create({
      data: {
        externalId: clerkUserId,
        email:
          clerkUser.emailAddresses[0]?.emailAddress ??
          `${clerkUserId}@placeholder.gymlog.ai`,
        name:
          `${clerkUser.firstName ?? ""} ${clerkUser.lastName ?? ""}`.trim() ||
          clerkUser.username ||
          "User",
        imageUrl: clerkUser.imageUrl,
      },
    });
  } catch (error) {
    // First sign-in race: the dashboard fires several API calls at once, and
    // each one finds no user and tries to create it. Exactly one insert wins;
    // the rest hit the unique externalId and used to fail with a 409. Use the
    // winner's row instead. (The seed migration below runs only for the
    // winner, which is what we want.)
    if (!isUniqueViolation(error)) throw error;
    const winner = await db.user.findUnique({
      where: { externalId: clerkUserId },
    });
    if (!winner) throw error;
    return winner;
  }

  // Seed data migration — transfer data from development_user_id to this user.
  // Dev-only: gated behind an env flag and disabled entirely in production so
  // a real first sign-in can never race the demo-user cleanup.
  if (seedMigrationEnabled()) {
    await migrateSeedData(user.id);
  }

  return user;
}

function seedMigrationEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return process.env.SEED_MIGRATION_ENABLED === "true";
}

/**
 * Transfers data from the development seed user to the new Clerk-authenticated user.
 * Runs once on first sign-in. Safe to call multiple times (no-op if no seed user).
 *
 * Looks for seed users by either the hardcoded development_user_id
 * or by the demo@gymlog.ai email (in case the seed was created by the
 * old ensureDevelopmentUser() which used a CUID).
 */
async function migrateSeedData(toUserId: string) {
  const demoUser =
    (await db.user.findUnique({ where: { id: "development_user_id" } })) ??
    (await db.user.findFirst({
      where: { email: "demo@gymlog.ai", externalId: null },
    }));

  if (!demoUser || demoUser.id === toUserId) return;

  const hasData = await checkUserHasData(demoUser.id);
  if (!hasData) return;

  await db.$transaction(async (tx) => {
    await tx.exercise.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.food.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.meal.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.bodyMeasurement.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.weightLog.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.workoutSession.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.workoutTemplate.updateMany({
      where: { userId: demoUser.id },
      data: { userId: toUserId },
    });
    await tx.user.delete({ where: { id: demoUser.id } });
  });
}

async function checkUserHasData(userId: string): Promise<boolean> {
  const [exerciseCount, sessionCount] = await Promise.all([
    db.exercise.count({ where: { userId } }),
    db.workoutSession.count({ where: { userId } }),
  ]);
  return exerciseCount > 0 || sessionCount > 0;
}
