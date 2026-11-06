"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { GlassStat } from "@/components/ui/glass-stat";
import { DatePicker } from "@/components/ui/date-picker";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { NameDialog } from "@/components/ui/name-dialog";
import {
  MealComposer,
  type MealSubmission,
  type SavedMeal,
} from "@/components/nutrition/meal-composer";
import {
  MealCard,
  itemMacros,
  mealDescription,
  type Meal,
} from "@/components/nutrition/meal-card";
import {
  TargetsDialog,
  TargetsPanel,
  type NutritionProfileValues,
  type TargetsData,
} from "@/components/nutrition/nutrition-targets";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { tzOffset } from "@/lib/utils";
import { useHydrated } from "@/lib/use-hydrated";

function toDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function toTimeInput(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function NutritionDashboard({
  hasGeminiKey,
}: {
  hasGeminiKey: boolean;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  // "Today" and "now" are only drawn in the browser: the server's clock and
  // timezone (UTC on Vercel) differ from the user's.
  const hydrated = useHydrated();
  // Day keys use the LOCAL calendar day so they line up with the meal GET
  // route's local-day grouping.
  const [selectedDate, setSelectedDate] = useState(() =>
    toDateInput(new Date()),
  );
  // Remounting the composer (new key) resets it after a successful log.
  const [composerKey, setComposerKey] = useState(0);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [mealToDelete, setMealToDelete] = useState<string | null>(null);
  const [savedToDelete, setSavedToDelete] = useState<SavedMeal | null>(null);
  const [mealToSave, setMealToSave] = useState<Meal | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [targetsError, setTargetsError] = useState<string | null>(null);

  const { data: meals = [] } = useQuery<Meal[]>({
    queryKey: queryKeys.meals(selectedDate),
    queryFn: () =>
      api.get<Meal[]>(
        `/api/nutrition/meals?date=${selectedDate}&tz=${tzOffset()}`,
      ),
  });

  const { data: targetsData } = useQuery<TargetsData>({
    queryKey: queryKeys.nutritionTargets,
    queryFn: () => api.get<TargetsData>("/api/nutrition/targets"),
  });

  const saveTargets = useMutation({
    mutationFn: (values: NutritionProfileValues) =>
      api.put<TargetsData>("/api/nutrition/targets", values),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.nutritionTargets, data);
      setTargetsOpen(false);
      toast.success(
        `Targets saved: ${data.targets?.calories.toLocaleString() ?? "—"} kcal a day.`,
      );
    },
    onError: (error) =>
      setTargetsError(
        getApiErrorMessage(error, "Could not save your targets."),
      ),
  });

  const { data: savedMeals = [] } = useQuery<SavedMeal[]>({
    queryKey: queryKeys.savedMeals,
    queryFn: () => api.get<SavedMeal[]>("/api/nutrition/saved-meals"),
  });

  const summary = useMemo(
    () =>
      meals.reduce(
        (totals, meal) => {
          for (const item of meal.items) {
            const m = itemMacros(item);
            totals.calories += m.calories;
            totals.protein += m.protein;
            totals.carbs += m.carbs;
            totals.fat += m.fat;
          }
          return totals;
        },
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      ),
    [meals],
  );

  /** Everything a meal change can affect: the day lists, today's dashboard
   *  totals, analytics, and (for logs from a regular meal) its ordering. */
  const refreshMeals = (dates: string[]) => {
    for (const date of new Set([...dates, toDateInput(new Date())])) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.meals(date) });
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.savedMeals });
  };

  const logMeal = useMutation({
    mutationFn: (body: MealSubmission) =>
      api.post<Meal>("/api/nutrition/meals", body),
    onSuccess: (meal) => {
      toast.success("Meal logged.");
      setComposerKey((k) => k + 1);
      refreshMeals([toDateInput(new Date(meal.eatenAt))]);
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not log the meal.")),
  });

  const updateMeal = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<MealSubmission> }) =>
      api.patch<Meal>(`/api/nutrition/meals?id=${id}`, body),
    onSuccess: (meal) => {
      toast.success("Meal updated.");
      setEditingMealId(null);
      refreshMeals([selectedDate, toDateInput(new Date(meal.eatenAt))]);
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not update the meal.")),
  });

  const deleteMeal = useMutation({
    mutationFn: (id: string) => api.del(`/api/nutrition/meals?id=${id}`),
    onSuccess: () => {
      toast.success("Meal deleted.");
      refreshMeals([selectedDate]);
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not delete the meal.")),
  });

  const saveRegular = useMutation({
    mutationFn: ({ name, mealId }: { name: string; mealId: string }) =>
      api.post<SavedMeal>("/api/nutrition/saved-meals", { name, mealId }),
    onSuccess: (saved) => {
      toast.success(
        `Saved "${saved.name}". Pick it from your regular meals next time.`,
      );
      setMealToSave(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.savedMeals });
    },
    onError: (error) =>
      setSaveError(getApiErrorMessage(error, "Could not save the meal.")),
  });

  const deleteSaved = useMutation({
    mutationFn: (id: string) => api.del(`/api/nutrition/saved-meals?id=${id}`),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.savedMeals }),
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not remove it.")),
  });

  const now = new Date();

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
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Nutrition tracking
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8] sm:text-base">
            Track meals, calories, and macro totals for the day.
          </p>
        </div>
      </div>

      {/* Log a meal */}
      <section
        id="log-meal-form"
        className="rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md"
      >
        <div className="mb-4">
          <h2 className="font-heading text-xl font-bold tracking-tight text-white">
            Log a meal
          </h2>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Describe it in plain words. We work out each food and its grams,
            look up the numbers in a food database, and let you adjust before
            saving.
          </p>
          {!hasGeminiKey && (
            <p className="mt-2 text-xs text-amber-300">
              AI reading is not configured, so descriptions are split at commas.
            </p>
          )}
        </div>
        {hydrated ? (
          <MealComposer
            key={composerKey}
            mode="create"
            initial={{
              type: "BREAKFAST",
              date: toDateInput(now),
              time: toTimeInput(now),
              description: "",
            }}
            savedMeals={savedMeals}
            onSubmit={(body) => logMeal.mutate(body)}
            onDeleteSaved={setSavedToDelete}
            submitting={logMeal.isPending}
          />
        ) : (
          <div aria-hidden className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-[4.25rem]" />
              <Skeleton className="h-[4.25rem]" />
              <Skeleton className="h-[4.25rem]" />
            </div>
            <Skeleton className="h-36" />
            <Skeleton className="h-12 w-44" />
          </div>
        )}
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
          <label className="flex items-center gap-2 text-sm font-medium text-white">
            Date
            <span className="w-40">
              {hydrated ? (
                <DatePicker
                  value={selectedDate}
                  onChange={(value) => setSelectedDate(value.slice(0, 10))}
                />
              ) : (
                <Skeleton className="h-11 w-40" />
              )}
            </span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <GlassStat
            label="CALORIES"
            value={Math.round(summary.calories).toLocaleString()}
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

        <div className="mt-4">
          <TargetsPanel
            data={targetsData}
            consumed={summary}
            onEdit={() => {
              setTargetsError(null);
              setTargetsOpen(true);
            }}
          />
        </div>

        <div className="mt-6 space-y-3">
          {meals.length === 0 ? (
            <EmptyState
              title="Nothing logged yet"
              message="No meals recorded for this day."
              action={{
                label: "Log a meal",
                onClick: () =>
                  document
                    .getElementById("log-meal-form")
                    ?.scrollIntoView({ behavior: "smooth" }),
              }}
            />
          ) : (
            meals.map((meal) => (
              <MealCard
                key={meal.id}
                meal={meal}
                editing={editingMealId === meal.id}
                saving={updateMeal.isPending && editingMealId === meal.id}
                onEdit={() => setEditingMealId(meal.id)}
                onCancelEdit={() => setEditingMealId(null)}
                onSave={({ type, description, items }) =>
                  updateMeal.mutate({
                    id: meal.id,
                    body: { type, description, items },
                  })
                }
                onDelete={() => setMealToDelete(meal.id)}
                onSaveAsRegular={() => {
                  setSaveError(null);
                  setMealToSave(meal);
                }}
              />
            ))
          )}
        </div>
      </section>

      <ConfirmDialog
        open={mealToDelete !== null}
        onOpenChange={(open) => !open && setMealToDelete(null)}
        title="Delete meal?"
        description="This will remove the meal and its macros from your daily totals. This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (mealToDelete) deleteMeal.mutate(mealToDelete);
          setMealToDelete(null);
        }}
      />

      <ConfirmDialog
        open={savedToDelete !== null}
        onOpenChange={(open) => !open && setSavedToDelete(null)}
        title="Remove regular meal?"
        description={`"${savedToDelete?.name ?? ""}" will no longer be offered as a shortcut. Meals you already logged are not affected.`}
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (savedToDelete) deleteSaved.mutate(savedToDelete.id);
          setSavedToDelete(null);
        }}
      />

      <TargetsDialog
        open={targetsOpen}
        onOpenChange={setTargetsOpen}
        data={targetsData}
        pending={saveTargets.isPending}
        error={targetsError}
        onSubmit={(values) => {
          setTargetsError(null);
          saveTargets.mutate(values);
        }}
      />

      <NameDialog
        open={mealToSave !== null}
        onOpenChange={(open) => !open && setMealToSave(null)}
        title="Save as a regular meal"
        description="Next time, pick it from your regular meals or start typing its name. It's logged in one tap, with no AI needed."
        initialName={
          mealToSave ? mealDescription(mealToSave.notes).slice(0, 60) : ""
        }
        submitLabel="Save"
        maxLength={60}
        pending={saveRegular.isPending}
        error={saveError}
        onSubmit={(name) => {
          if (!mealToSave) return;
          setSaveError(null);
          saveRegular.mutate({ name, mealId: mealToSave.id });
        }}
      />
    </div>
  );
}
