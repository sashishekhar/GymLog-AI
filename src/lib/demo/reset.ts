import { db } from "@/lib/db";
import { DemoExpiredError } from "@/lib/api-helpers";
import { createDemoPrincipal, deleteDemoPrincipal } from "@/lib/demo/principal";
import { prepareDemoFoods, seedDemoWorkspace } from "@/lib/demo/seed";

/**
 * "Reset demo": give the session a brand-new, freshly seeded workspace and
 * delete the old one — all in ONE transaction, so other requests see either
 * the old workspace or the new one, never a half-reset.
 *
 * Swapping in a new workspace user (instead of deleting rows in place) means
 * reset and cleanup share the single, tested deletion path, and anything
 * cached per user (AI coach results) is naturally left behind.
 *
 * Concurrency:
 * - Two resets of the same session serialize on a row lock (`FOR UPDATE`);
 *   the second one simply resets again.
 * - A write racing a reset either commits first (and is deleted with the old
 *   workspace) or runs into the deleted workspace and fails cleanly. Either
 *   way it can only ever touch this visitor's own workspace.
 * - The session's token and expiry are untouched: reset never extends a demo.
 *
 * Returns the new workspace user id.
 */
export async function resetDemoWorkspace(
  sessionId: string,
  now = new Date(),
): Promise<string> {
  const foods = await prepareDemoFoods();

  return db.$transaction(
    async (tx) => {
      const [locked] = await tx.$queryRaw<
        Array<{ userId: string | null; status: string; expiresAt: Date }>
      >`SELECT "userId", status::text AS status, "expiresAt"
          FROM "DemoSession" WHERE id = ${sessionId} FOR UPDATE`;
      // Re-checked under the lock: the session may have been ended or
      // expired between the request's validation and here.
      if (!locked || locked.status !== "ACTIVE" || !locked.userId) {
        throw new DemoExpiredError();
      }

      const fresh = await createDemoPrincipal(tx);
      await seedDemoWorkspace(tx, fresh.id, now, foods);
      await tx.demoSession.update({
        where: { id: sessionId },
        data: { userId: fresh.id },
      });
      await deleteDemoPrincipal(tx, locked.userId);
      return fresh.id;
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}
