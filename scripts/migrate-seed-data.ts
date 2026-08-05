/**
 * One-time migration: transfers seed data from the demo user
 * to the Clerk-authenticated user.
 *
 * Usage: npm run migrate-seed
 * (add "migrate-seed": "npx tsx scripts/migrate-seed-data.ts" to package.json scripts)
 *
 * Or run directly: npx tsx scripts/migrate-seed-data.ts
 */

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const adapter = new PrismaPg({ connectionString });
const db = new PrismaClient({ adapter });

async function main() {
  console.log("🔍 Looking for users...\n");

  // 1. Find the Clerk-authenticated user (has externalId set)
  const clerkUser = await db.user.findFirst({
    where: { externalId: { not: null } },
  });

  if (!clerkUser) {
    console.error("❌ No Clerk-authenticated user found. Please sign in to Clerk first.");
    await db.$disconnect();
    process.exit(1);
  }
  console.log(`✅ Clerk user: ${clerkUser.id} (${clerkUser.email}, externalId: ${clerkUser.externalId})`);

  // 2. Find the demo/seed user (no externalId, email is demo@gymlog.ai or id is development_user_id)
  const demoUser =
    (await db.user.findUnique({ where: { id: "development_user_id" } })) ??
    (await db.user.findFirst({ where: { email: "demo@gymlog.ai", externalId: null } }));

  if (!demoUser) {
    console.log("ℹ️  No demo seed user found. Nothing to migrate.");
    await db.$disconnect();
    process.exit(0);
  }
  console.log(`✅ Demo user: ${demoUser.id} (${demoUser.email})`);

  // 3. Check if they're the same user
  if (demoUser.id === clerkUser.id) {
    console.log("ℹ️  Demo user and Clerk user are the same. Nothing to migrate.");
    await db.$disconnect();
    process.exit(0);
  }

  // 4. Check if demo user has data
  const [exerciseCount, sessionCount] = await Promise.all([
    db.exercise.count({ where: { userId: demoUser.id } }),
    db.workoutSession.count({ where: { userId: demoUser.id } }),
  ]);

  console.log(`\n📊 Demo user data: ${exerciseCount} exercises, ${sessionCount} sessions`);

  if (exerciseCount === 0 && sessionCount === 0) {
    console.log("ℹ️  Demo user has no data. Nothing to migrate.");
    await db.$disconnect();
    process.exit(0);
  }

  // 5. Migrate all data
  console.log("\n🔄 Migrating seed data...");
  await db.$transaction(async (tx) => {
    const tables: Array<{ name: string; count: number }> = [];

    const exResult = await tx.exercise.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "exercises", count: exResult.count });

    const fResult = await tx.food.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "foods", count: fResult.count });

    const mResult = await tx.meal.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "meals", count: mResult.count });

    const bmResult = await tx.bodyMeasurement.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "body measurements", count: bmResult.count });

    const wlResult = await tx.weightLog.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "weight logs", count: wlResult.count });

    const wsResult = await tx.workoutSession.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "workout sessions", count: wsResult.count });

    const wtResult = await tx.workoutTemplate.updateMany({
      where: { userId: demoUser.id },
      data: { userId: clerkUser.id },
    });
    tables.push({ name: "workout templates", count: wtResult.count });

    console.log("\n📋 Migrated:");
    for (const t of tables) {
      if (t.count > 0) console.log(`   ${t.count} ${t.name}`);
    }

    // 6. Delete the demo user
    await tx.user.delete({ where: { id: demoUser.id } });
    console.log("\n🗑️  Demo user deleted.");
  });

  console.log("\n🎉 Migration complete! Refresh your browser to see the seed data.");
}

main()
  .catch((e) => {
    console.error("❌ Migration failed:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());