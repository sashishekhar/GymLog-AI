"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function toLocalDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  // A bare "YYYY-MM-DD" parses as UTC midnight, which is the previous day
  // anywhere west of UTC. Read it as a local calendar day.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const d = dateOnly
    ? new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3]),
      )
    : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// Emit a local noon timestamp so the picked date never shifts across timezones.
function formatLocalISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T12:00`;
}

function toDefaultValue() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate(),
  )}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

interface DatePickerProps {
  value?: string | null;
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  /** For a <label htmlFor>. */
  id?: string;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Select a date",
  className,
  id,
}: DatePickerProps) {
  const selected = toLocalDate(value);
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<Date>(() => {
    const base = selected ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const year = view.getFullYear();
  const month = view.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const isSelected = (day: number) =>
    selected &&
    selected.getFullYear() === year &&
    selected.getMonth() === month &&
    selected.getDate() === day;

  const isToday = (day: number) => {
    const now = new Date();
    return (
      now.getFullYear() === year &&
      now.getMonth() === month &&
      now.getDate() === day
    );
  };

  const prevMonth = () => setView(new Date(year, month - 1, 1));
  const nextMonth = () => setView(new Date(year, month + 1, 1));

  const label = selected
    ? selected.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : placeholder;

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        // Re-open on the selected month, not wherever browsing last left off.
        if (next) {
          const base = selected ?? new Date();
          setView(new Date(base.getFullYear(), base.getMonth(), 1));
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]",
            !selected && "text-[#94a3b8]",
            className,
          )}
        >
          <span className="truncate">{label}</span>
          <CalendarDays className="h-4 w-4 shrink-0 text-[#94a3b8]" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-50 w-72 rounded-2xl border border-white/10 bg-[#131921]/95 p-3 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 p-1.5 text-[#94a3b8] transition hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-white">
              {MONTHS[month]} {year}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 p-1.5 text-[#94a3b8] transition hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="py-1 text-center text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase"
              >
                {w}
              </div>
            ))}
            {cells.map((day, i) =>
              day === null ? (
                <div key={`blank-${i}`} />
              ) : (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    onChange?.(formatLocalISO(new Date(year, month, day)));
                    setOpen(false);
                  }}
                  className={cn(
                    "cursor-pointer rounded-lg border border-transparent py-1.5 text-center text-sm transition",
                    isSelected(day)
                      ? "bg-[#eeff00] font-bold text-[#0a0c10]"
                      : isToday(day)
                        ? "border-[#eeff00]/40 text-[#eeff00]"
                        : "text-[#94a3b8] hover:bg-white/10 hover:text-white",
                  )}
                >
                  {day}
                </button>
              ),
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export { toDefaultValue };
