"use client";

import { cn } from "@/lib/utils";
import { RPE_VALUES, rirFromRpe } from "@/lib/training";

/**
 * One-tap effort rating for a set. Optional by design: an unrated set is
 * fine, a rating is one tap, and tapping the selected chip clears it. Each
 * chip shows the RPE and the reps-in-reserve it means ("2 left"), so users
 * who think in RIR don't have to convert.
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
  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <p
        id={`${id}-label`}
        className="flex items-baseline justify-between gap-2 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase"
      >
        Effort (RPE)
        <span className="font-normal tracking-normal normal-case">
          optional · reps left
        </span>
      </p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
        {RPE_VALUES.map((rpe) => {
          const selected = value === rpe;
          const rir = rirFromRpe(rpe);
          return (
            <button
              key={rpe}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              aria-label={`RPE ${rpe}, ${rir === 0 ? "nothing left" : `${rir} reps left`}`}
              onClick={() => onChange(selected ? null : rpe)}
              className={cn(
                "flex cursor-pointer flex-col items-center rounded-xl border py-1.5 transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
                selected
                  ? "border-[#eeff00] bg-[#eeff00] text-[#0a0c10]"
                  : "border-white/10 bg-white/5 text-white hover:border-white/20",
              )}
            >
              <span className="text-sm leading-tight font-bold">{rpe}</span>
              <span
                className={cn(
                  "text-[10px] leading-tight",
                  selected ? "text-[#0a0c10]/70" : "text-[#94a3b8]",
                )}
              >
                {rir === 0 ? "max" : `${rir} left`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
