"use client";

import { useState } from "react";
import { AlertTriangle, Minus, Plus, X } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  clampGrams,
  draftTotals,
  gramStep,
  macrosFor,
  missingNumbersProblem,
  per100gFromEntry,
  portionHint,
} from "@/lib/nutrition/engine";
import type { DraftItem, ItemSource } from "@/lib/nutrition/types";

const SOURCE_BADGE: Record<
  ItemSource,
  { label: string; className: string; title: string }
> = {
  CURATED: {
    label: "Food table",
    className: "border-white/10 bg-white/5 text-[#94a3b8]",
    title: "Numbers from GymLog's reviewed food table",
  },
  USDA: {
    label: "USDA",
    className: "border-sky-400/30 bg-sky-400/10 text-sky-300",
    title: "Numbers from the USDA FoodData Central database",
  },
  USER: {
    label: "My food",
    className: "border-[#eeff00]/30 bg-[#eeff00]/10 text-[#eeff00]",
    title: "Numbers from a food you entered yourself",
  },
  ESTIMATE: {
    label: "AI estimate",
    className: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    title:
      "Not in any database. These numbers are an AI estimate, so check them",
  },
};

type MacroField = "protein" | "carbs" | "fat";

/**
 * For a food we found no numbers for: the user types what's on the label or
 * their best guess for the portion on screen. Calories are required; protein,
 * carbs and fat are optional and any calories they don't cover count as
 * carbs, so the numbers always add up.
 */
function NumbersEntry({
  item,
  onChange,
  disabled,
}: {
  item: DraftItem;
  onChange: (per100g: DraftItem["per100g"]) => void;
  disabled: boolean;
}) {
  // Carbs and fat the user typed themselves (not the auto-filled remainder).
  const [typed, setTyped] = useState<Record<MacroField, boolean>>({
    protein: false,
    carbs: false,
    fat: false,
  });
  const portion = macrosFor(item.per100g, item.grams);
  const values = {
    calories: portion.calories,
    protein: Math.round(portion.protein),
    carbs: Math.round(portion.carbs),
    fat: Math.round(portion.fat),
  };
  const problem = missingNumbersProblem(item);

  const set = (field: "calories" | MacroField, raw: string) => {
    const value = raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(value) || value < 0) return;
    const nextTyped =
      field === "calories" ? typed : { ...typed, [field]: true };
    if (field !== "calories") setTyped(nextTyped);
    const next = { ...values, [field]: value };
    onChange(
      per100gFromEntry(
        {
          calories: next.calories,
          protein: next.protein,
          fat: nextTyped.fat ? next.fat : 0,
          carbs: nextTyped.carbs ? next.carbs : null,
        },
        item.grams,
      ),
    );
  };

  const fields: Array<["calories" | MacroField, string]> = [
    ["calories", "kcal"],
    ["protein", "Protein g"],
    ["carbs", "Carbs g"],
    ["fat", "Fat g"],
  ];

  return (
    <div className="mt-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
      <p className="text-xs text-amber-200">
        No nutrition found. Enter it for these {item.grams} g (from the label,
        or your best guess).
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {fields.map(([field, label]) => (
          <label key={field} className="text-xs text-[#94a3b8]">
            {label}
            {field === "calories" && <span className="text-amber-300"> *</span>}
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={
                values[field] === 0 && field === "calories" ? "" : values[field]
              }
              disabled={disabled || !item.enabled}
              onChange={(event) => set(field, event.target.value)}
              aria-label={`${label} for ${item.name}`}
              aria-invalid={field === "calories" && Boolean(problem)}
              className="mt-1 h-8 w-full rounded-lg border border-white/10 bg-[#0a0c10]/60 px-2 text-sm text-white outline-none focus:border-[#eeff00]"
            />
          </label>
        ))}
      </div>
      {problem && item.enabled && (
        <p role="alert" className="mt-2 text-xs text-amber-300">
          {problem}
        </p>
      )}
    </div>
  );
}

/**
 * The review step between "Analyze" and "Log meal". Every line shows where
 * its numbers came from; grams adjust with one-tap ± chips (a portion for
 * countable foods like roti, 25/50 g otherwise); the hidden-oil line is a
 * switch. Totals update live from the same engine the server uses.
 */
