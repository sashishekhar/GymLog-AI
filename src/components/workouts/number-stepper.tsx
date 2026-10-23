"use client";

import { Minus, Plus } from "lucide-react";

/**
 * Big −/+ buttons around a number, for one-handed use between sets. The
 * middle is still a real input (decimal keypad) for jumping to a new value.
 */
export function NumberStepper({
  id,
  label,
  unit,
  value,
  onChange,
  onStep,
  decimal = false,
  disabled = false,
}: {
  id: string;
  label: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  onStep: (direction: 1 | -1) => void;
  decimal?: boolean;
  disabled?: boolean;
}) {
  const button =
    "flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white transition active:scale-95 hover:border-white/20 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-semibold tracking-wider text-[#94a3b8] uppercase"
      >
        {label}
        {unit && (
          <span className="ml-1 font-normal tracking-normal normal-case">
            ({unit})
          </span>
        )}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onStep(-1)}
          disabled={disabled}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className={button}
        >
          <Minus className="h-5 w-5" />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            id={id}
            type="text"
            inputMode={decimal ? "decimal" : "numeric"}
            pattern={decimal ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"}
            autoComplete="off"
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            onFocus={(event) => event.target.select()}
            className="h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#0a0c10]/60 text-center text-xl font-bold text-white tabular-nums outline-none focus:border-[#eeff00] disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          onClick={() => onStep(1)}
          disabled={disabled}
          aria-label={`Increase ${label.toLowerCase()}`}
          className={button}
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
