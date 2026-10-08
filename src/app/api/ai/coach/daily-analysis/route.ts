import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";
import { toNumber, getSessionVolume } from "@/lib/training";
import { withRateLimit } from "@/lib/rate-limit";
import { dayKey, dayWindow, parseDateKey, requestTz } from "@/lib/user-time";
import { aiCacheKey, getAiCache, setAiCache } from "@/lib/ai-cache";

const dailyAnalysisSchema = z.object({
  summary: z.string().trim().min(1),
  strengths: z.array(z.string().trim().min(1)).max(3),
  areasForImprovement: z.array(z.string().trim().min(1)).max(3),
  recommendations: z.array(z.string().trim().min(1)).max(3),
  volumeAssessment: z.string().trim().min(1),
  intensityAssessment: z.string().trim().min(1),
  recoveryNotes: z.string().trim().min(1).optional(),
});

type DailyAnalysis = z.infer<typeof dailyAnalysisSchema>;

const fallbackAnalysis: DailyAnalysis = {
  summary: "Complete a workout today to receive your daily analysis.",
  strengths: [],
  areasForImprovement: [],
  recommendations: ["Log your first workout to get started."],
  volumeAssessment: "No workout data available for today.",
  intensityAssessment: "No workout data available for today.",
  recoveryNotes: undefined,
};

export async function GET(request: Request) {
  // Cost control: sliding-window limit keyed on the Clerk id
  const limited = await withRateLimit(request, {
    prefix: "ai:coach:daily-analysis",
  });
  if (limited) return limited;

  try {
    const user = await getCurrentUser();
    const url = new URL(request.url);
    // The USER'S calendar day (from `tz`). The old code parsed "2026-10-08"
    // as UTC midnight and then took server-local day bounds, so in India the
    // "day" ran 05:30 → 05:29 and early-morning workouts were missed.
    const tz = requestTz(request);
    const date =
      parseDateKey(url.searchParams.get("date")) ?? dayKey(new Date(), tz);
    const { start: startOfDay, end: endOfDay } = dayWindow(date, tz);

    // Cache key: user + the user's date
    const cacheKey = aiCacheKey("coach:daily-analysis", user.id, date);
    const cached = await getAiCache<DailyAnalysis>(cacheKey);
    if (cached) return NextResponse.json({ data: cached });

    // Fetch completed sessions for the target date
    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        completedAt: {
          gte: startOfDay,
          lt: endOfDay,
        },
      },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: {
              orderBy: { order: "asc" },
            },
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { startedAt: "asc" },
    });

    // Also fetch today's weight if available
    const weightLogs = await db.weightLog.findMany({
      where: {
        userId: user.id,
        loggedAt: {
          gte: startOfDay,
          lt: endOfDay,
        },
      },
      orderBy: { loggedAt: "desc" },
      take: 1,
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

    const systemPrompt = `You are an expert strength coach. Analyze this user's workout data for today (${startOfDay.toLocaleDateString()}).

Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:
{
  "summary": "...",
  "strengths": ["..."],
  "areasForImprovement": ["..."],
  "recommendations": ["..."],
  "volumeAssessment": "...",
  "intensityAssessment": "...",
  "recoveryNotes": "..."
}

Rules:
- summary: 2-3 sentences about today's workout performance
- strengths: max 3 things they did well today
- areasForImprovement: max 3 specific areas to improve for next time
- recommendations: max 3 actionable tips for tomorrow/future sessions
- volumeAssessment: one sentence about today's training volume (total kg moved)
- intensityAssessment: one sentence about today's training intensity (RPE, proximity to failure, weight progression)
- recoveryNotes: optional brief note on recovery/sleep/nutrition considerations based on today's work
- All string values must escape any internal double quotes with backslash`;

    const userData = JSON.stringify({
      analysisDate: date,
      sessionsCompleted: sessionsSummary.length,
      sessions: sessionsSummary,
      weightData: weightSummary,
    });

    const result = await callGemini(
      systemPrompt,
      userData,
      dailyAnalysisSchema,
      fallbackAnalysis,
    );

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    // Only validated successes are cached
    await setAiCache(cacheKey, result.data);

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[DAILY_ANALYSIS]", error);
    return NextResponse.json(
      { data: fallbackAnalysis, error: "Unable to complete analysis" },
      { status: 500 },
    );
  }
}
