import {
  AlertTriangle,
  CheckCircle2,
  Info,
  TrendingDown,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { Insight, InsightTone } from "@/lib/analytics-types";

const TONES: Record<
  InsightTone,
  { icon: LucideIcon; color: string; label: string }
> = {
  positive: { icon: CheckCircle2, color: "text-[#eeff00]", label: "Good" },
  warning: { icon: AlertTriangle, color: "text-amber-400", label: "Heads up" },
  negative: {
    icon: TrendingDown,
    color: "text-red-400",
    label: "Needs attention",
  },
  neutral: { icon: Info, color: "text-[#94a3b8]", label: "Note" },
};

/** Plain-language takeaways under a chart. Static text, so no live region. */
export function InsightList({
  insights,
  className,
}: {
  insights: Insight[];
  className?: string;
}) {
  if (insights.length === 0) return null;

  return (
    <ul className={cn("space-y-2", className)}>
      {insights.map((insight, index) => {
        const tone = TONES[insight.tone];
        const Icon = tone.icon;
        return (
          <li
            key={index}
            className="flex gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3"
          >
            <Icon
              className={cn("mt-0.5 h-4 w-4 shrink-0", tone.color)}
              aria-hidden
            />
            <span className="sr-only">{tone.label}: </span>
            <p className="text-sm leading-relaxed text-white/90">
              {insight.text}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
