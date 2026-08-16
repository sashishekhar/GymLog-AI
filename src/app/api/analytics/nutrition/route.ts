import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

function getStartDate(range: string): Date {
  const now = new Date();
  switch (range) {
    case "7d":
      now.setDate(now.getDate() - 7);
      break;
    case "30d":
      now.setDate(now.getDate() - 30);
      break;
    case "90d":
      now.setDate(now.getDate() - 90);
      break;
    case "1y":
      now.setFullYear(now.getFullYear() - 1);
      break;
    case "all":
    default:
      return new Date(0);
  }
  return now;
}

function formatDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatWeek(date: Date) {
  const year = date.getFullYear();
  const week = Math.ceil(
    ((date.getTime() - new Date(year, 0, 1).getTime()) / 86400000 +
      new Date(year, 0, 1).getDay() +
      1) /
      7,
  );
  return `${year}-W${week.toString().padStart(2, "0")}`;
}

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";

  const startDate = getStartDate(range);

  const meals = await db.meal.findMany({
    where: {
      userId: user.id,
      eatenAt: { gte: startDate },
    },
    include: {
      items: {
        include: {
          food: true,
        },
      },
    },
    orderBy: { eatenAt: "asc" },
    take: 500,
  });

  const dailyMap = new Map<
    string,
    { calories: number; protein: number; carbs: number; fat: number }
  >();
  const weeklyMap = new Map<
    string,
    { calories: number; protein: number; carbs: number; fat: number }
  >();

  meals.forEach((meal) => {
    const dayKey = formatDay(meal.eatenAt);
    const weekKey = formatWeek(meal.eatenAt);

    let dayEntry = dailyMap.get(dayKey);
    if (!dayEntry) {
      dayEntry = { calories: 0, protein: 0, carbs: 0, fat: 0 };
      dailyMap.set(dayKey, dayEntry);
    }

    let weekEntry = weeklyMap.get(weekKey);
    if (!weekEntry) {
      weekEntry = { calories: 0, protein: 0, carbs: 0, fat: 0 };
      weeklyMap.set(weekKey, weekEntry);
    }

    meal.items.forEach((item) => {
      const food = item.food;
      if (!food) return;

      const qty = Number(item.quantity);
      const calories = Number(food.calories) * qty;
      const protein = Number(food.proteinGrams) * qty;
      const carbs = Number(food.carbGrams) * qty;
      const fat = Number(food.fatGrams) * qty;

      dayEntry!.calories += calories;
      dayEntry!.protein += protein;
      dayEntry!.carbs += carbs;
      dayEntry!.fat += fat;

      weekEntry!.calories += calories;
      weekEntry!.protein += protein;
      weekEntry!.carbs += carbs;
      weekEntry!.fat += fat;
    });
  });

  const daily = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, macros]) => ({
      date,
      calories: Math.round(macros.calories),
      protein: Math.round(macros.protein * 10) / 10,
      carbs: Math.round(macros.carbs * 10) / 10,
      fat: Math.round(macros.fat * 10) / 10,
    }));

  const weekly = Array.from(weeklyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, macros]) => ({
      week,
      calories: Math.round(macros.calories),
      protein: Math.round(macros.protein * 10) / 10,
      carbs: Math.round(macros.carbs * 10) / 10,
      fat: Math.round(macros.fat * 10) / 10,
    }));

  const totalDays = daily.length || 1;
  const averages = {
    calories: Math.round(daily.reduce((a, d) => a + d.calories, 0) / totalDays),
    protein:
      Math.round((daily.reduce((a, d) => a + d.protein, 0) / totalDays) * 10) /
      10,
    carbs:
      Math.round((daily.reduce((a, d) => a + d.carbs, 0) / totalDays) * 10) /
      10,
    fat:
      Math.round((daily.reduce((a, d) => a + d.fat, 0) / totalDays) * 10) / 10,
  };

  return NextResponse.json({
    daily,
    weekly,
    averages,
  });
});
