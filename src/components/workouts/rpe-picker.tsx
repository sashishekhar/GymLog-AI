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
      <p id={`${id}-label`} className="text-sm font-medium text-white">
        Effort (RPE){" "}
        <span className="font-normal text-[#94a3b8]">
          · optional, reps left in the tank
        </span>
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                "flex min-w-12 cursor-pointer flex-col items-center rounded-xl border px-2.5 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-50",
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
