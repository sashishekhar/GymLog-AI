"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { GlassStat } from "@/components/ui/glass-stat";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { GlassSelect } from "@/components/ui/glass-select";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingDots } from "@/components/ui/loading-dots";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

function toDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function toTimeInput(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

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

function MealSkeleton() {
  return (
    <div className="animate-pulse rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="mt-1 h-4 w-16" />
          <Skeleton className="mt-2 h-4 w-48" />
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

function MacroCardSkeleton({ label }: { label: string }) {
  return (
    <div className="animate-pulse rounded-xl border border-white/10 bg-[#131921]/60 p-4 backdrop-blur-md">
      <Skeleton className="mb-2 h-4 w-20" />
      <Skeleton className="h-8 w-24" />
    </div>
  );
}

export function NutritionDashboard({
  hasGeminiKey,
}: {
  hasGeminiKey: boolean;
}) {
  const queryClient = useQueryClient();
  // Day keys use the LOCAL calendar day so they line up with the meal GET
  // route's local-day grouping. `toISOString().slice(0,10)` would use UTC and
  // miss meals logged late at night in any non-UTC timezone.
  const [selectedDate, setSelectedDate] = useState(() =>
    toDateInput(new Date()),
  );
  const [description, setDescription] = useState("");
  const [mealType, setMealType] = useState("BREAKFAST");
  const [mealDate, setMealDate] = useState(() => toDateInput(new Date()));
  const [mealTime, setMealTime] = useState(() => toTimeInput(new Date()));
  const toast = useToast();

  // Switching the date picks a new query key, so the list refetches
  // automatically — no manual load/effect bookkeeping.
  const { data: meals = [] } = useQuery<Meal[]>({
    queryKey: queryKeys.meals(selectedDate),
    queryFn: () => api.get<Meal[]>(`/api/nutrition/meals?date=${selectedDate}`),
  });

  // The user's saved food library lives in the database and is reconciled by
  // the meals POST — intentionally not surfaced on this page.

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

  const logMealMutation = useMutation({
    mutationFn: (body: {
      type: string;
      eatenAt: string;
      description: string;
    }) => api.post("/api/nutrition/meals", body),
    onSuccess: (_data, body) => {
      setDescription("");
      setMealType("BREAKFAST");
      const now = new Date();
      setMealDate(toDateInput(now));
      setMealTime(toTimeInput(now));
      toast.success("Meal logged and analyzed.");
      // Refresh this page's list for the logged date AND the dashboard's
      // daily totals (which queries today's date under the same key prefix).
      // Both keys derive the LOCAL calendar day so they match the GET route's
      // local-day grouping and the dashboard's own toLocalDateKey.
      const loggedDate = toDateInput(new Date(body.eatenAt));
      queryClient.invalidateQueries({ queryKey: queryKeys.meals(loggedDate) });
      queryClient.invalidateQueries({
        queryKey: queryKeys.meals(toDateInput(new Date())),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
    onError: (error) => {
      // The meal POST returns a Zod flatten shape when the description fails
      // validation — turn that into one readable toast instead of the raw
      // shape. Anything else goes through the standard message picker.
      if (
        error instanceof ApiError &&
        error.body &&
        typeof error.body === "object" &&
        "error" in error.body
      ) {
        const err = (error.body as { error?: unknown }).error;
        if (err && typeof err === "object") {
          const messages = Object.entries(err as Record<string, unknown>)
            .map(
              ([field, msgs]) =>
                `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : String(msgs)}`,
            )
            .join(" | ");
          toast.error(messages || "Validation failed.");
          return;
        }
      }
      toast.error(
        getApiErrorMessage(
          error,
          "Could not analyze and log the meal. Ensure Gemini credentials are configured.",
        ),
      );
    },
  });

  const deleteMealMutation = useMutation({
    mutationFn: (mealId: string) =>
      api.del(`/api/nutrition/meals?id=${mealId}`),
    onSuccess: () => {
      toast.success("Meal deleted.");
      queryClient.invalidateQueries({
        queryKey: queryKeys.meals(selectedDate),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.meals(toDateInput(new Date())),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not delete the meal.")),
  });

  const updateMealMutation = useMutation({
    mutationFn: ({
      mealId,
      body,
    }: {
      mealId: string;
      body: {
        notes?: string;
        type?: string;
        description?: string;
        eatenAt?: string;
      };
    }) => api.patch(`/api/nutrition/meals?id=${mealId}`, body),
    onSuccess: () => {
      toast.success("Meal updated.");
      setUpdatingMealId(null);
      queryClient.invalidateQueries({
        queryKey: queryKeys.meals(selectedDate),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.meals(toDateInput(new Date())),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
    onError: (error) => {
      setUpdatingMealId(null);
      toast.error(getApiErrorMessage(error, "Could not update the meal."));
    },
  });

  const handleLogMeal = (event: React.FormEvent) => {
    event.preventDefault();

    if (!description.trim()) {
      toast.error("Please describe your meal before logging it.");
      return;
    }

    logMealMutation.mutate({
      type: mealType,
      eatenAt: new Date(`${mealDate}T${mealTime}`).toISOString(),
      description,
    });
  };

  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editType, setEditType] = useState("BREAKFAST");
  // Meal ID currently being updated (shows skeleton while PATCH runs)
  const [updatingMealId, setUpdatingMealId] = useState<string | null>(null);

  const editMeal = (meal: Meal) => {
    setEditingMealId(meal.id);
    // Extract original description from notes (stored as "Description: <desc>\n\nAnalysis: <analysis>")
    const originalDesc =
      meal.notes?.replace("Description: ", "").split("\n\nAnalysis: ")[0] || "";
    setEditDescription(originalDesc);
    setEditNotes(meal.notes || "");
    setEditType(meal.type);
  };

  const saveEdit = (mealId: string) => {
    setUpdatingMealId(mealId);
    updateMealMutation.mutate({
      mealId,
      body: { notes: editNotes, type: editType, description: editDescription },
    });
    setEditingMealId(null);
    setEditDescription("");
    setEditNotes("");
  };

  const cancelEdit = () => {
    setEditingMealId(null);
    setEditDescription("");
    setEditNotes("");
  };

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [mealToDelete, setMealToDelete] = useState<string | null>(null);

  const requestDelete = (mealId: string) => {
    setMealToDelete(mealId);
    setDeleteConfirmOpen(true);
  };

  const executeDelete = () => {
    if (mealToDelete) {
      deleteMealMutation.mutate(mealToDelete);
    }
    setDeleteConfirmOpen(false);
    setMealToDelete(null);
  };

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
            Describe your meal in plain language and Gemini will estimate the
            macros.
          </p>
        </div>
        <form className="space-y-4" onSubmit={handleLogMeal}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-white">
              Meal type
              <GlassSelect
                value={mealType}
                onChange={setMealType}
                options={[
                  { value: "BREAKFAST", label: "Breakfast" },
                  { value: "LUNCH", label: "Lunch" },
                  { value: "DINNER", label: "Dinner" },
                  { value: "SNACK", label: "Snack" },
                ]}
                className="mt-1"
              />
            </label>
            <label className="text-sm font-medium text-white">
              Date
              <span className="mt-1 block">
                <DatePicker
                  value={mealDate}
                  onChange={(value) => setMealDate(value.slice(0, 10))}
                />
              </span>
            </label>
            <label className="text-sm font-medium text-white">
              Time
              <span className="mt-1 block">
                <TimePicker value={mealTime} onChange={setMealTime} />
              </span>
            </label>
          </div>

          <label className="text-sm font-medium text-white">
            Meal description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="mt-1 min-h-40 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
              placeholder="Example: 100 gm grilled chicken breast, 150 gm quinoa, 100 gm mixed greens, 50 gm avocado, 30 gm feta cheese, 10 ml olive oil dressing."
            />
          </label>

          <button
            type="submit"
            disabled={!hasGeminiKey || logMealMutation.isPending}
            aria-busy={logMealMutation.isPending}
            aria-label="Analyze and log meal"
            className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-6 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            {logMealMutation.isPending ? (
              <LoadingDots />
            ) : (
              "Analyze and log meal"
            )}
          </button>
          {!hasGeminiKey && (
            <p className="text-xs text-[#94a3b8]">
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
            <span className="ml-2 inline-block w-40 align-middle">
              <DatePicker
                value={selectedDate}
                onChange={(value) => setSelectedDate(value.slice(0, 10))}
              />
            </span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {updatingMealId ? (
            <>
              <MacroCardSkeleton label="CALORIES" />
              <MacroCardSkeleton label="PROTEIN" />
              <MacroCardSkeleton label="CARBS" />
              <MacroCardSkeleton label="FAT" />
            </>
          ) : (
            <>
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
            </>
          )}
        </div>

        <div className="mt-6 space-y-3">
          {meals.length === 0 ? (
            <EmptyState
              title="Nothing logged yet"
              message="No meals recorded for this day."
              action={{
                label: "Log a meal",
                onClick: () => {
                  document
                    .getElementById("log-meal-form")
                    ?.scrollIntoView({ behavior: "smooth" });
                },
              }}
            />
          ) : (
            meals.map((meal) => {
              const isEditing = editingMealId === meal.id;
              const isUpdating = updatingMealId === meal.id;

              // Show skeleton while updating (after Save clicked, before mutation completes)
              if (isUpdating) {
                return <MealSkeleton key={meal.id} />;
              }

              return (
                <div
                  key={meal.id}
                  className="rounded-xl border border-white/10 bg-white/5 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      {isEditing ? (
                        <>
                          <GlassSelect
                            value={editType}
                            onChange={setEditType}
                            options={[
                              { value: "BREAKFAST", label: "Breakfast" },
                              { value: "LUNCH", label: "Lunch" },
                              { value: "DINNER", label: "Dinner" },
                              { value: "SNACK", label: "Snack" },
                            ]}
                            className="inline-block w-auto"
                          />
                          <textarea
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            className="mt-2 min-h-24 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
                            placeholder="Example: 100 gm grilled chicken breast, 150 gm quinoa..."
                          />
                        </>
                      ) : (
                        <>
                          <h3 className="font-heading font-semibold text-white">
                            {meal.type.charAt(0) +
                              meal.type.slice(1).toLowerCase()}
                          </h3>
                          <p className="mt-1 text-sm text-[#94a3b8]">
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
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => saveEdit(meal.id)}
                            disabled={updateMealMutation.isPending}
                            className="text-xs font-medium text-[#eeff00] transition hover:text-[#d4e000]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="text-xs font-medium text-[#94a3b8] transition hover:text-white"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => editMeal(meal)}
                            disabled={updateMealMutation.isPending}
                            className="text-xs font-medium text-[#eeff00] transition hover:text-[#d4e000]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(meal.id)}
                            disabled={deleteMealMutation.isPending}
                            className="text-xs font-medium text-red-400 transition hover:text-red-300"
                          >
                            Delete
                          </button>
                        </>
                      )}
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
              );
            })
          )}
        </div>
      </section>

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete meal?"
        description="This will remove the meal and its macros from your daily totals. This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={executeDelete}
      />
    </div>
  );
}
