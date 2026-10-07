import { fmt } from "@/lib/analytics-format";
import type { MuscleGroupsPayload } from "@/lib/analytics-types";

/**
 * Sets per muscle group as plain bars. HTML instead of a Recharts axis chart:
 * the old 36px category axis cut "Shoulders" and "Hamstrings" to a few
 * letters, and a list reads better on a phone anyway.
 */
export function MuscleGroupChart({ data }: { data: MuscleGroupsPayload }) {
  const max = Math.max(...data.muscleGroups.map((g) => g.sets), 1);

  return (
    <ul className="space-y-3" aria-label="Working sets per muscle group">
      {data.muscleGroups.map((group, index) => (
        <li key={group.name}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-white">
              {group.name}
            </span>
            <span className="shrink-0 text-xs text-[#94a3b8]">
              <span className="font-semibold text-white">
                {fmt(group.setsPerWeek)}
              </span>{" "}
              sets/wk · {group.percentage}%
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-[#eeff00]"
              style={{
                width: `${Math.max(2, (group.sets / max) * 100)}%`,
                opacity: index === 0 ? 1 : 0.85 - Math.min(index, 6) * 0.08,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
