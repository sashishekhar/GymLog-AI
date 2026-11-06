"use client";

import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Bookmark, ChevronLeft, Sparkles, X } from "lucide-react";

import { GlassSelect } from "@/components/ui/glass-select";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { MealReview } from "@/components/nutrition/meal-review";
import { api, getApiErrorMessage } from "@/lib/api";
import { missingNumbersProblem } from "@/lib/nutrition/engine";
import type { DraftItem, MealDraft } from "@/lib/nutrition/types";

export type SavedMeal = {
  id: string;
  name: string;
  description: string;
  items: Omit<DraftItem, "key">[];
  timesUsed: number;
};

export type MealSubmission = {
  type: string;
  eatenAt: string;
  description: string;
  items: Omit<DraftItem, "key">[];
  savedMealId?: string;
};

const MEAL_TYPES = [
  { value: "BREAKFAST", label: "Breakfast" },
  { value: "LUNCH", label: "Lunch" },
  { value: "DINNER", label: "Dinner" },
  { value: "SNACK", label: "Snack" },
];

const withKeys = (items: Omit<DraftItem, "key">[]): DraftItem[] =>
  items.map((item) => ({
    ...item,
    key: crypto.randomUUID(),
    enabled: item.enabled ?? true,
  }));

/**
 * Describe → Analyze → review → Log. Used for new meals and, in `edit` mode,
 * inline on a meal card. Regular meals skip the AI entirely: picking one
 * loads its saved items straight into the review step.
 */
