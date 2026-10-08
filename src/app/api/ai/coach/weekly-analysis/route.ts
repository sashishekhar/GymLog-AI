import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";
import { toNumber, getSessionVolume } from "@/lib/training";
import { withRateLimit } from "@/lib/rate-limit";
import { dayKey, dayWindow, requestTz } from "@/lib/user-time";
import { aiCacheKey, getAiCache, setAiCache } from "@/lib/ai-cache";

const weeklyAnalysisSchema = z.object({
  summary: z.string().trim().min(1),
  strengths: z.array(z.string().trim().min(1)),
  weaknesses: z.array(z.string().trim().min(1)),
  recommendations: z.array(z.string().trim().min(1)),
  consistencyScore: z.number().min(0).max(100),
  volumeTrend: z.enum(["increasing", "decreasing", "stable"]),
  intensityAssessment: z.string().trim().min(1),
});

type WeeklyAnalysis = z.infer<typeof weeklyAnalysisSchema>;

const fallbackAnalysis: WeeklyAnalysis = {
  summary: "Complete a few workouts to receive a weekly analysis.",
  strengths: [],
  weaknesses: [],
  recommendations: ["Log your first few workouts to get started."],
  consistencyScore: 0,
  volumeTrend: "stable",
  intensityAssessment: "Not enough data to assess intensity yet.",
};

export async function GET(request: Request) {
  // Cost control: sliding-window limit keyed on the Clerk id (no DB round-trip).
  const limited = await withRateLimit(request, {
    prefix: "ai:coach:weekly-analysis",
  });
  if (limited) return limited;

  try {
    const user = await getCurrentUser();
    const url = new URL(request.url);
    const days = Math.min(
      Math.max(parseInt(url.searchParams.get("days") ?? "7", 10) || 7, 1),
      90,
    );

    // `days` calendar days back from the start of the USER'S today.
    const tz = requestTz(request);
    const start = new Date(
      dayWindow(dayKey(new Date(), tz), tz).start.getTime() - days * 86_400_000,
    );

    // Cache hit → serve the last analysis for this exact window (keyed on the
    // CLAMPED days + window start date, so `days=7`, `days=07` and a missing
    // `days` all share one entry), skipping the queries + model call below.
    const cacheKey = aiCacheKey(
      "coach:weekly-analysis",
      user.id,
      days,
      start.toISOString().slice(0, 10),
    );
    const cached = await getAiCache<WeeklyAnalysis>(cacheKey);
    if (cached) return NextResponse.json({ data: cached });

    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        completedAt: { gte: start },
      },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: true,
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { startedAt: "asc" },
    });

    const weightLogs = await db.weightLog.findMany({
      where: { userId: user.id, loggedAt: { gte: start } },
      orderBy: { loggedAt: "desc" },
      take: 5,
    });

    if (sessions.length === 0) {
      return NextResponse.json({ data: fallbackAnalysis });
    }

    const sessionsSummary = sessions.map((session) => ({
      name: session.name,
      date: (session.completedAt ?? session.startedAt)
        .toISOString()
        .slice(0, 10),
      durationSeconds: session.durationSeconds,
      volume: getSessionVolume(session),
      exercises: session.workoutExercises.map((we) => ({
        name: we.exercise?.name ?? "Unknown",
        category: we.exercise?.category ?? "STRENGTH",
        muscleGroup: we.exercise?.primaryMuscleGroup ?? null,
        sets: we.sets.map((s) => ({
          weightKg: toNumber(s.weightKg),
          reps: s.reps ?? 0,
          rpe: s.rpe ? toNumber(s.rpe) : null,
          isWarmup: s.isWarmup,
        })),
      })),
    }));

    const weightSummary = weightLogs.map((wl) => ({
      date: wl.loggedAt.toISOString().slice(0, 10),
      weightKg: toNumber(wl.weightKg),
    }));

    const systemPrompt = `You are an expert strength coach. Analyze this user's training data for the past ${days} days.

Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:
{
  "summary": "...",
  "strengths": ["..."],
  "weaknesses": ["..."],
  "recommendations": ["..."],
  "consistencyScore": 0,
  "volumeTrend": "increasing",
  "intensityAssessment": "..."
}

Rules:
- summary: 2-3 sentences about their week
- strengths: max 3 things they did well
- weaknesses: max 3 areas to improve
- recommendations: max 3 actionable tips
- consistencyScore: 0-100 based on how regularly they trained
- volumeTrend: "increasing", "decreasing", or "stable"
- intensityAssessment: one sentence about their training intensity
- All string values must escape any internal double quotes with backslash`;

    const userData = JSON.stringify({
      analysisPeriodDays: days,
      sessionsCompleted: sessionsSummary.length,
      sessions: sessionsSummary,
      weightData: weightSummary,
    });

    const result = await callGemini(
      systemPrompt,
      userData,
      weeklyAnalysisSchema,
      fallbackAnalysis,
    );

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    // Only validated successes are cached — never fallbacks.
    await setAiCache(cacheKey, result.data);

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[WEEKLY_ANALYSIS]", error);
    return NextResponse.json(
      { data: fallbackAnalysis, error: "Unable to complete analysis" },
      { status: 500 },
    );
  }
}
