import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";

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
  reasoning: "Track 3-4 weeks of consistent training to receive deload recommendations.",
  deloadProtocol: "Reduce volume by 40-60% while maintaining intensity.",
  alternativeAdvice: "Keep training as usual and check back after more consistent logging.",
};

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getSessionVolume(session: {
  workoutExercises: Array<{ sets: Array<{ weightKg: unknown; reps: unknown }> }>;
}) {
  return session.workoutExercises.reduce((acc, we) => {
    return acc + we.sets.reduce((setAcc, set) => {
      return setAcc + toNumber(set.weightKg) * toNumber(set.reps);
    }, 0);
  }, 0);
}

export async function GET() {
  try {
    const user = await getCurrentUser();

    const sessions = await db.workoutSession.findMany({
      where: { userId: user.id, status: "COMPLETED" },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: true,
          },
        },
      },
      orderBy: { completedAt: "asc" },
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

      const volume = weekSessions.reduce((acc, s) => acc + getSessionVolume(s), 0);
      const rpes = weekSessions.flatMap((s) =>
        s.workoutExercises.flatMap((we) => we.sets.map((set) => toNumber(set.rpe)).filter((r) => r > 0)),
      );
      const avgRpe = rpes.length > 0 ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;

      weeklyStats.push({
        weekStart: weekStart.toISOString().slice(0, 10),
        volume: Math.round(volume),
        sessionCount: weekSessions.length,
        avgRpe: avgRpe ? Math.round(avgRpe * 10) / 10 : null,
      });
    }

    const systemPrompt = "You are a sports science advisor. Analyze the user's training load over recent weeks and determine if a deload week is recommended. Consider: accumulated volume trend, training frequency, RPE trends, and lack of progress.\n\n"
      + 'Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n'
      + '{\n'
      + '  "recommendDeload": false,\n'
      + '  "confidence": "high",\n'
      + '  "reasoning": "...",\n'
      + '  "deloadProtocol": "...",\n'
      + '  "alternativeAdvice": "..."\n'
      + '}\n\n'
      + 'Rules:\n'
      + '- confidence must be "high", "medium", or "low"\n'
      + '- recommendDeload should be true if volume has dropped, RPE is high, or frequency has declined over 3+ weeks\n'
      + '- deloadProtocol: if deload recommended, suggest how to deload (volume reduction %)\n'
      + '- alternativeAdvice: if deload not needed, what to do instead';

    const userData = JSON.stringify({ weeklyStats });

    const result = await callGemini(systemPrompt, userData, deloadResponseSchema, fallbackResponse);

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[DELOAD]", error);
    return NextResponse.json({ data: fallbackResponse, error: "Unable to complete analysis" }, { status: 500 });
  }
}