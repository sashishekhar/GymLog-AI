import { describe, it, expect } from "vitest";
import {
  dayKey,
  dayWindow,
  monthWindow,
  parseDateKey,
  weekdayName,
  dayKeysBetween,
  daysInRange,
  monthKeysBetween,
  parseRange,
  parseTzOffset,
  rangeStart,
  startOfWeek,
  weekKey,
  weekKeysBetween,
} from "@/lib/user-time";

const IST = -330; // getTimezoneOffset() in India: UTC+5:30
const NEW_YORK_EDT = 240; // UTC-4

describe("parseRange / parseTzOffset", () => {
  it("accepts known ranges and defaults anything else to 30d", () => {
    expect(parseRange("7d")).toBe("7d");
    expect(parseRange("all")).toBe("all");
    expect(parseRange("2y")).toBe("30d");
    expect(parseRange(null)).toBe("30d");
  });

  it("accepts real offsets and rejects junk", () => {
    expect(parseTzOffset("-330")).toBe(-330);
    expect(parseTzOffset("240")).toBe(240);
    expect(parseTzOffset("abc")).toBe(0);
    expect(parseTzOffset("5000")).toBe(0);
    expect(parseTzOffset("1.5")).toBe(0);
    expect(parseTzOffset(null)).toBe(0);
  });
});

describe("dayKey", () => {
  it("uses the user's calendar day, not the UTC day", () => {
    // 20:00 UTC on Oct 6 is 01:30 on Oct 7 in India.
    const instant = new Date("2026-10-06T20:00:00Z");
    expect(dayKey(instant, 0)).toBe("2026-10-06");
    expect(dayKey(instant, IST)).toBe("2026-10-07");
  });

  it("handles zones west of UTC", () => {
    // 02:00 UTC on Oct 7 is still 22:00 on Oct 6 in New York.
    expect(dayKey(new Date("2026-10-07T02:00:00Z"), NEW_YORK_EDT)).toBe(
      "2026-10-06",
    );
  });
});

describe("weekKey (Monday-start)", () => {
  it("maps any day to its Monday", () => {
    expect(weekKey(new Date("2026-10-07T12:00:00Z"), 0)).toBe("2026-10-05"); // Wed
    expect(weekKey(new Date("2026-10-05T00:00:00Z"), 0)).toBe("2026-10-05"); // Mon
    expect(weekKey(new Date("2026-10-11T23:59:00Z"), 0)).toBe("2026-10-05"); // Sun
    expect(weekKey(new Date("2026-10-12T00:00:00Z"), 0)).toBe("2026-10-12"); // next Mon
  });

  it("keeps a week together across a year boundary", () => {
    // Wed Dec 31 2025 and Fri Jan 2 2026 are the same Monday-week.
    expect(weekKey(new Date("2025-12-31T12:00:00Z"), 0)).toBe("2025-12-29");
    expect(weekKey(new Date("2026-01-02T12:00:00Z"), 0)).toBe("2025-12-29");
  });

  it("respects the timezone at the Sunday/Monday edge", () => {
    // 20:00 UTC Sunday is already Monday 01:30 in India.
    const sundayNightUtc = new Date("2026-10-11T20:00:00Z");
    expect(weekKey(sundayNightUtc, 0)).toBe("2026-10-05");
    expect(weekKey(sundayNightUtc, IST)).toBe("2026-10-12");
  });

  it("startOfWeek returns local Monday midnight as an instant", () => {
    const start = startOfWeek(new Date("2026-10-07T12:00:00Z"), IST);
    // Monday Oct 5 00:00 IST == Oct 4 18:30 UTC.
    expect(start.toISOString()).toBe("2026-10-04T18:30:00.000Z");
  });
});

describe("rangeStart / daysInRange", () => {
  const now = new Date("2026-10-07T15:00:00Z");

  it("7d covers today plus the 6 previous days, from local midnight", () => {
    const start = rangeStart("7d", now, 0)!;
    expect(start.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(daysInRange(start, now, 0)).toBe(7);
  });

  it("aligns to the user's midnight", () => {
    const start = rangeStart("30d", now, IST)!;
    expect(dayKey(start, IST)).toBe("2026-09-08");
    expect(daysInRange(start, now, IST)).toBe(30);
  });

  it("all has no fixed start", () => {
    expect(rangeStart("all", now, 0)).toBeNull();
  });
});

describe("key ranges", () => {
  it("weekKeysBetween always includes the current week", () => {
    // Regression: stepping 7 days from a Wednesday start used to stop before
    // reaching the current week when "now" was early in the next week.
    const keys = weekKeysBetween(
      new Date("2026-09-30T12:00:00Z"), // Wed
      new Date("2026-10-06T08:00:00Z"), // following Tue
      0,
    );
    expect(keys).toEqual(["2026-09-28", "2026-10-05"]);
  });

  it("dayKeysBetween is inclusive at both ends", () => {
    expect(
      dayKeysBetween(
        new Date("2026-10-05T10:00:00Z"),
        new Date("2026-10-07T01:00:00Z"),
        0,
      ),
    ).toEqual(["2026-10-05", "2026-10-06", "2026-10-07"]);
  });

  it("monthKeysBetween crosses a year boundary", () => {
    expect(
      monthKeysBetween(
        new Date("2025-11-15T00:00:00Z"),
        new Date("2026-02-01T00:00:00Z"),
        0,
      ),
    ).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
});

describe("single-day and month windows", () => {
  it("bounds an Indian calendar day, not a UTC one", () => {
    const { start, end } = dayWindow("2026-10-08", IST);
    expect(start.toISOString()).toBe("2026-10-07T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-10-08T18:30:00.000Z");
    // A 01:00 IST snack on Oct 8 (19:30Z Oct 7) belongs to Oct 8.
    const snack = new Date("2026-10-07T19:30:00Z");
    expect(snack >= start && snack < end).toBe(true);
  });

  it("bounds a month in the user's zone", () => {
    const { start, end } = monthWindow(2026, 10, IST);
    expect(start.toISOString()).toBe("2026-09-30T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-10-31T18:30:00.000Z");
  });

  it("validates date keys", () => {
    expect(parseDateKey("2026-10-08")).toBe("2026-10-08");
    expect(parseDateKey("2026-02-30")).toBeNull();
    expect(parseDateKey("08-10-2026")).toBeNull();
    expect(parseDateKey(null)).toBeNull();
  });

  it("knows the user's weekday at a UTC boundary", () => {
    // Monday 20:00 UTC is already Tuesday 01:30 in India.
    const mondayNightUtc = new Date("2026-10-05T20:00:00Z");
    expect(weekdayName(mondayNightUtc, 0)).toBe("MONDAY");
    expect(weekdayName(mondayNightUtc, IST)).toBe("TUESDAY");
  });
});
