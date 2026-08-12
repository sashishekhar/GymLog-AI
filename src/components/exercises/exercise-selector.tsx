"use client";

import { useState, useMemo, useId } from "react";

export interface ExerciseOption {
  id: string;
  name: string;
  primaryMuscleGroup: string;
  category: string;
  isPublic: boolean;
}

interface ExerciseSelectorProps {
  exercises: ExerciseOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
}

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
    <div className="relative">
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-sm font-medium text-white"
        >
          {label}
        </label>
      )}

      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none hover:bg-[#1a1f2b]/60 focus:border-[#EEFF00]"
      >
        <span className={selected ? "text-white" : "text-[#94a3b8]"}>
          {selected?.name ?? placeholder}
        </span>
        <svg
          className={`ml-2 h-4 w-4 text-[#94a3b8] transition ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-2xl border border-white/10 bg-[#131921]/95 shadow-2xl backdrop-blur-xl">
            {/* Search */}
            <div className="sticky top-0 border-b border-white/10 bg-[#131921]/95 p-2">
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises..."
                className="w-full rounded-xl border border-white/10 bg-[#0a0c10]/60 px-4 py-2.5 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
              />
            </div>

            {/* Groups */}
            <div className="max-h-72 overflow-y-auto">
              {grouped.length === 0 ? (
                <div className="p-4 text-center text-sm text-[#94a3b8]">
                  No exercises found.
                </div>
              ) : (
                grouped.map(([group, items]) => (
                  <div key={group}>
                    <div className="sticky top-0 bg-[#131921]/95 px-4 py-2 text-xs font-semibold tracking-wider text-[#EEFF00] uppercase backdrop-blur-sm">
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
                          className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-white transition hover:bg-white/5 ${
                            isSelected ? "bg-white/10 font-medium" : ""
                          }`}
                        >
                          <span>{ex.name}</span>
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
          </div>
        </>
      )}
    </div>
  );
}
