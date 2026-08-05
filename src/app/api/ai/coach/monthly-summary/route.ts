import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callGemini } from "@/lib/ai";

const monthlySummarySchema = z.object({
  month: z.string().trim().min(1),
  title: z.string().trim().min(1),
  overallAssessment: z.string().trim().min(1),
  workoutStats: z.object({
    totalSessions: z.number().nonnegative(),
    totalVolume: z.number().nonnegative(),
    avgVolumePerSession: z.number().nonnegative(),
    mostTrainedMuscleGroup: z.string().trim().min(1),
    consistencyScore: z.number().min(0).max(100),
  }),
  nutritionStats: z.object({
    avgDailyCalories: z.number().nonnegative(),
    avgProteinG: z.number().nonnegative(),
    avgCarbsG: z.number().nonnegative(),
    avgFatG: z.number().nonnegative(),
    assessment: z.string().trim().min(1),
  }),
  bodyChanges: z.object({
    weightChange: z.number(),
    measurementChanges: z.string().trim().min(1),
    assessment: z.string().trim().min(1),
  }),
  prsSet: z.number().nonnegative(),
  achievements: z.array(z.string().trim().min(1)),
  recommendations: z.array(z.string().trim().min(1)),
  nextMonthFocus: z.string().trim().min(1),
});

type MonthlySummary = z.infer<typeof monthlySummarySchema>;

