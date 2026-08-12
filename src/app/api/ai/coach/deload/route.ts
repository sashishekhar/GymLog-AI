import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";
import { toNumber, getSessionVolume } from "@/lib/training";
import { withRateLimit } from "@/lib/rate-limit";
import { aiCacheKey, getAiCache, setAiCache } from "@/lib/ai-cache";

const deloadResponseSchema = z.object({
  recommendDeload: z.boolean(),
  confidence: z.enum(["high", "medium", "low"]),
  reasoning: z.string().trim().min(1),
  deloadProtocol: z.string().trim().min(1),
  alternativeAdvice: z.string().trim().min(1),
});

type DeloadResponse = z.infer<typeof deloadResponseSchema>;

const fallbackResponse: DeloadResponse = {
  recommendDeload: false,
  confidence: "low",
  reasoning:
    "Track 3-4 weeks of consistent training to receive deload recommendations.",
  deloadProtocol: "Reduce volume by 40-60% while maintaining intensity.",
  alternativeAdvice:
    "Keep training as usual and check back after more consistent logging.",
};

export async function GET(request: Request) {
  // Cost control: sliding-window limit keyed on the Clerk id (no DB round-trip).
  const limited = await withRateLimit(request, {
    prefix: "ai:coach:deload",
  });
  if (limited) return limited;

  try {
    const user = await getCurrentUser();

    // Cache hit → serve the last result, skip the query + model call.
    const cacheKey = aiCacheKey("coach:deload", user.id);
    const cached = await getAiCache<DeloadResponse>(cacheKey);
    if (cached) return NextResponse.json({ data: cached });

    // Only the last 8 weeks of sessions feed the weekly-stats loop below, so
    // bound the query to 9 weeks (63 days) instead of loading all history.
    const nineWeeksAgo = new Date();
    nineWeeksAgo.setDate(nineWeeksAgo.getDate() - 63);

    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        completedAt: { gte: nineWeeksAgo },
      },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: true,
          },
        },
      },
      orderBy: { completedAt: "asc" },
      take: 200,
    });

    if (sessions.length < 4) {
      return NextResponse.json({ data: fallbackResponse });
    }

    // Calculate weekly stats for the last 8 weeks
    const weeklyStats: Array<{
      weekStart: string;
      volume: number;
      sessionCount: number;
      avgRpe: number | null;
    }> = [];

    const now = new Date();
    for (let w = 0; w < 8; w++) {
      const weekEnd = new Date(now);
      weekEnd.setDate(weekEnd.getDate() - w * 7);
      const weekStart = new Date(weekEnd);
      weekStart.setDate(weekStart.getDate() - 6);

      const weekSessions = sessions.filter((s) => {
        const d = s.completedAt ?? s.startedAt;
        return d >= weekStart && d <= weekEnd;
      });

      const volume = weekSessions.reduce(
        (acc, s) => acc + getSessionVolume(s),
        0,
      );
      const rpes = weekSessions.flatMap((s) =>
        s.workoutExercises.flatMap((we) =>
          we.sets.map((set) => toNumber(set.rpe)).filter((r) => r > 0),
        ),
      );
      const avgRpe =
        rpes.length > 0 ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;

      weeklyStats.push({
        weekStart: weekStart.toISOString().slice(0, 10),
        volume: Math.round(volume),
        sessionCount: weekSessions.length,
        avgRpe: avgRpe ? Math.round(avgRpe * 10) / 10 : null,
      });
    }

    const systemPrompt =
      "You are a sports science advisor. Analyze the user's training load over recent weeks and determine if a deload week is recommended. Consider: accumulated volume trend, training frequency, RPE trends, and lack of progress.\n\n" +
      "Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n" +
      "{\n" +
      '  "recommendDeload": false,\n' +
      '  "confidence": "high",\n' +
      '  "reasoning": "...",\n' +
      '  "deloadProtocol": "...",\n' +
      '  "alternativeAdvice": "..."\n' +
      "}\n\n" +
      "Rules:\n" +
      '- confidence must be "high", "medium", or "low"\n' +
      "- recommendDeload should be true if volume has dropped, RPE is high, or frequency has declined over 3+ weeks\n" +
      "- deloadProtocol: if deload recommended, suggest how to deload (volume reduction %)\n" +
      "- alternativeAdvice: if deload not needed, what to do instead";

    const userData = JSON.stringify({ weeklyStats });

    const result = await callGemini(
      systemPrompt,
      userData,
      deloadResponseSchema,
      fallbackResponse,
    );

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    // Only validated successes are cached — never fallbacks.
    await setAiCache(cacheKey, result.data);

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[DELOAD]", error);
    return NextResponse.json(
      { data: fallbackResponse, error: "Unable to complete analysis" },
      { status: 500 },
    );
  }
}
