import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";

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
  exercises: z.array(suggestedExerciseSchema).min(1),
  warmupSuggestion: z.string().trim().min(1),
  focusArea: z.string().trim().min(1),
});

type NextWorkoutResponse = z.infer<typeof nextWorkoutResponseSchema>;

const fallbackResponse: NextWorkoutResponse = {
  sessionName: "Suggested Workout",
  exercises: [],
  warmupSuggestion: "Complete more workouts to receive personalised next-workout suggestions.",
  focusArea: "Keep training consistently.",
};

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function GET() {
  try {
    const user = await getCurrentUser();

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

    const allExercises = await db.exercise.findMany({
      where: { userId: user.id },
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

    const exerciseCatalog = allExercises.map((e) => ({
      id: e.id,
      name: e.name,
      muscleGroup: e.primaryMuscleGroup,
      category: e.category,
    }));

    const systemPrompt = "You are a personal training coach. Based on the user's recent workouts and their full exercise library, suggest the next workout session. Consider which muscles were recently trained, which need more volume, and appropriate weights/reps.\n\n"
      + 'Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n'
      + '{\n'
      + '  "sessionName": "Push Day",\n'
      + '  "exercises": [\n'
      + '    {\n'
      + '      "exerciseId": "...",\n'
      + '      "exerciseName": "Bench Press",\n'
      + '      "suggestedWeight": 65,\n'
      + '      "suggestedReps": 8,\n'
      + '      "suggestedSets": 3,\n'
      + '      "order": 0,\n'
      + '      "reasoning": "Primary chest movement for this push day."\n'
      + '    }\n'
      + '  ],\n'
      + '  "warmupSuggestion": "...",\n'
      + '  "focusArea": "..."\n'
      + '}\n\n'
      + 'Rules:\n'
      + '- Choose exerciseId from the provided catalog (use the exact id string)\n'
      + '- Suggest 4-6 exercises for the session\n'
      + '- Vary muscle groups based on what was recently trained\n'
      + '- Escape any internal double quotes with backslash';

    const userData = JSON.stringify({
      recentSessions,
      exerciseCatalog,
    });

    const result = await callGemini(systemPrompt, userData, nextWorkoutResponseSchema, fallbackResponse);

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[NEXT_WORKOUT]", error);
    return NextResponse.json({ data: fallbackResponse, error: "Unable to complete analysis" }, { status: 500 });
  }
}