const fallbackResponse: MonthlySummary = {
  month: new Date().toISOString().slice(0, 7),
  title: "Monthly Progress Summary",
  overallAssessment: "Not enough data for a comprehensive monthly summary. Log workouts consistently to receive monthly reports.",
  workoutStats: { totalSessions: 0, totalVolume: 0, avgVolumePerSession: 0, mostTrainedMuscleGroup: "N/A", consistencyScore: 0 },
  nutritionStats: { avgDailyCalories: 0, avgProteinG: 0, avgCarbsG: 0, avgFatG: 0, assessment: "No nutrition data logged." },
  bodyChanges: { weightChange: 0, measurementChanges: "No measurements taken.", assessment: "No body data available." },
  prsSet: 0,
  achievements: [],
  recommendations: ["Log your workouts consistently."],
  nextMonthFocus: "Build consistency.",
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

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    const url = new URL(request.url);
    const month = url.searchParams.get("month") ?? new Date().toISOString().slice(0, 7);

    const monthStart = new Date(month + "-01T00:00:00.000Z");
    const monthEnd = new Date(monthStart);
    monthEnd.setMonth(monthEnd.getMonth() + 1);

    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        completedAt: { gte: monthStart, lt: monthEnd },
      },
      include: {
        workoutExercises: {
          include: { exercise: true, sets: true },
        },
      },
      orderBy: { completedAt: "asc" },
    });

    const weightLogs = await db.weightLog.findMany({
      where: { userId: user.id, loggedAt: { gte: monthStart, lt: monthEnd } },
      orderBy: { loggedAt: "asc" },
    });

    const meals = await db.meal.findMany({
      where: { userId: user.id, eatenAt: { gte: monthStart, lt: monthEnd } },
      include: {
        items: { include: { food: true } },
      },
      orderBy: { eatenAt: "asc" },
    });

    if (sessions.length === 0) {
      return NextResponse.json({ data: fallbackResponse });
    }

    // Compute workout stats
    const totalVolume = sessions.reduce((acc, s) => acc + getSessionVolume(s), 0);
    const muscleFrequency = new Map<string, number>();
    sessions.forEach((s) =>
      s.workoutExercises.forEach((we) => {
        const mg = we.exercise?.primaryMuscleGroup ?? "Unknown";
        muscleFrequency.set(mg, (muscleFrequency.get(mg) ?? 0) + 1);
      }),
    );
    const mostTrainedMuscle = Array.from(muscleFrequency.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "N/A";

    // Compute nutrition stats
    const mealDays = new Set(meals.map((m) => m.eatenAt.toISOString().slice(0, 10)));
    const dayCount = Math.max(mealDays.size, 1);
    const totalCals = meals.reduce((acc, m) => acc + m.items.reduce((iAcc, item) => iAcc + toNumber(item.food.calories) * toNumber(item.quantity), 0), 0);
    const totalProtein = meals.reduce((acc, m) => acc + m.items.reduce((iAcc, item) => iAcc + toNumber(item.food.proteinGrams) * toNumber(item.quantity), 0), 0);
    const totalCarbs = meals.reduce((acc, m) => acc + m.items.reduce((iAcc, item) => iAcc + toNumber(item.food.carbGrams) * toNumber(item.quantity), 0), 0);
    const totalFat = meals.reduce((acc, m) => acc + m.items.reduce((iAcc, item) => iAcc + toNumber(item.food.fatGrams) * toNumber(item.quantity), 0), 0);

    // Body changes
    const weightChange = weightLogs.length >= 2
      ? toNumber(weightLogs[weightLogs.length - 1].weightKg) - toNumber(weightLogs[0].weightKg)
      : 0;

    const systemPrompt = "You are a fitness progress reporter. Create a comprehensive monthly training summary. Highlight key achievements, trends, and areas for improvement.\n\n"
      + 'Return a JSON object with exactly this structure — no markdown, no extra text, only the JSON object:\n'
      + '{\n'
      + '  "month": "2026-07",\n'
      + '  "title": "Solid Progress in July",\n'
      + '  "overallAssessment": "...",\n'
      + '  "workoutStats": {\n'
      + '    "totalSessions": 12,\n'
      + '    "totalVolume": 50000,\n'
      + '    "avgVolumePerSession": 4166,\n'
      + '    "mostTrainedMuscleGroup": "Chest",\n'
      + '    "consistencyScore": 85\n'
      + '  },\n'
      + '  "nutritionStats": {\n'
      + '    "avgDailyCalories": 2200,\n'
      + '    "avgProteinG": 120,\n'
      + '    "avgCarbsG": 250,\n'
      + '    "avgFatG": 70,\n'
      + '    "assessment": "..."\n'
      + '  },\n'
      + '  "bodyChanges": {\n'
      + '    "weightChange": 0.5,\n'
      + '    "measurementChanges": "...",\n'
      + '    "assessment": "..."\n'
      + '  },\n'
      + '  "prsSet": 3,\n'
      + '  "achievements": ["..."],\n'
      + '  "recommendations": ["..."],\n'
      + '  "nextMonthFocus": "..."\n'
      + '}\n\n'
      + 'Rules:\n'
      + '- Include real numbers from the data provided\n'
      + 'Achievements: highlight progress in weights lifted, consistency, or volume\n'
      + '- recommendations: 2-3 actionable items\n'
      + '- Escape any internal double quotes with backslash';

    const userData = JSON.stringify({
      month,
      sessionsCompleted: sessions.length,
      totalVolume: Math.round(totalVolume),
      avgVolumePerSession: Math.round(totalVolume / sessions.length),
      mostTrainedMuscle,
      consistencyScore: Math.round((sessions.length / 16) * 100),
      avgDailyCalories: Math.round(totalCals / dayCount),
      avgProteinG: Math.round(totalProtein / dayCount),
      avgCarbsG: Math.round(totalCarbs / dayCount),
      avgFatG: Math.round(totalFat / dayCount),
      weightChange: Math.round(weightChange * 100) / 100,
      weightLogs: weightLogs.map((wl) => ({ date: wl.loggedAt.toISOString().slice(0, 10), weightKg: toNumber(wl.weightKg) })),
    });

    const result = await callGemini(systemPrompt, userData, monthlySummarySchema, fallbackResponse);

    if (!result.success) {
      return NextResponse.json({ data: result.fallback, error: result.error });
    }

    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("[MONTHLY_SUMMARY]", error);
    return NextResponse.json({ data: fallbackResponse, error: "Unable to complete analysis" }, { status: 500 });
  }
}