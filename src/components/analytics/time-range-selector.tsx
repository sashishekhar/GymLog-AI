"use client";

import { GlassSelect } from "@/components/ui/glass-select";

export type TimeRangeValue = "7d" | "30d" | "90d" | "1y" | "all";

interface TimeRangeSelectorProps {
  value: TimeRangeValue;
  onChange: (value: string) => void;
  className?: string;
}

const options = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "1y", label: "Last year" },
  { value: "all", label: "All time" },
];

export function TimeRangeSelector({
  value,
  onChange,
  className,
}: TimeRangeSelectorProps) {
  return (
    <label className={className} htmlFor="time-range-select">
      <span className="sr-only">Time range</span>
      <GlassSelect
        value={value}
        onChange={onChange}
        options={options}
        placeholder="Select time range"
      />
    </label>
  );
}
