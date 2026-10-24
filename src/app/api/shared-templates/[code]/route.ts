import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { shareCodeSchema } from "@/lib/schemas";
import { LINK_GONE, sharedTemplatePreview } from "@/lib/template-import";

/** GET /api/shared-templates/<code> — what the share link would add. */
export const GET = withApi(async (_request, { params }) => {
  const { code } = await params;
  if (!shareCodeSchema.safeParse(code).success) {
    throw new NotFoundError(LINK_GONE);
  }

  const user = await getCurrentUser();
  return NextResponse.json(await sharedTemplatePreview(code, user.id));
});
