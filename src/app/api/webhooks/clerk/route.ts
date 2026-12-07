import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { NextResponse, type NextRequest } from "next/server";

import { deleteAccountData, DELETE_TX_OPTIONS } from "@/lib/account";
import { db } from "@/lib/db";

/**
 * POST /api/webhooks/clerk — Clerk calls this when a user is deleted outside
 * the app (from the Clerk dashboard, or Clerk's own account screens), so
 * their GymLog data goes with them. Also a safety net for the in-app delete.
 *
 * Public (no Clerk session), so it trusts nothing but the Svix signature:
 * verifyWebhook checks it against CLERK_WEBHOOK_SIGNING_SECRET and rejects
 * anything unsigned, forged or replayed. The only input it acts on is the
 * Clerk user id inside the verified event.
 */
export async function POST(request: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(request);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (event.type === "user.deleted" && event.data.id) {
    const clerkUserId = event.data.id;
    // A thrown error returns 500, so Clerk retries later.
    const deleted = await db.$transaction(
      (tx) => deleteAccountData(tx, clerkUserId),
      DELETE_TX_OPTIONS,
    );
    return NextResponse.json({ received: true, deleted });
  }

  // Other events aren't used; acknowledge so Clerk doesn't retry them.
  return NextResponse.json({ received: true });
}
