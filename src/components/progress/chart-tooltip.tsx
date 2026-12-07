"use client";

import React from "react";

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
}

export interface GlassChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  /** Optional display formatting; raw values are shown when omitted. */
  formatLabel?: (label: string | number) => string;
  formatValue?: (value: number | string, name?: string | number) => string;
}

// Recharts custom tooltip styled to match the glass design system.
export function GlassChartTooltip({
  active,
  payload,
  label,
  formatLabel,
  formatValue,
}: GlassChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-white/12 bg-[#131921]/95 px-3 py-2 shadow-2xl backdrop-blur-md">
      <p className="mb-1 text-xs font-semibold text-white">
        {formatLabel && label !== undefined ? formatLabel(label) : label}
      </p>
      <div className="space-y-1">
        {/* A series with no reading on this date (a gap) isn't listed. */}
        {payload
          .filter((entry) => entry.value !== null && entry.value !== undefined)
          .map((entry, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span
                className="inline-block size-2 rounded-full"
                style={{ backgroundColor: entry.color ?? "#eeff00" }}
              />
              <span className="text-[#94a3b8]">{entry.name}</span>
              <span className="ml-auto pl-4 font-semibold text-white">
                {formatValue && entry.value !== undefined
                  ? formatValue(entry.value, entry.name)
                  : entry.value}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
