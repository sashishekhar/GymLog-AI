"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

type MealItem = {
  id: string;
  quantity: number | string;
  food: {
    name: string;
    calories: number | string;
    proteinGrams: number | string;
    carbGrams: number | string;
    fatGrams: number | string;
  };
};

type Meal = {
  id: string;
  type: string;
  eatenAt: string;
  notes: string | null;
  items: MealItem[];
};

export function NutritionDashboard({ hasGeminiKey }: { hasGeminiKey: boolean }) {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [mealType, setMealType] = useState("BREAKFAST");
  const [mealTime, setMealTime] = useState(new Date().toISOString().slice(0, 16));
  const [statusMessage, setStatusMessage] = useState("");

  const loadData = useCallback(async () => {
    const mealsResponse = await fetch(`/api/nutrition/meals?date=${selectedDate}`);
    if (!mealsResponse.ok) {
      setStatusMessage("Unable to load meals for the selected date.");
      return;
    }

    setMeals(await mealsResponse.json());
  }, [selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const summary = useMemo(() => {
    return meals.reduce(
      (totals, meal) => {
        meal.items.forEach((item) => {
          const quantity = Number(item.quantity || 0);
          const food = item.food;
          totals.calories += Number(food.calories || 0) * quantity;
          totals.protein += Number(food.proteinGrams || 0) * quantity;
          totals.carbs += Number(food.carbGrams || 0) * quantity;
          totals.fat += Number(food.fatGrams || 0) * quantity;
        });

        return totals;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );
  }, [meals]);

  const handleLogMeal = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!description.trim()) {
      setStatusMessage("Please describe your meal before logging it.");
      return;
    }

    const response = await fetch("/api/nutrition/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: mealType,
        eatenAt: new Date(mealTime).toISOString(),
        description,
      }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      
      // FIX: Check if the error is a Zod validation object and flatten it into a string
      if (body?.error && typeof body.error === "object") {
        const messages = Object.entries(body.error)
          .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : String(msgs)}`)
          .join(" | ");
        setStatusMessage(messages || "Validation failed.");
      } else {
        setStatusMessage(
          body?.error || "Could not analyze and log the meal. Ensure Gemini credentials are configured."
        );
      }
      return;
    }

    setDescription("");
    setMealType("BREAKFAST");
    setMealTime(new Date().toISOString().slice(0, 16));
    setStatusMessage("Meal logged and analyzed.");
    await loadData();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3">
        <Link href="/dashboard" className="text-sm font-medium text-primary hover:underline">
          ← Back to home
        </Link>
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-muted-foreground">
            Phase 4
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Nutrition tracking
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            Track meals, calories, and macro totals for the day.
          </p>
        </div>
      </div>

      {statusMessage ? (
        <div className="rounded-lg border border-border/70 bg-muted/40 px-4 py-3 text-sm text-foreground">
          {statusMessage}
        </div>
      ) : null}

      <div className="grid gap-6">
        <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-xl font-semibold">Log a meal</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Describe your meal in plain language and Gemini will estimate the macros.
            </p>
          </div>
          <form className="space-y-4" onSubmit={handleLogMeal}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-foreground">
                Meal type
                <select
                  value={mealType}
                  onChange={(event) => setMealType(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
                >
                  <option value="BREAKFAST">Breakfast</option>
                  <option value="LUNCH">Lunch</option>
                  <option value="DINNER">Dinner</option>
                  <option value="SNACK">Snack</option>
                </select>
              </label>
              <label className="text-sm font-medium text-foreground">
                Time
                <input
                  type="datetime-local"
                  value={mealTime}
                  onChange={(event) => setMealTime(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
                />
              </label>
            </div>

            <label className="text-sm font-medium text-foreground">
              Meal description
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="mt-1 min-h-40 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
                placeholder="Example: Grilled chicken salad with mixed greens, avocado, tomatoes, feta cheese, olive oil dressing, and a side of quinoa."
              />
            </label>

            <Button type="submit" disabled={!hasGeminiKey}>
              Analyze and log meal
            </Button>
          </form>
        </section>
      </div>

      <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Daily nutrition overview</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Review your totals for the selected day.
            </p>
          </div>
          <label className="text-sm font-medium text-foreground">
            Date
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="ml-2 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Calories</p>
            <p className="mt-2 text-2xl font-semibold">{summary.calories.toFixed(0)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Protein</p>
            <p className="mt-2 text-2xl font-semibold">{summary.protein.toFixed(0)} g</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Carbs</p>
            <p className="mt-2 text-2xl font-semibold">{summary.carbs.toFixed(0)} g</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Fat</p>
            <p className="mt-2 text-2xl font-semibold">{summary.fat.toFixed(0)} g</p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {meals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">
              No meals logged for this day yet.
            </div>
          ) : (
            meals.map((meal) => (
              <div key={meal.id} className="rounded-xl border border-border/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{meal.type}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {new Date(meal.eatenAt).toLocaleString(undefined, {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                    {meal.notes ? (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                        {String(meal.notes)}
                      </p>
                    ) : null}
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {meal.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between rounded-lg bg-muted/20 px-3 py-2 text-sm">
                      <span>{item.food.name}</span>
                      <span className="text-muted-foreground">{String(item.quantity)} serving(s)</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}