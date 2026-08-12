import { describe, it, expect } from "vitest";
import { computeStreak } from "@/lib/streak";

describe("computeStreak", () => {
  // Each test passes an explicit "today" so results are deterministic.

  it("returns 0 for an empty array", () => {
    const today = new Date(2026, 7, 10);
    expect(computeStreak([], today)).toBe(0);
  });

  it("returns 1 when trained today only", () => {
    const today = new Date(2026, 7, 10);
    expect(computeStreak([new Date(2026, 7, 10, 9, 30)], today)).toBe(1);
  });

  it("returns 2 for today and yesterday", () => {
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak([new Date(2026, 7, 10), new Date(2026, 7, 9)], today),
    ).toBe(2);
  });

  it("returns 3 for today, yesterday, and two days ago", () => {
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak(
        [new Date(2026, 7, 10), new Date(2026, 7, 9), new Date(2026, 7, 8)],
        today,
      ),
    ).toBe(3);
  });

  it("returns 1 for today and two days ago but NOT yesterday (gap breaks it)", () => {
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak([new Date(2026, 7, 10), new Date(2026, 7, 8)], today),
    ).toBe(1);
  });

  it("returns 2 for yesterday and two days ago but NOT today (still live from yesterday)", () => {
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak([new Date(2026, 7, 9), new Date(2026, 7, 8)], today),
    ).toBe(2);
  });

  it("returns 0 for trained two days ago only (streak ended)", () => {
    const today = new Date(2026, 7, 10);
    expect(computeStreak([new Date(2026, 7, 8)], today)).toBe(0);
  });

  it("returns 5 for five consecutive days ending yesterday", () => {
    const today = new Date(2026, 7, 10);
    const dates = [9, 8, 7, 6, 5].map((day) => new Date(2026, 7, day));
    expect(computeStreak(dates, today)).toBe(5);
  });

  it("counts the same day repeated 3 times as 1", () => {
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak(
        [new Date(2026, 7, 10), new Date(2026, 7, 10), new Date(2026, 7, 10)],
        today,
      ),
    ).toBe(1);
  });

  it("counts multiple sessions on the same local day as 1 even at different times", () => {
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak(
        [
          new Date(2026, 7, 10, 6, 0),
          new Date(2026, 7, 10, 12, 0),
          new Date(2026, 7, 10, 18, 0),
        ],
        today,
      ),
    ).toBe(1);
  });

  it("is timezone-local: 23:30 and 00:30 are distinct local days", () => {
    // One hour apart across local midnight, but two DIFFERENT local calendar
    // days. A UTC-day grouping would collapse or split these differently
    // depending on the server zone; the contract is the local day.
    const today = new Date(2026, 7, 10);
    expect(
      computeStreak(
        [new Date(2026, 7, 9, 23, 30), new Date(2026, 7, 10, 0, 30)],
        today,
      ),
    ).toBe(2);
  });

  it("is independent of input order", () => {
    const today = new Date(2026, 7, 10);
    const shuffled = [
      new Date(2026, 7, 8),
      new Date(2026, 7, 10),
      new Date(2026, 7, 9),
    ];
    expect(computeStreak(shuffled, today)).toBe(3);
  });

  it("returns 2 for a month boundary: Jan 31 and Feb 1 (local) are consecutive", () => {
    const today = new Date(2026, 1, 1);
    expect(
      computeStreak([new Date(2026, 0, 31), new Date(2026, 1, 1)], today),
    ).toBe(2);
  });
});
