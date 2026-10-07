"use client";

import { cn } from "@/lib/utils";
import { TIME_RANGES } from "@/lib/analytics-time";
import type { TimeRangeValue } from "@/lib/analytics-types";

const LABELS: Record<TimeRangeValue, { short: string; long: string }> = {
  "7d": { short: "7D", long: "Last 7 days" },
  "30d": { short: "30D", long: "Last 30 days" },
  "90d": { short: "90D", long: "Last 90 days" },
  "1y": { short: "1Y", long: "Last year" },
  all: { short: "All", long: "All time" },
};

export function rangeLabel(range: TimeRangeValue): string {
  return LABELS[range].long;
}

/** Segmented range control — every option visible, one tap to switch. */
export function RangeTabs({
  value,
  onChange,
  className,
}: {
  value: TimeRangeValue;
  onChange: (value: TimeRangeValue) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Time range"
      className={cn(
        "inline-flex rounded-xl border border-white/10 bg-[#131921]/60 p-1 backdrop-blur-md",
        className,
      )}
    >
      {TIME_RANGES.map((range) => {
        const active = range === value;
        return (
          <button
            key={range}
            type="button"
            aria-pressed={active}
            aria-label={LABELS[range].long}
            title={LABELS[range].long}
            onClick={() => onChange(range)}
            className={cn(
              "min-w-11 flex-1 cursor-pointer rounded-lg px-3 py-2 text-xs font-bold tracking-wider uppercase transition",
              active
                ? "bg-[#eeff00] text-[#0a0c10]"
                : "text-[#94a3b8] hover:bg-white/5 hover:text-white",
            )}
          >
            {LABELS[range].short}
          </button>
        );
      })}
    </div>
  );
}
