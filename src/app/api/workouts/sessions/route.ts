import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createSessionSchema } from "@/lib/schemas";
import { withApi, ConflictError, ValidationError } from "@/lib/api-helpers";
import { recentE1rmByExercise } from "@/lib/strength-history";
import { weightForPercent } from "@/lib/autoregulation";
import { toNumber } from "@/lib/training";
import { activeDeload, applyDeload } from "@/lib/deload";
import { decideForInjuries } from "@/lib/injuries";
import { dayKey, requestTz } from "@/lib/user-time";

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

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const sessions = await db.workoutSession.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    take: 100,
    include: SESSION_INCLUDE,
  });

  return NextResponse.json(sessions);
});

export const POST = withApi(async (request) => {
  const payload = await request.json();
  const parsed = createSessionSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();

  // Ownership-scoped: only the user's own template may instantiate a session.
  // Resolved BEFORE creating the session so a foreign template ID returns a
  // 400 without persisting a garbage empty session row.
  const template = parsed.data.templateId
    ? await db.workoutTemplate.findFirst({
        where: { id: parsed.data.templateId, userId: user.id },
        include: {
          templateExercises: {
            include: { exercise: true },
            orderBy: { order: "asc" },
          },
        },
      })
    : null;

  if (parsed.data.templateId && !template) {
    throw new ValidationError("Template not found");
  }

  const sessionName = template?.name ?? parsed.data.name ?? "Workout";

  // One live workout at a time. The UI already routes you to the one in
  // progress, but a double tap or a second tab used to create another,
  // leaving an orphan IN_PROGRESS row forever.
  const live = await db.workoutSession.findFirst({
    where: { userId: user.id, status: { in: ["IN_PROGRESS", "PAUSED"] } },
    select: { id: true },
  });
  if (live) {
    throw new ConflictError(
      "You already have a workout in progress. Finish or discard it first.",
    );
  }

  // Training adjustments in force TODAY (the user's calendar day): a
  // scheduled deload and the active injury profile.
  const today = dayKey(new Date(), requestTz(request));
  const [deloads, injuries] = await Promise.all([
    db.deload.findMany({
      where: {
        userId: user.id,
        startDate: { lte: today },
        endDate: { gte: today },
      },
    }),
    db.injury.findMany({
      where: { userId: user.id, resolvedAt: null },
      select: { region: true },
    }),
  ]);
  const deload = activeDeload(deloads, today);
  const activeRegions = injuries.map((i) => i.region);

  const session = await db.workoutSession.create({
    data: {
      userId: user.id,
      name: sessionName,
      templateId: template?.id ?? null,
      status: "IN_PROGRESS",
      deloadId: deload?.id ?? null,
    },
  });

  if (template) {
    // 1. Injury swaps: replace lifts that load an injured area with the
    //    library's safer alternative. The template itself is never edited.
    const decisions = template.templateExercises.map((te) =>
      decideForInjuries(te.exercise.name, activeRegions),
    );
    const swapNames = [
      ...new Set(
        decisions.flatMap((d) => (d.action === "swap" ? [d.swapTo] : [])),
      ),
    ];
    const swapTargets = swapNames.length
      ? await db.exercise.findMany({
          where: { isPublic: true, name: { in: swapNames } },
        })
      : [];
    const byName = new Map(swapTargets.map((e) => [e.name, e]));

    const planned = template.templateExercises.map((te, index) => {
      const decision = decisions[index];
      const swap =
        decision.action === "swap" ? byName.get(decision.swapTo) : undefined;
      return { te, exercise: swap ?? te.exercise, swap, decision };
    });

    // 2. "% of 1RM" targets become kilograms NOW, from the lifter's recent
    //    best estimated 1RM on the exercise actually being done. Lifts with
    //    no recent history get no starting weight rather than a guess.
    const e1rms = await recentE1rmByExercise(
      user.id,
      planned.filter((p) => p.te.targetPercent1RM).map((p) => p.exercise.id),
    );

    // One createMany instead of N parallel creates: all-or-nothing, and a
    // single round trip.
    await db.workoutExercise.createMany({
      data: planned.map(({ te, exercise, swap, decision }, index) => {
        const e1rm = te.targetPercent1RM ? e1rms.get(exercise.id) : undefined;
        // A fixed kg target belongs to the ORIGINAL lift — drop it on a swap.
        const fixedKg =
          !swap && te.targetWeightKg ? toNumber(te.targetWeightKg) : null;
        let plan = {
          targetSets: te.targetSets ?? null,
          targetWeightKg:
            e1rm && te.targetPercent1RM
              ? weightForPercent(e1rm, te.targetPercent1RM, exercise.equipment)
              : fixedKg,
          targetRpe: te.targetRpe === null ? null : toNumber(te.targetRpe),
        };
        // 3. Deload week: fewer sets, lighter, easier.
        if (deload) plan = applyDeload(plan, deload, exercise.equipment);

        return {
          sessionId: session.id,
          exerciseId: exercise.id,
          order: te.order ?? index + 1,
          notes: te.notes ?? null,
          targetSets: plan.targetSets,
          targetRepsMin: te.targetRepsMin ?? null,
          targetRepsMax: te.targetRepsMax ?? null,
          targetRpe: plan.targetRpe,
          targetWeightKg: plan.targetWeightKg || null,
          targetBasisE1rm: e1rm ? Math.round(e1rm * 10) / 10 : null,
          swappedFromName: swap ? te.exercise.name : null,
          swapRegion:
            swap && decision.action === "swap" ? decision.region : null,
        };
      }),
    });
  }

  const populatedSession = await db.workoutSession.findUniqueOrThrow({
    where: { id: session.id },
    include: SESSION_INCLUDE,
  });

  return NextResponse.json(populatedSession, { status: 201 });
});
