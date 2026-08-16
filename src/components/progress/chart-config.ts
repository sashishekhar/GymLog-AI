export const CHART_PALETTE = [
  "#eeff00", // lime
  "#38bdf8", // sky
  "#f472b6", // pink
  "#a78bfa", // violet
  "#fb923c", // orange
  "#22d3ee", // cyan
  "#f87171", // red
  "#4ade80", // green
] as const;

export const CHART_DEFAULTS = {
  gridStroke: "rgba(255,255,255,0.08)",
  tickColor: "#94a3b8",
  tickSize: 12,
  lineWidth: 2.5,
  dotRadius: 3,
  activeDotRadius: 6,
  axisWidth: 36,
} as const;

export function getSeriesColor(index: number): string {
  return CHART_PALETTE[index % CHART_PALETTE.length];
}

export { GlassChartTooltip } from "./chart-tooltip";
export type { GlassChartTooltipProps } from "./chart-tooltip";
