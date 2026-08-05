import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const activateSchema = z.object({
  routineId: z.string().trim().min(1),
});

export async function GET() {
  try {
    const user = await getCurrentUser();

    const active = await db.weeklyRoutine.findFirst({
      where: { userId: user.id, isActive: true },
      select: { id: true, name: true },
    });

    return NextResponse.json({ activeRoutine: active ?? null });
  } catch (error) {
    console.error("[ROUTINES_ACTIVE_GET]", error);
    return NextResponse.json({ error: "Failed to get active routine" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const payload = await request.json();
    const parsed = activateSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const routine = await db.weeklyRoutine.findFirst({
      where: { id: parsed.data.routineId, userId: user.id },
    });

    if (!routine) {
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
    }

    await db.$transaction(async (tx) => {
      await tx.weeklyRoutine.updateMany({
        where: { userId: user.id, isActive: true },
        data: { isActive: false },
      });
      await tx.weeklyRoutine.update({
        where: { id: routine.id },
        data: { isActive: true },
      });
    });

    return NextResponse.json({ success: true, routineId: routine.id });
  } catch (error) {
    console.error("[ROUTINES_ACTIVATE]", error);
    return NextResponse.json({ error: "Failed to activate routine" }, { status: 500 });
  }
}