import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { deleteUserRows } from "@/lib/account";

/**
 * A demo visitor's workspace is a local `User` row with `isDemo = true` and
 * no Clerk account. Because every route already scopes its queries by
 * `user.id`, handing that row to the routes isolates the visitor's data with
 * no per-route changes — and deleting the row deletes the workspace.
 */

/** RFC 2606 reserves `.invalid`, so this can never collide with a real email
 *  (or with the dev seed user, demo@gymlog.ai). */
const DEMO_EMAIL_DOMAIN = "demo.gymlog.invalid";

export async function createDemoPrincipal(tx: Prisma.TransactionClient) {
  return tx.user.create({
    data: {
      isDemo: true,
      externalId: null,
      email: `demo-${randomUUID()}@${DEMO_EMAIL_DOMAIN}`,
      name: "Demo athlete",
    },
  });
}

/**
 * Deletes a demo workspace and everything in it. Returns false (and deletes
 * nothing) when `userId` is not a demo user — this function can never remove
 * a real account, whatever id it is handed. The delete order lives in
 * deleteUserRows (shared with real account deletion).
 */
export async function deleteDemoPrincipal(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<boolean> {
  const demoUser = await tx.user.findFirst({
    where: { id: userId, isDemo: true },
    select: { id: true },
  });
  if (!demoUser) return false;

  await deleteUserRows(tx, userId);
  return true;
}
