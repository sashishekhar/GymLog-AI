"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog } from "radix-ui";
import { Check, HeartPulse, Search } from "lucide-react";

import { LoadingDots } from "@/components/ui/loading-dots";
import { api } from "@/lib/api";
import {
  REGION_LABELS,
  stressedRegions,
  type InjuryRegion,
} from "@/lib/injuries";
import { allProgramExerciseNames } from "@/lib/programs";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const ALL_NAMES = allProgramExerciseNames();

/**
 * Pick the exercises you never want in a program. Edits a draft; nothing is
 * saved until "Save". Offers a one-tap "add what loads my injured areas"
 * built from the injury profile on the Routines page.
 */
export function ExcludeDialog({
  open,
  onOpenChange,
  selected,
  onSave,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected: string[];
  onSave: (names: string[]) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  // Start from the saved list each time it opens.
  useEffect(() => {
    if (open) {
      setDraft(new Set(selected));
      setSearch("");
    }
  }, [open, selected]);

  // Same key and shape as the injury profile on the Routines page.
  const { data: injuries = [] } = useQuery<Array<{ region: InjuryRegion }>>({
    queryKey: queryKeys.injuries,
    queryFn: () => api.get("/api/injuries"),
    enabled: open,
  });
  const regions = [...new Set(injuries.map((i) => i.region))];
  const risky = ALL_NAMES.filter((name) =>
    stressedRegions(name).some((r) => regions.includes(r)),
  );
  const riskyToAdd = risky.filter((name) => !draft.has(name));

  const shown = search.trim()
    ? ALL_NAMES.filter((name) =>
        name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : ALL_NAMES;

  const toggle = (name: string) =>
    setDraft((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[95] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-white/10 bg-[#131921]/95 p-6 shadow-2xl backdrop-blur-xl">
          <Dialog.Title className="font-heading text-lg font-bold text-white">
            Never include these
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-[#94a3b8]">
            Programs with any of these exercises are hidden. Saved to your
            account, so it applies on every device.
          </Dialog.Description>

          {regions.length > 0 && riskyToAdd.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                setDraft((current) => new Set([...current, ...risky]))
              }
              className="mt-4 flex w-full cursor-pointer items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2.5 text-left text-sm text-amber-100 transition hover:bg-amber-400/10"
            >
              <HeartPulse
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                aria-hidden
              />
              <span>
                Add the {riskyToAdd.length} lift
                {riskyToAdd.length === 1 ? "" : "s"} that load your{" "}
                {regions.map((r) => REGION_LABELS[r].toLowerCase()).join(", ")}
              </span>
            </button>
          ) : null}

          <div className="relative mt-4">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94a3b8]"
              aria-hidden
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search exercises..."
              aria-label="Search exercises"
              className="w-full rounded-xl border border-white/10 bg-[#0a0c10]/60 py-2.5 pr-3 pl-9 text-sm text-white outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
            />
          </div>

          <ul
            className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1"
            aria-label="Exercises"
          >
            {shown.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-[#94a3b8]">
                No exercise matches “{search.trim()}”.
              </li>
            ) : (
              shown.map((name) => {
                const on = draft.has(name);
                return (
                  <li key={name}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(name)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition",
                        on
                          ? "bg-red-500/10 text-red-300"
                          : "text-white hover:bg-white/5",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-md border",
                          on
                            ? "border-red-400 bg-red-500 text-white"
                            : "border-white/20",
                        )}
                      >
                        {on ? <Check className="h-3.5 w-3.5" /> : null}
                      </span>
                      <span className="min-w-0 truncate">{name}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => setDraft(new Set())}
              disabled={draft.size === 0}
              className="cursor-pointer text-sm text-[#94a3b8] transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear all
            </button>
            <div className="flex gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="button"
                onClick={() => onSave([...draft].sort())}
                disabled={saving}
                aria-busy={saving}
                className="glass-button-lime cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <LoadingDots />
                ) : draft.size > 0 ? (
                  `Save (${draft.size})`
                ) : (
                  "Save"
                )}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
