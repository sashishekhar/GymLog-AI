import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";
import { snapWeight, toNumber } from "@/lib/training";
import { decideForInjuries } from "@/lib/injuries";
import { withRateLimit } from "@/lib/rate-limit";
import { aiCacheKey, getAiCache, setAiCache } from "@/lib/ai-cache";

const suggestedExerciseSchema = z.object({
  exerciseId: z.string().trim().min(1),
  exerciseName: z.string().trim().min(1),
  suggestedWeight: z.number().nonnegative(),
  suggestedReps: z.number().nonnegative(),
  suggestedSets: z.number().nonnegative(),
  order: z.number().int().nonnegative(),
  reasoning: z.string().trim().min(1),
});

const nextWorkoutResponseSchema = z.object({
  sessionName: z.string().trim().min(1),
  // min(0): the empty-array fallback must satisfy its own schema. The prompt
  // still instructs Gemini to suggest 4-6 exercises when data is available.
  exercises: z.array(suggestedExerciseSchema).min(0),
  warmupSuggestion: z.string().trim().min(1),
  focusArea: z.string().trim().min(1),
});

type NextWorkoutResponse = z.infer<typeof nextWorkoutResponseSchema>;

const fallbackResponse: NextWorkoutResponse = {
  sessionName: "Suggested Workout",
  exercises: [],
  warmupSuggestion:
    "Complete more workouts to receive personalised next-workout suggestions.",
  focusArea: "Keep training consistently.",
};

export async function GET(request: Request) {
  // Cost control: sliding-window limit keyed on the Clerk id (no DB round-trip).
  const limited = await withRateLimit(request, {
    prefix: "ai:coach:next-workout",
  });
  if (limited) return limited;

  try {
    const user = await getCurrentUser();

    // Cache hit → serve the last suggestion, skip the two queries + model call.
    // Injury profile: lifts that load an injured area never reach the
    // model. Part of the cache key, so flagging an injury can't serve a
    // suggestion cached before it.
    const injuries = await db.injury.findMany({
      where: { userId: user.id, resolvedAt: null },
      select: { region: true },
    });
    const activeRegions = injuries.map((i) => i.region).sort();

    const cacheKey = aiCacheKey(
      "coach:next-workout",
      user.id,
      activeRegions.join(",") || "none",
    );
    const cached = await getAiCache<NextWorkoutResponse>(cacheKey);
    if (cached) return NextResponse.json({ data: cached });

    const sessions = await db.workoutSession.findMany({
      where: { userId: user.id, status: "COMPLETED" },
      include: {
        workoutExercises: {
          include: { exercise: true, sets: true },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { completedAt: "desc" },
      take: 3,
    });

    // The user's library is their own exercises PLUS the public ones — the
    // old `userId`-only filter hid the public library, so anyone training
    // with stock exercises always got the empty fallback.
    const allExercises = await db.exercise.findMany({
      where: { OR: [{ userId: user.id }, { isPublic: true }] },
      orderBy: { name: "asc" },
    });

    if (sessions.length === 0 || allExercises.length === 0) {
      return NextResponse.json({ data: fallbackResponse });
    }

    const recentSessions = sessions.map((s) => ({
      name: s.name,
      date: (s.completedAt ?? s.startedAt).toISOString().slice(0, 10),
      exercises: s.workoutExercises.map((we) => ({
        name: we.exercise?.name ?? "Unknown",
        muscleGroup: we.exercise?.primaryMuscleGroup ?? null,
        sets: we.sets.map((set) => ({
          weightKg: toNumber(set.weightKg),
          reps: set.reps ?? 0,
        })),
      })),
    }));

    const safeExercises = activeRegions.length
      ? allExercises.filter(
          (e) => decideForInjuries(e.name, activeRegions).action === "ok",
        )
      : allExercises;

    const exerciseCatalog = safeExercises.map((e) => ({
      id: e.id,
      name: e.name,
      muscleGroup: e.primaryMuscleGroup,
      category: e.category,
      equipment: e.equipment,
    }));

    const systemPrompt =
      "You are a personal training coach. Based on the user's recent workouts and their full exercise library, suggest the next workout session. Consider which muscles were recently trained, which need more volume, and appropriate weights/reps.\n\n" +
      "Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n" +
      "{\n" +
      '  "sessionName": "Push Day",\n' +
      '  "exercises": [\n' +
      "    {\n" +
      '      "exerciseId": "...",\n' +
      '      "exerciseName": "Bench Press",\n' +
      '      "suggestedWeight": 65,\n' +
      '      "suggestedReps": 8,\n' +
      '      "suggestedSets": 3,\n' +
      '      "order": 0,\n' +
      '      "reasoning": "Primary chest movement for this push day."\n' +
      "    }\n" +
      "  ],\n" +
      '  "warmupSuggestion": "...",\n' +
      '  "focusArea": "..."\n' +
      "}\n\n" +
      "Rules:\n" +
      "- Choose exerciseId from the provided catalog (use the exact id string)\n" +
      "- Suggest 4-6 exercises for the session\n" +
      "- Vary muscle groups based on what was recently trained\n" +
      "- Escape any internal double quotes with backslash";

    const userData = JSON.stringify({
      recentSessions,
      exerciseCatalog,
    });

    const result = await callGemini(
      systemPrompt,
      userData,
      nextWorkoutResponseSchema,
      fallbackResponse,
    );

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    // The model's arithmetic is not trusted: every suggested weight is snapped
    // to one the user can actually load for that exercise's equipment.
    const equipmentById = new Map(allExercises.map((e) => [e.id, e.equipment]));
    const data: NextWorkoutResponse = {
      ...result.data,
      exercises: result.data.exercises.map((ex) => ({
        ...ex,
        suggestedWeight: snapWeight(
          ex.suggestedWeight,
          equipmentById.get(ex.exerciseId),
        ),
      })),
    };

    // Only validated successes are cached — never fallbacks.
    await setAiCache(cacheKey, data);

    return NextResponse.json({ data });
  } catch (error) {
    console.error("[NEXT_WORKOUT]", error);
    return NextResponse.json(
      { data: fallbackResponse, error: "Unable to complete analysis" },
      { status: 500 },
    );
  }
}
