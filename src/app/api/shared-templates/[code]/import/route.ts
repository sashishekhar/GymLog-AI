import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { withRateLimit } from "@/lib/rate-limit";
import { shareCodeSchema } from "@/lib/schemas";
import { importSharedTemplate, LINK_GONE } from "@/lib/template-import";

/** POST /api/shared-templates/<code>/import — adds a copy to my templates. */
export const POST = withApi(async (request, { params }) => {
  const limited = await withRateLimit(request, {
    prefix: "templates:import",
    limit: 10,
  });
  if (limited) return limited;

  const { code } = await params;
  if (!shareCodeSchema.safeParse(code).success) {
    throw new NotFoundError(LINK_GONE);
  }

  const user = await getCurrentUser();
  const result = await importSharedTemplate(user.id, code);
  return NextResponse.json(result, { status: 201 });
});
