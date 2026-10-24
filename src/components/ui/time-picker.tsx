"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) =>
  String(i * 5).padStart(2, "0"),
);

function parseTime(value: string | null | undefined): {
  hour: string;
  minute: string;
} {
  if (!value) return { hour: "09", minute: "00" };
  const [hour, minute] = value.split(":");
  return {
    hour: hour ?? "09",
    minute: minute ?? "00",
  };
}

interface TimePickerProps {
  value?: string | null;
  onChange?: (value: string) => void;
  className?: string;
}

export function TimePicker({ value, onChange, className }: TimePickerProps) {
  const selected = parseTime(value);
  const [open, setOpen] = React.useState(false);
  const hoursRef = React.useRef<HTMLDivElement>(null);
  const minutesRef = React.useRef<HTMLDivElement>(null);

  // Open with the current hour/minute in view (8 p.m. used to need a scroll
  // to even find). scrollTop, not scrollIntoView, so the page doesn't move.
  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      for (const list of [hoursRef.current, minutesRef.current]) {
        const item = list?.querySelector<HTMLElement>("[data-selected]");
        if (list && item) {
          list.scrollTop =
            item.offsetTop - list.clientHeight / 2 + item.clientHeight / 2;
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const label = `${selected.hour}:${selected.minute}`;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]",
            className,
          )}
        >
          <span className="tabular-nums">{label}</span>
          <Clock className="h-4 w-4 shrink-0 text-[#94a3b8]" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="end"
          className="z-50 flex max-w-[calc(100vw-1.5rem)] gap-1 rounded-2xl border border-white/10 bg-[#131921]/95 p-3 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex w-14 flex-col">
            <span className="px-1 pb-1 text-center text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Hour
            </span>
            <div
              ref={hoursRef}
              className="relative max-h-44 space-y-1 overflow-y-auto pr-1"
            >
              {HOURS.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  data-selected={selected.hour === hour || undefined}
                  // Picking the hour keeps the popover open for the minutes.
                  onClick={() => onChange?.(`${hour}:${selected.minute}`)}
                  className={cn(
                    "w-full cursor-pointer rounded-lg px-2 py-1 text-center text-sm transition",
                    selected.hour === hour
                      ? "bg-[#eeff00] font-bold text-[#0a0c10]"
                      : "text-[#94a3b8] hover:bg-white/10 hover:text-white",
                  )}
                >
                  {hour}
                </button>
              ))}
            </div>
          </div>
          <div className="flex w-14 flex-col">
            <span className="px-1 pb-1 text-center text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Min
            </span>
            <div
              ref={minutesRef}
              className="relative max-h-44 space-y-1 overflow-y-auto pr-1"
            >
              {MINUTES.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  data-selected={selected.minute === minute || undefined}
                  onClick={() => {
                    onChange?.(`${selected.hour}:${minute}`);
                    setOpen(false);
                  }}
                  className={cn(
                    "w-full cursor-pointer rounded-lg px-2 py-1 text-center text-sm transition",
                    selected.minute === minute
                      ? "bg-[#eeff00] font-bold text-[#0a0c10]"
                      : "text-[#94a3b8] hover:bg-white/10 hover:text-white",
                  )}
                >
                  {minute}
                </button>
              ))}
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