export function MealReview({
  items,
  warnings,
  onChange,
  disabled = false,
}: {
  items: DraftItem[];
  warnings: string[];
  onChange: (items: DraftItem[]) => void;
  disabled?: boolean;
}) {
  const update = (key: string, patch: Partial<DraftItem>) =>
    onChange(
      items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  const remove = (key: string) =>
    onChange(items.filter((item) => item.key !== key));
  const totals = draftTotals(items);

  return (
    <div className="space-y-4">
      {warnings.length > 0 && (
        <ul className="space-y-2">
          {warnings.map((warning) => (
            <li
              key={warning}
              className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-200"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                aria-hidden
              />
              {warning}
            </li>
          ))}
        </ul>
      )}

      <ul className="space-y-2" aria-label="Meal items">
        {items.map((item) => {
          const macros = macrosFor(item.per100g, item.grams);
          const step = gramStep(item);
          const hint = portionHint(item);
          const badge = SOURCE_BADGE[item.source];
          return (
            <li
              key={item.key}
              className={cn(
                "rounded-xl border border-white/10 bg-[#131921]/60 p-3 transition",
                !item.enabled && "opacity-50",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                    {item.name}
                    <span
                      title={badge.title}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase",
                        badge.className,
                      )}
                    >
                      {item.hiddenFat ? "Hidden oil" : badge.label}
                    </span>
                  </p>
                  {item.matchedAs &&
                    item.matchedAs.toLowerCase() !==
                      item.name.toLowerCase() && (
                      <p
                        className="mt-0.5 truncate text-xs text-[#94a3b8]"
                        title={item.matchedAs}
                      >
                        as {item.matchedAs}
                      </p>
                    )}
                </div>
                {item.hiddenFat ? (
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-[#94a3b8]">
                    {item.enabled ? "Included" : "Not used"}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.enabled}
                      aria-label="Include hidden cooking oil"
                      disabled={disabled}
                      onClick={() =>
                        update(item.key, { enabled: !item.enabled })
                      }
                      className={cn(
                        "relative h-6 w-11 cursor-pointer rounded-full transition disabled:cursor-not-allowed",
                        item.enabled ? "bg-[#eeff00]" : "bg-white/15",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#0a0c10] transition",
                          item.enabled && "translate-x-5",
                        )}
                      />
                    </button>
                  </label>
                ) : (
                  <button
                    type="button"
                    onClick={() => remove(item.key)}
                    disabled={disabled || items.length === 1}
                    aria-label={`Remove ${item.name}`}
                    className="-m-1 shrink-0 cursor-pointer rounded-lg p-1 text-[#94a3b8] transition hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      update(item.key, { grams: clampGrams(item.grams - step) })
                    }
                    disabled={disabled || !item.enabled || item.grams <= 1}
                    aria-label={`Less ${item.name}, minus ${step} grams`}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white transition hover:border-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <label className="sr-only" htmlFor={`grams-${item.key}`}>
                    Grams of {item.name}
                  </label>
                  <input
                    id={`grams-${item.key}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={3000}
                    value={item.grams}
                    disabled={disabled || !item.enabled}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value) && value > 0) {
                        update(item.key, { grams: clampGrams(value) });
                      }
                    }}
                    className="h-8 w-20 rounded-lg border border-white/10 bg-[#0a0c10]/60 px-2 text-center text-sm text-white outline-none focus:border-[#eeff00]"
                  />
                  <span className="text-xs text-[#94a3b8]">g</span>
                  <button
                    type="button"
                    onClick={() =>
                      update(item.key, { grams: clampGrams(item.grams + step) })
                    }
                    disabled={disabled || !item.enabled}
                    aria-label={`More ${item.name}, plus ${step} grams`}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white transition hover:border-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {hint && (
                    <span className="ml-1 text-xs text-[#94a3b8]">{hint}</span>
                  )}
                </div>
                <p className="text-sm text-white">
                  <span className="font-semibold">{macros.calories}</span>
                  <span className="text-[#94a3b8]"> kcal · </span>
                  <span className="font-semibold">
                    {Math.round(macros.protein)}
                  </span>
                  <span className="text-[#94a3b8]"> g protein</span>
                </p>
              </div>
              {item.needsNumbers && (
                <NumbersEntry
                  item={item}
                  disabled={disabled}
                  onChange={(per100g) => update(item.key, { per100g })}
                />
              )}
            </li>
          );
        })}
      </ul>

      <div className="grid grid-cols-4 gap-2 rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/5 p-3 text-center">
        {(
          [
            ["Calories", `${totals.calories}`],
            ["Protein", `${Math.round(totals.protein)} g`],
            ["Carbs", `${Math.round(totals.carbs)} g`],
            ["Fat", `${Math.round(totals.fat)} g`],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <p className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              {label}
            </p>
            <p className="font-heading mt-0.5 text-lg font-bold text-white">
              {value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
