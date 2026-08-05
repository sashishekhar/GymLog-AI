import { NextResponse } from 'next/server';

import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatMonth(date: Date) {
  return date.toISOString().slice(0, 7);
}

function getSessionVolume(session: { workoutExercises: Array<{ sets: Array<{ weightKg: unknown; reps: unknown }> }> }) {
  return session.workoutExercises.reduce((acc, workoutExercise) => {
    return (
      acc +
      workoutExercise.sets.reduce((setAcc, set) => {
        const weight = toNumber(set.weightKg);
        const reps = toNumber(set.reps);
        return setAcc + weight * reps;
      }, 0)
    );
  }, 0);
}

export async function GET() {
  try {
    const user = await getCurrentUser();

    const sessions = await db.workoutSession.findMany({
      where: {
        userId: user.id,
      },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: true,
          },
        },
      },
      orderBy: { startedAt: 'asc' },
    });

    const weightLogs = await db.weightLog.findMany({
      where: { userId: user.id },
      orderBy: { loggedAt: 'desc' },
      take: 10,
    });

    const measurements = await db.bodyMeasurement.findMany({
      where: { userId: user.id },
      orderBy: { loggedAt: 'desc' },
      take: 10,
    });

    const weeklyVolumeByDay = new Map<string, number>();
    const monthlyVolumeByMonth = new Map<string, number>();
    const exerciseFrequency = new Map<string, number>();

    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);

    const recentSessions = sessions.filter((session) => {
      const completedAt = session.completedAt ?? session.startedAt;
      return completedAt >= weekStart;
    });

    recentSessions.forEach((session) => {
      const completedAt = session.completedAt ?? session.startedAt;
      const dayKey = formatDay(completedAt);
      const dayVolume = getSessionVolume(session);

      weeklyVolumeByDay.set(dayKey, (weeklyVolumeByDay.get(dayKey) ?? 0) + dayVolume);
    });

    sessions.forEach((session) => {
      const completedAt = session.completedAt ?? session.startedAt;
      const monthKey = formatMonth(completedAt);
      const monthVolume = getSessionVolume(session);

      monthlyVolumeByMonth.set(monthKey, (monthlyVolumeByMonth.get(monthKey) ?? 0) + monthVolume);

      session.workoutExercises.forEach((workoutExercise) => {
        const name = workoutExercise.exercise?.name ?? 'Unknown';
        exerciseFrequency.set(name, (exerciseFrequency.get(name) ?? 0) + 1);
      });
    });

    const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - (6 - index));
      const key = formatDay(date);
      return {
        label: date.toLocaleDateString(undefined, { weekday: 'short' }),
        volume: weeklyVolumeByDay.get(key) ?? 0,
      };
    });

    const monthlyTrend = Array.from(monthlyVolumeByMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, volume]) => ({
        label: month,
        volume,
      }));

    const topExercises = Array.from(exerciseFrequency.entries())
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([exercise, count]) => ({ exercise, count }));

    const latestWeight = weightLogs[0] ?? null;
    const latestMeasurement = measurements[0] ?? null;

    return NextResponse.json({
      completedSessions: sessions.length,
      weeklyTrend,
      monthlyTrend,
      topExercises,
      latestWeight,
      latestMeasurement,
      totalVolume: sessions.reduce((acc, session) => acc + getSessionVolume(session), 0),
    });
  } catch (error) {
    console.error('[ANALYTICS_OVERVIEW]', error);
    return NextResponse.json({ error: 'Unable to load analytics' }, { status: 500 });
  }
}
