import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";
import { snapWeight, toNumber } from "@/lib/training";
import { withRateLimit } from "@/lib/rate-limit";
import { aiCacheKey, getAiCache, setAiCache } from "@/lib/ai-cache";

const overloadExerciseSchema = z.object({
  exerciseName: z.string().trim().min(1),
  currentMaxWeight: z.number().nonnegative(),
  currentReps: z.number().nonnegative(),
  suggestedNextWeight: z.number().nonnegative(),
  suggestedReps: z.number().nonnegative(),
  overloadType: z.enum([
    "weight_increase",
    "rep_increase",
    "maintain",
    "deload",
  ]),
  reasoning: z.string().trim().min(1),
});

const overloadResponseSchema = z.object({
  exercises: z.array(overloadExerciseSchema),
  generalAdvice: z.string().trim().min(1),
});

type OverloadResponse = z.infer<typeof overloadResponseSchema>;

const fallbackResponse: OverloadResponse = {
  exercises: [],
  generalAdvice:
    "Log more completed sets with consistent weight and rep data to get overload suggestions.",
};

export async function GET(request: Request) {
  // Cost control: sliding-window limit keyed on the Clerk id (no DB round-trip).
  const limited = await withRateLimit(request, {
    prefix: "ai:coach:progressive-overload",
  });
  if (limited) return limited;

  try {
    const user = await getCurrentUser();

    // Cache hit → serve the last suggestion, skip the query + model call.
    const cacheKey = aiCacheKey("coach:progressive-overload", user.id);
    const cached = await getAiCache<OverloadResponse>(cacheKey);
    if (cached) return NextResponse.json({ data: cached });

    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
      },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: {
              orderBy: { completedAt: "desc" },
              take: 10,
            },
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { completedAt: "desc" },
      take: 20,
    });

    if (sessions.length === 0) {
      return NextResponse.json({ data: fallbackResponse });
    }

    const exercisesMap = new Map<
      string,
      {
        name: string;
        category: string;
        equipment: string | null;
        muscleGroup: string | null;
        recentSets: Array<{
          weightKg: number;
          reps: number;
          rpe: number | null;
          date: string;
        }>;
      }
    >();

    for (const session of sessions) {
      for (const we of session.workoutExercises) {
        const exerciseName = we.exercise?.name ?? "Unknown";
        if (!exercisesMap.has(exerciseName)) {
          exercisesMap.set(exerciseName, {
            name: exerciseName,
            category: we.exercise?.category ?? "STRENGTH",
            equipment: we.exercise?.equipment ?? null,
            muscleGroup: we.exercise?.primaryMuscleGroup ?? null,
            recentSets: [],
          });
        }

        const entry = exercisesMap.get(exerciseName)!;
        for (const set of we.sets) {
          entry.recentSets.push({
            weightKg: toNumber(set.weightKg),
            reps: set.reps ?? 0,
            rpe: set.rpe ? toNumber(set.rpe) : null,
            date: (set.completedAt ?? session.completedAt ?? session.startedAt)
              .toISOString()
              .slice(0, 10),
          });
        }
      }
    }

    const exerciseData = Array.from(exercisesMap.values())
      .filter((ex) => ex.recentSets.length >= 2)
      .slice(0, 15)
      .map((ex) => ({
        ...ex,
        recentSets: ex.recentSets.slice(0, 5),
      }));

    if (exerciseData.length === 0) {
      return NextResponse.json({ data: fallbackResponse });
    }

    const systemPrompt =
      "You are a strength coach specializing in progressive overload. For each exercise, review the most recent sets and suggest the next weight and rep target. Use 2-5% weight increase if all reps were hit, or increase rep target if weight is stalled.\n\n" +
      "Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n" +
      "{\n" +
      '  "exercises": [\n' +
      "    {\n" +
      '      "exerciseName": "Bench Press",\n' +
      '      "currentMaxWeight": 60,\n' +
      '      "currentReps": 8,\n' +
      '      "suggestedNextWeight": 62.5,\n' +
      '      "suggestedReps": 8,\n' +
      '      "overloadType": "weight_increase",\n' +
      '      "reasoning": "Increasing weight by 2.5kg because all reps were completed."\n' +
      "    }\n" +
      "  ],\n" +
      '  "generalAdvice": "..."\n' +
      "}\n\n" +
      "Rules:\n" +
      '- overloadType must be "weight_increase", "rep_increase", "maintain", or "deload"\n' +
      "- Include 1 exercise suggestion per exercise with enough data\n" +
      "- Escape any internal double quotes with backslash";

    const userData = JSON.stringify({ exercises: exerciseData });

    const result = await callGemini(
      systemPrompt,
      userData,
      overloadResponseSchema,
      fallbackResponse,
    );

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    // "2-5% heavier" from a model is 63.7 kg; snap it to a loadable weight.
    const data: OverloadResponse = {
      ...result.data,
      exercises: result.data.exercises.map((ex) => ({
        ...ex,
        suggestedNextWeight: snapWeight(
          ex.suggestedNextWeight,
          exercisesMap.get(ex.exerciseName)?.equipment,
        ),
      })),
    };

    // Only validated successes are cached — never fallbacks.
    await setAiCache(cacheKey, data);

    return NextResponse.json({ data });
  } catch (error) {
    console.error("[PROGRESSIVE_OVERLOAD]", error);
    return NextResponse.json(
      { data: fallbackResponse, error: "Unable to complete analysis" },
      { status: 500 },
    );
  }
}
