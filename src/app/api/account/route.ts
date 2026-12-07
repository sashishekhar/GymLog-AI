import { clerkClient } from "@clerk/nextjs/server";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { NextResponse } from "next/server";
import { z } from "zod";

import { deleteAccountData, DELETE_TX_OPTIONS } from "@/lib/account";
import { ForbiddenError, ValidationError, withApi } from "@/lib/api-helpers";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

const deleteSchema = z.object({ confirm: z.literal("DELETE") });

/**
 * DELETE /api/account — permanently deletes the caller's account: the Clerk
 * login first, then every row of their data.
 *
 * Clerk first, so a failure there leaves everything as it was (nothing half
 * deleted). If the data delete then fails, Clerk's user.deleted webhook
 * deletes it on its retry; both deletes are idempotent.
 */
export const DELETE = withApi(async (request) => {
  const user = await getCurrentUser();
  if (user.isDemo || !user.externalId) {
    throw new ForbiddenError(
      "Demo workspaces can't be deleted here — use End demo instead.",
    );
  }

  const body = await request.json().catch(() => null);
  if (!deleteSchema.safeParse(body).success) {
    throw new ValidationError('Type "DELETE" to confirm.');
  }

  try {
    const client = await clerkClient();
    await client.users.deleteUser(user.externalId);
  } catch (error) {
    // Already gone from Clerk (e.g. a retry): carry on and delete the data.
    if (!(isClerkAPIResponseError(error) && error.status === 404)) throw error;
  }

  await db.$transaction(
    (tx) => deleteAccountData(tx, user.externalId!),
    DELETE_TX_OPTIONS,
  );

  return NextResponse.json({ deleted: true });
});