export function MealComposer({
  mode,
  initial,
  savedMeals = [],
  onSubmit,
  onDeleteSaved,
  submitting,
  onCancel,
}: {
  mode: "create" | "edit";
  initial: { type: string; date: string; time: string; description: string };
  savedMeals?: SavedMeal[];
  onSubmit: (meal: MealSubmission) => void;
  onDeleteSaved?: (meal: SavedMeal) => void;
  submitting: boolean;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const [type, setType] = useState(initial.type);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [description, setDescription] = useState(initial.description);
  const [draft, setDraft] = useState<MealDraft | null>(null);
  const [savedMealId, setSavedMealId] = useState<string | undefined>();

  const parse = useMutation({
    mutationFn: (text: string) =>
      api.post<MealDraft>("/api/nutrition/meals/parse", { description: text }),
    onSuccess: (result) => {
      setSavedMealId(undefined);
      setDraft({
        ...result,
        items: result.items.map((item) => ({
          ...item,
          key: item.key || crypto.randomUUID(),
        })),
      });
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Couldn't read that meal. Please try again."),
      ),
  });

  // Autocomplete: saved meals matching what's being typed.
  const query = description.trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (mode !== "create" || draft || query.length < 2) return [];
    return savedMeals
      .filter(
        (meal) =>
          meal.name.toLowerCase().includes(query) ||
          meal.description.toLowerCase().includes(query),
      )
      .slice(0, 4);
  }, [mode, draft, query, savedMeals]);

  const pickSaved = (meal: SavedMeal) => {
    setDescription(meal.description);
    setSavedMealId(meal.id);
    setDraft({
      description: meal.description,
      items: withKeys(meal.items),
      warnings: [],
      parsedBy: "ai",
    });
  };

  const analyze = () => {
    if (description.trim().length < 3) {
      toast.error('Describe what you ate first, e.g. "2 roti, 1 bowl dal".');
      return;
    }
    parse.mutate(description.trim());
  };

  const submit = () => {
    if (!draft) return;
    onSubmit({
      type,
      eatenAt: new Date(`${date}T${time}`).toISOString(),
      description: description.trim(),
      // Strip the client-only key; the server re-derives the numbers.
      items: draft.items.map((item) => {
        const { key, ...rest } = item;
        void key;
        return rest;
      }),
      savedMealId,
    });
  };

  const busy = parse.isPending || submitting;
  // Foods with no numbers must get calories (or be removed) before saving.
  const incomplete = (draft?.items ?? []).filter(
    (item) => missingNumbersProblem(item) !== null,
  );

  return (
    <div className="space-y-4">
      {mode === "create" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium text-white">
            Meal type
            <GlassSelect
              value={type}
              onChange={setType}
              options={MEAL_TYPES}
              className="mt-1"
            />
          </label>
          <label className="text-sm font-medium text-white">
            Date
            <span className="mt-1 block">
              <DatePicker
                value={date}
                onChange={(value) => setDate(value.slice(0, 10))}
              />
            </span>
          </label>
          <label className="text-sm font-medium text-white">
            Time
            <span className="mt-1 block">
              <TimePicker value={time} onChange={setTime} />
            </span>
          </label>
        </div>
      )}
      {mode === "edit" && (
        <label className="block text-sm font-medium text-white">
          Meal type
          <GlassSelect
            value={type}
            onChange={setType}
            options={MEAL_TYPES}
            className="mt-1 sm:w-48"
          />
        </label>
      )}

      {mode === "create" && savedMeals.length > 0 && !draft && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
            <Bookmark className="h-3.5 w-3.5" aria-hidden />
            Your regular meals
          </p>
          <ul className="flex flex-wrap gap-2">
            {savedMeals.slice(0, 6).map((meal) => (
              <li
                key={meal.id}
                className="flex max-w-full items-center rounded-full border border-white/10 bg-white/5 text-sm text-white transition hover:border-[#eeff00]/40"
              >
                <button
                  type="button"
                  onClick={() => pickSaved(meal)}
                  className="min-w-0 cursor-pointer truncate py-1.5 pr-1 pl-3"
                  title={meal.description}
                >
                  {meal.name}
                </button>
                {onDeleteSaved && (
                  <button
                    type="button"
                    onClick={() => onDeleteSaved(meal)}
                    aria-label={`Remove regular meal ${meal.name}`}
                    className="shrink-0 cursor-pointer py-1.5 pr-2.5 pl-1 text-[#94a3b8] transition hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!draft ? (
        <>
          <div className="relative">
            <label
              className="text-sm font-medium text-white"
              htmlFor={`meal-desc-${mode}`}
            >
              What did you eat?
            </label>
            <textarea
              id={`meal-desc-${mode}`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={busy}
              className="mt-1 min-h-28 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
              placeholder='e.g. "3 roti, 1 bowl dal, bhindi sabzi, 1 glass buttermilk" or "150g grilled chicken, 1 cup rice"'
            />
            {suggestions.length > 0 && (
              <ul
                className="mt-2 space-y-1 rounded-xl border border-white/10 bg-[#131921]/95 p-1.5"
                aria-label="Matching regular meals"
              >
                {suggestions.map((meal) => (
                  <li key={meal.id}>
                    <button
                      type="button"
                      onClick={() => pickSaved(meal)}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-white transition hover:bg-white/5"
                    >
                      <Bookmark
                        className="h-3.5 w-3.5 shrink-0 text-[#eeff00]"
                        aria-hidden
                      />
                      <span className="truncate">{meal.name}</span>
                      <span className="ml-auto shrink-0 text-xs text-[#94a3b8]">
                        Saved meal
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={analyze}
              disabled={busy}
              aria-busy={parse.isPending}
              className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-6 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {parse.isPending ? (
                <LoadingDots />
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden />
                  Analyze meal
                </>
              )}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                Check and adjust
              </p>
              <p className="mt-1 text-sm break-words text-[#94a3b8]">
                &ldquo;{draft.description}&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={busy}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-sm text-[#94a3b8] transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Edit text
            </button>
          </div>
          <MealReview
            items={draft.items}
            warnings={draft.warnings}
            onChange={(items) => setDraft({ ...draft, items })}
            disabled={submitting}
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={
                busy ||
                incomplete.length > 0 ||
                draft.items.every((item) => !item.enabled)
              }
              aria-busy={submitting}
              className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-6 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <LoadingDots />
              ) : mode === "edit" ? (
                "Save changes"
              ) : (
                "Log meal"
              )}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </div>
          {incomplete.length > 0 && (
            <p className="text-sm text-amber-300">
              Enter the calories for{" "}
              {incomplete.map((item) => item.name).join(", ")} (or remove it) to
              log this meal.
            </p>
          )}
        </>
      )}
    </div>
  );
}
