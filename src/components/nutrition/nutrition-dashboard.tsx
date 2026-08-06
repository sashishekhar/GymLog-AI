"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { GlassStat } from "@/components/ui/glass-stat";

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

export function NutritionDashboard({
  hasGeminiKey,
}: {
  hasGeminiKey: boolean;
}) {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [description, setDescription] = useState("");
  const [mealType, setMealType] = useState("BREAKFAST");
  const [mealTime, setMealTime] = useState(
    new Date().toISOString().slice(0, 16),
  );
  const [statusMessage, setStatusMessage] = useState("");

  const loadData = useCallback(async () => {
    const mealsResponse = await fetch(
      `/api/nutrition/meals?date=${selectedDate}`,
    );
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
          .map(
            ([field, msgs]) =>
              `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : String(msgs)}`,
          )
          .join(" | ");
        setStatusMessage(messages || "Validation failed.");
      } else {
        setStatusMessage(
          body?.error ||
            "Could not analyze and log the meal. Ensure Gemini credentials are configured.",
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

  const inputClasses =
    "w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]";

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <Link
          href="/dashboard"
          className="text-sm font-semibold text-[#eeff00] transition hover:opacity-80"
        >
          ← Back to dashboard
        </Link>
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
            Fuel tracker
          </p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Nutrition tracking
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8] sm:text-base">
            Track meals, calories, and macro totals for the day.
          </p>
        </div>
      </div>

      {statusMessage ? (
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-[#94a3b8]">
          {statusMessage}
        </div>
      ) : null}

      {/* Log a meal */}
      <section className="rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md">
        <div className="mb-4">
          <h2 className="font-heading text-xl font-bold tracking-tight text-white">
            Log a meal
          </h2>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Describe your meal in plain language and Gemini will estimate the
            macros.
          </p>
        </div>
        <form className="space-y-4" onSubmit={handleLogMeal}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-white">
              Meal type
              <select
                value={mealType}
                onChange={(event) => setMealType(event.target.value)}
                className={`mt-1 ${inputClasses}`}
              >
                <option value="BREAKFAST">Breakfast</option>
                <option value="LUNCH">Lunch</option>
                <option value="DINNER">Dinner</option>
                <option value="SNACK">Snack</option>
              </select>
            </label>
            <label className="text-sm font-medium text-white">
              Time
              <input
                type="datetime-local"
                value={mealTime}
                onChange={(event) => setMealTime(event.target.value)}
                className={`mt-1 ${inputClasses}`}
              />
            </label>
          </div>

          <label className="text-sm font-medium text-white">
            Meal description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={`mt-1 min-h-40 ${inputClasses}`}
              placeholder="Example: Grilled chicken salad with mixed greens, avocado, tomatoes, feta cheese, olive oil dressing, and a side of quinoa."
            />
          </label>

          <button
            type="submit"
            disabled={!hasGeminiKey}
            className="glass-button-lime inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            Analyze and log meal
          </button>
          {!hasGeminiKey && (
            <p className="text-xs text-[#475569]">
              Gemini API key is not configured — meal logging is disabled.
            </p>
          )}
        </form>
      </section>

      {/* Daily overview */}
      <section className="rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold tracking-tight text-white">
              Daily nutrition overview
            </h2>
            <p className="mt-1 text-sm text-[#94a3b8]">
              Review your totals for the selected day.
            </p>
          </div>
          <label className="text-sm font-medium text-white">
            Date
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className={`ml-2 ${inputClasses} py-2!`}
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <GlassStat
            label="CALORIES"
            value={summary.calories.toFixed(0)}
            hover={false}
          />
          <GlassStat
            label="PROTEIN"
            value={`${summary.protein.toFixed(0)} g`}
            hover={false}
          />
          <GlassStat
            label="CARBS"
            value={`${summary.carbs.toFixed(0)} g`}
            hover={false}
          />
          <GlassStat
            label="FAT"
            value={`${summary.fat.toFixed(0)} g`}
            hover={false}
          />
        </div>

        <div className="mt-6 space-y-3">
          {meals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-[#475569]">
              No meals logged for this day yet.
            </div>
          ) : (
            meals.map((meal) => (
              <div
                key={meal.id}
                className="rounded-xl border border-white/10 bg-white/5 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-heading font-semibold text-white">
                      {meal.type.charAt(0) + meal.type.slice(1).toLowerCase()}
                    </h3>
                    <p className="mt-1 text-sm text-[#475569]">
                      {new Date(meal.eatenAt).toLocaleString(undefined, {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                    {meal.notes ? (
                      <p className="mt-2 text-sm whitespace-pre-wrap text-[#94a3b8]">
                        {String(meal.notes)}
                      </p>
                    ) : null}
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {meal.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm"
                    >
                      <span className="text-white">{item.food.name}</span>
                      <span className="text-[#94a3b8]">
                        {String(item.quantity)} serving(s)
                      </span>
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
