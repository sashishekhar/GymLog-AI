import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();

  const template = await db.workoutTemplate.findFirst({
    where: { id, userId: user.id },
    include: {
      templateExercises: {
        include: { exercise: true },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  return NextResponse.json(template);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();

  const template = await db.workoutTemplate.findFirst({
    where: { id, userId: user.id },
  });

  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  await db.workoutTemplate.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
