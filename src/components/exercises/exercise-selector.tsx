"use client";

import { useState, useMemo, useId } from "react";
import { Popover } from "radix-ui";
import { ChevronDown, Search } from "lucide-react";

import { DemoThumb } from "@/components/exercises/exercise-info";
import { cn } from "@/lib/utils";

export interface ExerciseOption {
  id: string;
  name: string;
  primaryMuscleGroup: string;
  category: string;
  isPublic: boolean;
  demoKey?: string | null;
}

interface ExerciseSelectorProps {
  exercises: ExerciseOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
}

/**
 * Exercise picker grouped by muscle, with search. A Radix popover like the
 * other selects: it renders in a portal, so it is never clipped by the card,
 * and a tap anywhere outside closes it (the old fixed backdrop sat inside the
 * card's backdrop-filter, which made it only as big as the card).
 */
export function ExerciseSelector({
  exercises,
  value,
  onChange,
  label,
  placeholder = "Select exercise",
}: ExerciseSelectorProps) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const grouped = useMemo(() => {
    const filtered = search
      ? exercises.filter((ex) =>
          ex.name.toLowerCase().includes(search.toLowerCase()),
        )
      : exercises;

    const groups = new Map<string, ExerciseOption[]>();
    for (const ex of filtered) {
      const group = ex.primaryMuscleGroup || "Other";
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(ex);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [exercises, search]);

  const selected = exercises.find((ex) => ex.id === value);

  return (
    <div>
      {label && (
        // mb-1 like the neighbouring inputs' mt-1, so fields in a row line up.
        <label
          htmlFor={id}
          className="mb-1 block text-sm font-medium text-white"
        >
          {label}
        </label>
      )}

      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
      >
        <Popover.Trigger asChild>
          <button
            id={id}
            type="button"
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-left text-sm text-white backdrop-blur-md transition outline-none hover:bg-[#1a1f2b]/60 focus:border-[#EEFF00]"
          >
            <span
              className={cn(
                "min-w-0 truncate",
                selected ? "text-white" : "text-[#94a3b8]",
              )}
            >
              {selected?.name ?? placeholder}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-[#94a3b8] transition",
                open && "rotate-180",
              )}
            />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            sideOffset={6}
            align="start"
            className="z-50 w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1.5rem)] min-w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#131921]/95 shadow-2xl backdrop-blur-xl"
          >
            <div className="relative border-b border-white/10 p-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-5 h-4 w-4 -translate-y-1/2 text-[#94a3b8]"
                aria-hidden
              />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises..."
                aria-label="Search exercises"
                className="w-full rounded-xl border border-white/10 bg-[#0a0c10]/60 py-2.5 pr-4 pl-9 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
              />
            </div>

            <div className="max-h-72 overflow-y-auto">
              {grouped.length === 0 ? (
                <div className="p-4 text-center text-sm text-[#94a3b8]">
                  No exercises found.
                </div>
              ) : (
                grouped.map(([group, items]) => (
                  <div key={group}>
                    <div className="sticky top-0 bg-[#131921] px-4 py-2 text-xs font-semibold tracking-wider text-[#EEFF00] uppercase">
                      {group}
                    </div>
                    {items.map((ex) => {
                      const isSelected = ex.id === value;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => {
                            onChange(ex.id);
                            setOpen(false);
                            setSearch("");
                          }}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left text-sm text-white transition hover:bg-white/5",
                            isSelected && "bg-white/10 font-medium",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            {/* A face for the name: beginners pick by picture. */}
                            <DemoThumb exercise={ex} className="size-8" />
                            <span className="truncate">{ex.name}</span>
                          </span>
                          {!ex.isPublic && (
                            <span className="shrink-0 rounded-full border border-[#EEFF00]/20 bg-[#EEFF00]/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#EEFF00] uppercase">
                              Custom
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
