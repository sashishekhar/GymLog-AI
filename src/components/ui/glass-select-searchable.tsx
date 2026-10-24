"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GlassSelectOption {
  value: string;
  label: string;
}

interface GlassSelectSearchableProps {
  value: string;
  onChange: (value: string) => void;
  options: GlassSelectOption[];
  placeholder?: string;
  className?: string;
  /** Optional search key extractor for custom matching (e.g., search by ID too) */
  getSearchKey?: (option: GlassSelectOption) => string;
}

export function GlassSelectSearchable({
  value,
  onChange,
  options,
  placeholder = "Select...",
  className,
  getSearchKey = (opt) => opt.label,
}: GlassSelectSearchableProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const selected = options.find((option) => option.value === value);

  const filteredOptions = React.useMemo(() => {
    if (!search) return options;
    const lowerSearch = search.toLowerCase();
    return options.filter((opt) =>
      getSearchKey(opt).toLowerCase().includes(lowerSearch),
    );
  }, [options, search, getSearchKey]);

  const handleOptionClick = (optionValue: string) => {
    onChange(optionValue);
    setOpen(false);
    setSearch("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      setSearch("");
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onKeyDown={handleKeyDown}
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-left text-sm backdrop-blur-md transition outline-none focus:border-[#eeff00]",
            className,
          )}
        >
          <span
            className={cn(
              "truncate",
              selected ? "text-white" : "text-[#94a3b8]",
            )}
          >
            {selected?.label ?? placeholder}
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
          className="z-50 max-h-96 max-w-[calc(100vw-1.5rem)] min-w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-2xl border border-white/10 bg-[#131921]/95 p-2 shadow-2xl backdrop-blur-xl"
        >
          {/* Search Input */}
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94a3b8]"
              aria-hidden
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search exercises..."
              className="flex w-full rounded-xl border border-white/10 bg-white/5 py-2 pr-3 pl-9 text-sm text-white backdrop-blur-sm outline-none placeholder:text-[#64748b] focus:border-[#eeff00]"
              autoFocus
            />
          </div>

          {filteredOptions.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-[#94a3b8]">
              {search ? "No matching exercises" : "No exercises available"}
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              {filteredOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleOptionClick(option.value)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition",
                    option.value === value
                      ? "bg-[#eeff00] font-semibold text-[#0a0c10]"
                      : "text-[#94a3b8] hover:bg-white/5 hover:text-white",
                  )}
                >
                  <span className="truncate">{option.label}</span>
                </button>
              ))}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
