"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GlassSelectOption {
  value: string;
  label: string;
}

interface GlassSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: GlassSelectOption[];
  placeholder?: string;
  className?: string;
}

export function GlassSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  className,
}: GlassSelectProps) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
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
          className="z-50 max-h-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#131921]/95 p-2 shadow-2xl backdrop-blur-xl"
        >
          {options.length === 0 ? (
            <div className="px-4 py-2 text-sm text-[#94a3b8]">No options</div>
          ) : (
            options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition",
                  option.value === value
                    ? "bg-[#eeff00] font-semibold text-[#0a0c10]"
                    : "text-[#94a3b8] hover:bg-white/5 hover:text-white",
                )}
              >
                <span className="truncate">{option.label}</span>
              </button>
            ))
          )}
          <Popover.Arrow className="fill-[#131921]" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
