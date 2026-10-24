"use client";

import { Bookmark, Pencil, Trash2 } from "lucide-react";

import {
  MealComposer,
  type MealSubmission,
} from "@/components/nutrition/meal-composer";

export type MealItem = {
  id: string;
  quantity: number | string;
  grams: number | string | null;
  label: string | null;
  food: {
    name: string;
    source: string;
    calories: number | string;
    proteinGrams: number | string;
    carbGrams: number | string;
    fatGrams: number | string;
  };
};

export type Meal = {
  id: string;
  type: string;
  eatenAt: string;
  notes: string | null;
  items: MealItem[];
};

/** The description part of a meal's notes ("Description: …", plus an
 *  "Analysis:" block on meals logged before the nutrition engine). */
export function mealDescription(notes: string | null): string {
  return (notes ?? "")
    .replace(/^Description:\s*/, "")
    .split("\n\nAnalysis:")[0]
    .trim();
}

export function itemMacros(item: MealItem) {
  const q = Number(item.quantity || 0);
  return {
    calories: Number(item.food.calories || 0) * q,
    protein: Number(item.food.proteinGrams || 0) * q,
    carbs: Number(item.food.carbGrams || 0) * q,
    fat: Number(item.food.fatGrams || 0) * q,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function MealCard({
  meal,
  editing,
  saving,
  onEdit,
  onCancelEdit,
  onSave,
  onDelete,
  onSaveAsRegular,
}: {
  meal: Meal;
  editing: boolean;
  saving: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (meal: MealSubmission) => void;
  onDelete: () => void;
  onSaveAsRegular: () => void;
}) {
  const description = mealDescription(meal.notes);
  const totals = meal.items.reduce(
    (acc, item) => {
      const m = itemMacros(item);
      return {
        calories: acc.calories + m.calories,
        protein: acc.protein + m.protein,
      };
    },
    { calories: 0, protein: 0 },
  );
  // Only meals logged with grams and reference numbers can be replayed.
  const replayable =
    meal.items.length > 0 &&
    meal.items.every(
      (item) => item.grams !== null && item.food.source !== "LEGACY",
    );
  const eatenAt = new Date(meal.eatenAt);

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-heading font-semibold text-white">
            {meal.type.charAt(0) + meal.type.slice(1).toLowerCase()}
            <span className="ml-2 text-sm font-normal text-[#94a3b8]">
              {eatenAt.toLocaleTimeString(undefined, {
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          </h3>
          {!editing && description && (
            <p className="mt-1 text-sm text-[#94a3b8]">{description}</p>
          )}
        </div>
        {!editing && (
          <div className="flex items-center gap-1">
            <p className="mr-2 text-sm text-white">
              <span className="font-semibold">
                {Math.round(totals.calories)}
              </span>
              <span className="text-[#94a3b8]"> kcal · </span>
              <span className="font-semibold">
                {Math.round(totals.protein)}
              </span>
              <span className="text-[#94a3b8]"> g P</span>
            </p>
            {replayable && (
              <button
                type="button"
                onClick={onSaveAsRegular}
                aria-label="Save as a regular meal"
                title="Save as a regular meal"
                className="cursor-pointer rounded-lg p-1.5 text-[#94a3b8] transition hover:bg-white/5 hover:text-[#eeff00]"
              >
                <Bookmark className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit meal"
              className="cursor-pointer rounded-lg p-1.5 text-[#94a3b8] transition hover:bg-white/5 hover:text-[#eeff00]"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete meal"
              className="cursor-pointer rounded-lg p-1.5 text-[#94a3b8] transition hover:bg-red-500/10 hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <div className="mt-4">
          <MealComposer
            mode="edit"
            initial={{
              type: meal.type,
              date: `${eatenAt.getFullYear()}-${pad(eatenAt.getMonth() + 1)}-${pad(eatenAt.getDate())}`,
              time: `${pad(eatenAt.getHours())}:${pad(eatenAt.getMinutes())}`,
              description,
            }}
            onSubmit={onSave}
            submitting={saving}
            onCancel={onCancelEdit}
          />
        </div>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {meal.items.map((item) => {
            const m = itemMacros(item);
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-white">
                    {item.label ?? item.food.name}
                  </span>
                  {item.food.source === "ESTIMATE" && (
                    <span
                      className="shrink-0 text-xs text-amber-300"
                      title="AI estimate"
                    >
                      est.
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-[#94a3b8]">
                  {item.grams !== null
                    ? `${Math.round(Number(item.grams))} g`
                    : `${Number(item.quantity)} ${Number(item.quantity) === 1 ? "serving" : "servings"}`}{" "}
                  · {Math.round(m.calories)} kcal
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
