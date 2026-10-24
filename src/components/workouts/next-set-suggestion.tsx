"use client";

import { ArrowDown, ArrowUp, Equal, Target } from "lucide-react";

import { cn } from "@/lib/utils";
import { suggestNextSet, type LoggedSet } from "@/lib/autoregulation";

type Num = number | string | null | undefined;

/** Decimal-or-number from the API → number | null. */
const num = (value: Num): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const fmt = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");

export interface PlannedExercise {
  targetSets: number | null;
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  targetRpe?: Num;
  targetWeightKg?: Num;
  targetBasisE1rm?: Num;
  exercise: { equipment?: string | null };
  sets: Array<{ weightKg: Num; reps: number | null; rpe?: Num }>;
}

/**
 * The plan for this exercise ("3 × 6–8 @ RPE 8 · start 82.5 kg") and, once
 * a set is logged with an RPE, the weight for the next one, adjusted to how
 * hard that set really was. Computed on the device in an instant; "Use" fills
 * the inputs, nothing is logged automatically.
 */
export function NextSetSuggestion({
  exercise,
  onUse,
}: {
  exercise: PlannedExercise;
  onUse: (weightKg: number, reps: number | null) => void;
}) {
  const target = {
    sets: exercise.targetSets,
    repsMin: exercise.targetRepsMin ?? null,
    repsMax: exercise.targetRepsMax ?? null,
    rpe: num(exercise.targetRpe),
    weightKg: num(exercise.targetWeightKg),
  };
  const basis = num(exercise.targetBasisE1rm);
  const sets: LoggedSet[] = exercise.sets.map((s) => ({
    weightKg: num(s.weightKg),
    reps: s.reps,
    rpe: num(s.rpe),
  }));
  const suggestion = suggestNextSet({
    sets,
    target,
    equipment: exercise.exercise.equipment,
  });

  const reps =
    target.repsMin && target.repsMax && target.repsMin !== target.repsMax
      ? `${target.repsMin}–${target.repsMax}`
      : (target.repsMax ?? target.repsMin);
  const planParts = [
    target.sets && reps
      ? `${target.sets} × ${reps} reps`
      : target.sets
        ? `${target.sets} sets`
        : reps
          ? `${reps} reps`
          : null,
    target.rpe ? `@ RPE ${fmt(target.rpe)}` : null,
    target.weightKg
      ? `start ${fmt(target.weightKg)} kg${basis ? ` (from your ${fmt(basis)} kg est. max)` : ""}`
      : null,
  ].filter(Boolean);

  const lastHasRpe = sets.length > 0 && sets[sets.length - 1].rpe != null;
  const done = target.sets ? sets.length >= target.sets : false;

  if (planParts.length === 0 && !suggestion) return null;

  return (
    <div className="space-y-2">
      {planParts.length > 0 && (
        <p className="flex items-start gap-1.5 text-sm text-[#94a3b8]">
          {/* Top-aligned: a plan that wraps to two lines kept the icon
              floating between them. */}
          <Target
            className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[#eeff00]"
            aria-hidden
          />
          <span>
            Plan: <span className="text-white">{planParts.join(" ")}</span>
          </span>
        </p>
      )}

      {suggestion ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eeff00]/25 bg-[#eeff00]/5 px-3 py-2.5">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-white">
              {suggestion.kind === "start" ? "First set" : "Next set"}:{" "}
              {fmt(suggestion.weightKg)} kg
              {suggestion.reps ? ` × ${suggestion.reps}` : ""}
              {suggestion.targetRpe
                ? ` @ RPE ${fmt(suggestion.targetRpe)}`
                : ""}
              {suggestion.kind !== "start" && (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold",
                    suggestion.deltaKg > 0 && "bg-[#eeff00]/15 text-[#eeff00]",
                    suggestion.deltaKg < 0 && "bg-amber-400/15 text-amber-300",
                    suggestion.deltaKg === 0 && "bg-white/10 text-[#94a3b8]",
                  )}
                >
                  {suggestion.deltaKg > 0 ? (
                    <ArrowUp className="h-3 w-3" aria-hidden />
                  ) : suggestion.deltaKg < 0 ? (
                    <ArrowDown className="h-3 w-3" aria-hidden />
                  ) : (
                    <Equal className="h-3 w-3" aria-hidden />
                  )}
                  {suggestion.deltaKg === 0
                    ? "same"
                    : `${suggestion.deltaKg > 0 ? "+" : "−"}${fmt(Math.abs(suggestion.deltaKg))} kg`}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-[#94a3b8]">{suggestion.reason}</p>
          </div>
          <button
            type="button"
            onClick={() => onUse(suggestion.weightKg, suggestion.reps)}
            className="shrink-0 cursor-pointer rounded-lg border border-[#eeff00]/30 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-semibold text-[#eeff00] transition hover:bg-[#eeff00]/20"
          >
            Use
          </button>
        </div>
      ) : (
        sets.length > 0 &&
        !lastHasRpe &&
        !done && (
          <p className="text-xs text-[#94a3b8]">
            Rate the effort (RPE) when you log a set to get a weight suggestion
            for the next one.
          </p>
        )
      )}
    </div>
  );
}
