import { describe, expect, it } from "vitest";

import { getLandingFacts } from "@/lib/landing-facts";
import { PROGRAMS } from "@/lib/programs";

describe("getLandingFacts", () => {
  const facts = getLandingFacts();

  it("counts the real programs and library exercises", () => {
    expect(facts.programCount).toBe(PROGRAMS.length);
    expect(facts.exerciseCount).toBeGreaterThan(0);
  });

  // A renamed slug would silently drop a card from the landing page.
  it("finds every featured program", () => {
    expect(facts.featuredPrograms).toHaveLength(6);
    expect(facts.featuredPrograms[0].name).toBe("Founder's Split");
  });

  it("formats each card for display", () => {
    for (const program of facts.featuredPrograms) {
      expect(program.days).toBeGreaterThan(0);
      expect(program.minutes).toBeGreaterThan(0);
      expect(program.level).not.toBe("");
      expect(program.equipment).not.toBe("");
      expect(program.exercises).toMatch(/exercises?$/);
    }
  });
});
