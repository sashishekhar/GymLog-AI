import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { suggestionSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";
import { withRateLimit } from "@/lib/rate-limit";

// One-way customer feedback. No GET — the owner reads submissions directly
// from the Neon dashboard, so there is intentionally no read endpoint.
export const POST = withApi(async (request: Request) => {
  // Cheap spam guard before any work. No-op when Upstash isn't configured.
  const limited = await withRateLimit(request, {
    prefix: "suggestions",
    limit: 5,
  });
  if (limited) return limited;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = suggestionSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();
  const { type, message, page } = parsed.data;

  const suggestion = await db.suggestion.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      type,
      message,
      page: page ?? null,
    },
  });

  return NextResponse.json(
    { id: suggestion.id, createdAt: suggestion.createdAt },
    { status: 201 },
  );
});
