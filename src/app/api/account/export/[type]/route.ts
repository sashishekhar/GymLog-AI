import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { NotFoundError, withApi } from "@/lib/api-helpers";
import { buildExport, exportFileName, isExportKey } from "@/lib/account-export";

/** GET /api/account/export/<type> — one area of the caller's data as CSV. */
export const GET = withApi(async (_request, { params }) => {
  const { type } = await params;
  if (typeof type !== "string" || !isExportKey(type)) {
    throw new NotFoundError("Unknown export");
  }
  const user = await getCurrentUser();
  const csv = await buildExport(type, user.id);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(type)}"`,
      "Cache-Control": "no-store",
    },
  });
});
