import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";
import { toNumber } from "@/lib/training";
import { withRateLimit } from "@/lib/rate-limit";
import { aiCacheKey, getAiCache, setAiCache } from "@/lib/ai-cache";

const plateauSchema = z.object({
  exerciseName: z.string().trim().min(1),
  stalledSince: z.string().trim().min(1),
  currentWeight: z.number().nonnegative(),
  stalledReps: z.number().nonnegative(),
  weeksStalled: z.number().nonnegative(),
  likelyCause: z.string().trim().min(1),
  suggestion: z.string().trim().min(1),
});

const plateausResponseSchema = z.object({
  plateaus: z.array(plateauSchema),
  summary: z.string().trim().min(1),
});

type PlateausResponse = z.infer<typeof plateausResponseSchema>;

const fallbackResponse: PlateausResponse = {
  plateaus: [],
  summary: "Not enough data to detect plateaus. Keep logging consistently.",
};

export async function GET(request: Request) {
  // Cost control: reject callers past the sliding window before any DB or AI
  // spend (keyed on the Clerk id, no database round-trip). No-op without
  // Upstash configured.
  const limited = await withRateLimit(request, {
    prefix: "ai:coach:plateaus",
  });
  if (limited) return limited;

  try {
    const user = await getCurrentUser();

    // Cache hit → serve last Gemini result and skip both the heavy query below
    // and the model call. Keyed per user: the analysis is fully user-scoped.
    const cacheKey = aiCacheKey("coach:plateaus", user.id);
    const cached = await getAiCache<PlateausResponse>(cacheKey);
    if (cached) return NextResponse.json({ data: cached });

    // Plateau detection needs "3+ sessions over 2+ weeks" — a 12-month window
    // with a hard cap is more than enough and keeps this bounded for heavy
    // users who never clear their history.
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setFullYear(twelveMonthsAgo.getFullYear() - 1);

    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        startedAt: { gte: twelveMonthsAgo },
      },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: {
              orderBy: { completedAt: "asc" },
            },
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { startedAt: "desc" },
      take: 100,
    });

    // The DESC query kept the 100 most RECENT sessions — plateau detection is
    // about current stalls, so cutting off the oldest data is the right side.
    // Reverse back to chronological order for the analysis below.
    sessions.reverse();

    if (sessions.length < 3) {
      return NextResponse.json({ data: fallbackResponse });
    }

    const exercisesMap = new Map<
      string,
      {
        name: string;
        muscleGroup: string | null;
        allSets: Array<{
          weightKg: number;
          reps: number;
          rpe: number | null;
          date: string;
          sessionDate: string;
        }>;
      }
    >();

    for (const session of sessions) {
      for (const we of session.workoutExercises) {
        const exerciseName = we.exercise?.name ?? "Unknown";
        if (!exercisesMap.has(exerciseName)) {
          exercisesMap.set(exerciseName, {
            name: exerciseName,
            muscleGroup: we.exercise?.primaryMuscleGroup ?? null,
            allSets: [],
          });
        }

        const entry = exercisesMap.get(exerciseName)!;
        const sessionDate = (session.completedAt ?? session.startedAt)
          .toISOString()
          .slice(0, 10);
        for (const set of we.sets) {
          entry.allSets.push({
            weightKg: toNumber(set.weightKg),
            reps: set.reps ?? 0,
            rpe: set.rpe ? toNumber(set.rpe) : null,
            date: (set.completedAt ?? session.completedAt ?? session.startedAt)
              .toISOString()
              .slice(0, 10),
            sessionDate,
          });
        }
      }
    }

    const exerciseData = Array.from(exercisesMap.values())
      .filter((ex) => {
        const uniqueSessionDates = new Set(
          ex.allSets.map((s) => s.sessionDate),
        );
        return uniqueSessionDates.size >= 3;
      })
      .slice(0, 20)
      .map((ex) => ({
        ...ex,
        allSets: ex.allSets.slice(0, 20),
      }));

    if (exerciseData.length === 0) {
      return NextResponse.json({ data: fallbackResponse });
    }

    const systemPrompt =
      "You are a strength training analyst. Review this exercise history and identify exercises where progress has plateaued. A plateau means no meaningful increase in weight or volume for 3+ sessions over 2+ weeks.\n\n" +
      "Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n" +
      "{\n" +
      '  "plateaus": [\n' +
      "    {\n" +
      '      "exerciseName": "Overhead Press",\n' +
      '      "stalledSince": "2026-07-01",\n' +
      '      "currentWeight": 35,\n' +
      '      "stalledReps": 5,\n' +
      '      "weeksStalled": 3,\n' +
      '      "likelyCause": "This exercise has not progressed in weight or reps recently.",\n' +
      '      "suggestion": "Try a different rep scheme or add accessory work."\n' +
      "    }\n" +
      "  ],\n" +
      '  "summary": "..."\n' +
      "}\n\n" +
      "Rules:\n" +
      "- Only flag an exercise as a plateau if you are confident the data shows stalled progress\n" +
      "- If no exercises show a plateau, return an empty plateaus array with a positive summary\n" +
      "- Escape any internal double quotes with backslash";

    const userData = JSON.stringify({ exercises: exerciseData });

    const result = await callGemini(
      systemPrompt,
      userData,
      plateausResponseSchema,
      fallbackResponse,
    );

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    // Only validated successes are cached — never fallbacks (a fallback could
    // mask a transient Gemini outage and keep serving it for the whole TTL).
    await setAiCache(cacheKey, result.data);

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[PLATEAUS]", error);
    return NextResponse.json(
      { data: fallbackResponse, error: "Unable to complete analysis" },
      { status: 500 },
    );
  }
}
