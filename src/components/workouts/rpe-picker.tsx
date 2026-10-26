"use client";

import { cn } from "@/lib/utils";
import { RPE_VALUES, rirFromRpe } from "@/lib/training";

/**
 * One-tap effort rating for a set. Optional by design: an unrated set is
 * fine, a rating is one tap, and tapping the selected chip clears it.
 *
 * One row of numbers keeps the set editor calm; what the picked number means
 * ("2 reps left") shows in the label, so lifters who think in reps-in-reserve
 * don't have to convert.
 */
export function RpePicker({
  value,
  onChange,
  disabled = false,
  id = "rpe",
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
  id?: string;
}) {
  const rir = value === null ? null : rirFromRpe(value);
  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <p
        id={`${id}-label`}
        className="flex items-baseline justify-between gap-2 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase"
      >
        Effort (RPE)
        <span
          className={cn(
            "font-normal tracking-normal normal-case",
            rir !== null && "font-semibold text-[#eeff00]",
          )}
        >
          {rir === null
            ? "optional"
            : rir === 0
              ? "nothing left"
              : `${rir} ${rir === 1 ? "rep" : "reps"} left`}
        </span>
      </p>
      <div className="mt-1.5 grid grid-cols-8 gap-1">
        {RPE_VALUES.map((rpe) => {
          const selected = value === rpe;
          const left = rirFromRpe(rpe);
          return (
            <button
              key={rpe}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              aria-label={`RPE ${rpe}, ${left === 0 ? "nothing left" : `${left} reps left`}`}
              onClick={() => onChange(selected ? null : rpe)}
              className={cn(
                "flex h-10 min-w-0 cursor-pointer items-center justify-center rounded-lg text-[13px] font-bold tabular-nums transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
                selected
                  ? "bg-[#eeff00] text-[#0a0c10]"
                  : "bg-white/5 text-white hover:bg-white/10",
              )}
            >
              {rpe}
            </button>
          );
        })}
      </div>
    </div>
  );
}
