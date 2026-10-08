import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

// A session is "active" while it can still be logged against: started but not
// yet completed. A paused session is still active (resume-able); a completed
// one is historic and must not be returned here.
const ACTIVE_STATUSES = ["IN_PROGRESS", "PAUSED"] as const;

const SESSION_INCLUDE = {
  deload: true,
  workoutExercises: {
    include: {
      exercise: true,
      sets: {
        orderBy: { order: "asc" },
      },
    },
    orderBy: { order: "asc" },
  },
} as const;

// The UI only ever surfaces one live session at a time (start lands you on
// /workouts/active, finish/discard redirects to /workouts). But nothing in the
// schema forbids two IN_PROGRESS rows if a client races two POSTs, so return
// the MOST RECENT active one — the same "latest wins" behavior the old inline
// panel had when startSession replaced an open session.
export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const session = await db.workoutSession.findFirst({
    where: {
      userId: user.id,
      status: { in: [...ACTIVE_STATUSES] },
    },
    // startedAt is @default(now()) at transaction-start microsecond precision,
    // so a raced pair of POSTs CAN share the same timestamp. A secondary id
    // sort makes "latest wins" a total order instead of planner-arbitrary.
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    include: SESSION_INCLUDE,
  });

  return NextResponse.json(session ?? null);
});
