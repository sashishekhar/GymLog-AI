import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { toNumber } from "@/lib/training";
import {
  dayKey,
  dayKeysBetween,
  daysInRange,
  parseAnalyticsParams,
  weekKey,
} from "@/lib/analytics-time";
import { ANALYTICS_ROW_LIMIT } from "@/lib/analytics-server";
import type {
  Bucket,
  Macros,
  NutritionPayload,
  NutritionPoint,
} from "@/lib/analytics-types";

const zero = (): Macros => ({ calories: 0, protein: 0, carbs: 0, fat: 0 });
const round1 = (n: number) => Math.round(n * 10) / 10;

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { range, tz, now, start } = parseAnalyticsParams(request);

  const meals = await db.meal.findMany({
    where: { userId: user.id, ...(start ? { eatenAt: { gte: start } } : {}) },
    select: {
      eatenAt: true,
      items: {
        select: {
          quantity: true,
          food: {
            select: {
              calories: true,
              proteinGrams: true,
              carbGrams: true,
              fatGrams: true,
            },
          },
        },
      },
    },
    orderBy: { eatenAt: "desc" },
    // Several meals a day for a year is well over the old cap of 500, which
    // silently dropped the oldest months from "Last year".
    take: ANALYTICS_ROW_LIMIT * 3,
  });

  // Daily totals keyed on the USER'S calendar day.
  const daily = new Map<string, Macros>();
  for (const meal of meals) {
    const key = dayKey(meal.eatenAt, tz);
    const day = daily.get(key) ?? zero();
    for (const item of meal.items) {
      const qty = toNumber(item.quantity);
      day.calories += toNumber(item.food.calories) * qty;
      day.protein += toNumber(item.food.proteinGrams) * qty;
      day.carbs += toNumber(item.food.carbGrams) * qty;
      day.fat += toNumber(item.food.fatGrams) * qty;
    }
    daily.set(key, day);
  }

  const rangeFrom =
    start ?? (meals.length ? meals[meals.length - 1].eatenAt : now);
  const bucket: Bucket = range === "7d" || range === "30d" ? "day" : "week";

  // Group logged days into buckets; unlogged days stay out of every average.
  const groups = new Map<string, Macros[]>();
  const keys: string[] = [];
  for (const day of dayKeysBetween(rangeFrom, now, tz)) {
    const key =
      bucket === "day" ? day : weekKey(new Date(`${day}T12:00:00Z`), 0);
    if (!groups.has(key)) {
      groups.set(key, []);
      keys.push(key);
    }
    const logged = daily.get(day);
    if (logged) groups.get(key)!.push(logged);
  }

  const average = (days: Macros[]): Macros => {
    const total = days.reduce(
      (acc, d) => ({
        calories: acc.calories + d.calories,
        protein: acc.protein + d.protein,
        carbs: acc.carbs + d.carbs,
        fat: acc.fat + d.fat,
      }),
      zero(),
    );
    const n = Math.max(1, days.length);
    return {
      calories: Math.round(total.calories / n),
      protein: round1(total.protein / n),
      carbs: round1(total.carbs / n),
      fat: round1(total.fat / n),
    };
  };

  const series: NutritionPoint[] = keys.map((key) => {
    const days = groups.get(key)!;
    if (days.length === 0) {
      return {
        key,
        loggedDays: 0,
        calories: null,
        protein: null,
        carbs: null,
        fat: null,
      };
    }
    return { key, loggedDays: days.length, ...average(days) };
  });

  const loggedDays = Array.from(groups.values()).flat();

  return NextResponse.json({
    bucket,
    series,
    averages: average(loggedDays),
    loggedDays: loggedDays.length,
    rangeDays: daysInRange(rangeFrom, now, tz),
  } satisfies NutritionPayload);
});
