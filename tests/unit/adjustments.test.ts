import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  decideForInjuries,
  stressedRegions,
  INJURY_REGIONS,
} from "@/lib/injuries";
import {
  activeDeload,
  applyDeload,
  deloadEndDate,
  overlaps,
} from "@/lib/deload";

describe("injury rules", () => {
  it("maps lifts (and clones of them) to the areas they load", () => {
    expect(stressedRegions("Squat")).toEqual(["LOWER_BACK", "KNEE"]);
    expect(stressedRegions("Tempo Squat (variation)")).toEqual([
      "LOWER_BACK",
      "KNEE",
    ]);
    expect(stressedRegions("Goblet Squat")).toEqual(["KNEE"]);
    expect(stressedRegions("Seated Dumbbell Press")).toEqual(["SHOULDER"]);
    expect(stressedRegions("Dumbbell Bench Press")).toEqual([]);
    expect(stressedRegions("Lateral Raise")).toEqual([]);
  });

  it("swaps a risky lift for the library's safer alternative", () => {
    expect(decideForInjuries("Squat", ["LOWER_BACK"])).toEqual({
      action: "swap",
      region: "LOWER_BACK",
      swapTo: "Leg Press",
    });
    expect(decideForInjuries("Deadlift", ["LOWER_BACK"])).toMatchObject({
      swapTo: "Leg Curl",
    });
    expect(decideForInjuries("Overhead Press", ["SHOULDER"])).toMatchObject({
      swapTo: "Lateral Raise",
    });
    expect(decideForInjuries("Bench Press", ["KNEE"])).toEqual({
      action: "ok",
    });
  });

  it("never swaps into a lift that loads another injured area", () => {
    // Leg Press would spare the back but load the knee, so Hip Thrust instead.
    expect(decideForInjuries("Squat", ["LOWER_BACK", "KNEE"])).toMatchObject({
      region: "KNEE",
      swapTo: "Hip Thrust",
    });
  });

  it("every swap target exists in the public library and is safe for its area", () => {
    const seed = readFileSync("scripts/seed-exercises.ts", "utf8");
    const library = new Set(
      [...seed.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]),
    );
    for (const name of library) {
      for (const region of INJURY_REGIONS) {
        const d = decideForInjuries(name, [region]);
        if (d.action !== "swap") continue;
        expect(library.has(d.swapTo), `${name} -> ${d.swapTo}`).toBe(true);
        expect(stressedRegions(d.swapTo)).not.toContain(region);
      }
    }
  });
});

describe("deload maths", () => {
  const deload = {
    id: "d1",
    startDate: "2026-10-12",
    endDate: "2026-10-18",
    volumeCut: 40,
    intensityCut: 10,
  };

  it("covers its dates inclusively", () => {
    expect(activeDeload([deload], "2026-10-12")).toBe(deload);
    expect(activeDeload([deload], "2026-10-18")).toBe(deload);
    expect(activeDeload([deload], "2026-10-19")).toBeNull();
    expect(deloadEndDate("2026-10-12", 1)).toBe("2026-10-18");
    expect(deloadEndDate("2026-12-28", 2)).toBe("2027-01-10");
    expect(
      overlaps(deload, { startDate: "2026-10-18", endDate: "2026-10-24" }),
    ).toBe(true);
    expect(
      overlaps(deload, { startDate: "2026-10-19", endDate: "2026-10-25" }),
    ).toBe(false);
  });

  it("drops sets, takes weight off, and caps effort", () => {
    expect(
      applyDeload(
        { targetSets: 5, targetWeightKg: 100, targetRpe: 8.5 },
        deload,
        "Barbell",
      ),
    ).toEqual({ targetSets: 3, targetWeightKg: 90, targetRpe: 7 });
    expect(
      applyDeload(
        { targetSets: 1, targetWeightKg: null, targetRpe: null },
        deload,
        "Barbell",
      ),
    ).toEqual({ targetSets: 1, targetWeightKg: null, targetRpe: 7 });
    expect(
      applyDeload(
        { targetSets: 3, targetWeightKg: 60, targetRpe: 6 },
        { volumeCut: 30, intensityCut: 0 },
        "Barbell",
      ),
    ).toMatchObject({ targetWeightKg: 60, targetRpe: 6 });
  });
});

// ── Routes against an in-memory Prisma stand-in ─────────────────────────────

const st = vi.hoisted(() => ({
  template: null as unknown,
  deloads: [] as Array<Record<string, unknown>>,
  injuries: [] as Array<Record<string, unknown>>,
  publicExercises: [] as Array<Record<string, unknown>>,
  created: [] as Array<Record<string, unknown>>,
  sessionData: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "me" }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    workoutTemplate: { findFirst: vi.fn(async () => st.template) },
    workoutSession: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        st.sessionData = data;
        return { id: "s1" };
      }),
      findUniqueOrThrow: vi.fn(async () => ({
        id: "s1",
        workoutExercises: [],
      })),
    },
    workoutSet: { findMany: vi.fn(async () => []) },
    workoutExercise: {
      createMany: vi.fn(
        async ({ data }: { data: Array<Record<string, unknown>> }) => {
          st.created.push(...data);
          return { count: data.length };
        },
      ),
    },
    deload: {
      findMany: vi.fn(async () => st.deloads),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "new",
        ...data,
      })),
    },
    injury: {
      findMany: vi.fn(async () => st.injuries),
      findFirst: vi.fn(
        async ({ where }: { where: { region: string } }) =>
          st.injuries.find((i) => i.region === where.region) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "i1",
        ...data,
      })),
    },
    exercise: { findMany: vi.fn(async () => st.publicExercises) },
  },
}));

import { POST as startSession } from "@/app/api/workouts/sessions/route";
import { POST as addInjury } from "@/app/api/injuries/route";
import { POST as scheduleDeload } from "@/app/api/deloads/route";

const ctx = { params: Promise.resolve({}) };
const post = (url: string, body: unknown) =>
  new Request(`http://x${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  st.deloads = [];
  st.injuries = [];
  st.publicExercises = [];
  st.created = [];
  st.sessionData = null;
  st.template = {
    id: "t1",
    name: "Leg day",
    templateExercises: [
      {
        exerciseId: "squat",
        order: 1,
        notes: null,
        targetSets: 5,
        targetRepsMin: 5,
        targetRepsMax: 5,
        targetRpe: "8",
        targetPercent1RM: null,
        targetWeightKg: "100",
        exercise: { id: "squat", name: "Squat", equipment: "Barbell" },
      },
      {
        exerciseId: "curl",
        order: 2,
        notes: null,
        targetSets: 3,
        targetRepsMin: 10,
        targetRepsMax: 12,
        targetRpe: null,
        targetPercent1RM: null,
        targetWeightKg: null,
        exercise: { id: "curl", name: "Leg Curl", equipment: "Machine" },
      },
    ],
  };
});

describe("starting a workout applies injuries and deloads", () => {
  it("swaps squat for leg press with a lower-back injury, keeping sets and reps", async () => {
    st.injuries = [{ region: "LOWER_BACK" }];
    st.publicExercises = [
      { id: "legpress", name: "Leg Press", equipment: "Machine" },
    ];

    const res = await startSession(
      post("/api/workouts/sessions?tz=-330", { templateId: "t1" }),
      ctx,
    );
    expect(res.status).toBe(201);

    expect(st.created[0]).toMatchObject({
      exerciseId: "legpress",
      swappedFromName: "Squat",
      swapRegion: "LOWER_BACK",
      targetSets: 5,
      targetRepsMin: 5,
      // The squat's fixed 100 kg target doesn't carry over to a leg press.
      targetWeightKg: null,
    });
    expect(st.created[1]).toMatchObject({
      exerciseId: "curl",
      swappedFromName: null,
    });
  });

  it("applies the deload covering the user's today", async () => {
    st.deloads = [
      {
        id: "d1",
        startDate: "2000-01-01",
        endDate: "2999-12-31",
        volumeCut: 40,
        intensityCut: 10,
      },
    ];

    await startSession(
      post("/api/workouts/sessions?tz=-330", { templateId: "t1" }),
      ctx,
    );

    expect(st.sessionData).toMatchObject({ deloadId: "d1" });
    expect(st.created[0]).toMatchObject({
      targetSets: 3,
      targetWeightKg: 90,
      targetRpe: 7,
    });
    expect(st.created[1]).toMatchObject({ targetSets: 2, targetRpe: 7 });
  });
});

describe("adjustment APIs", () => {
  it("refuses a second active injury for the same area", async () => {
    expect(
      (await addInjury(post("/api/injuries", { region: "KNEE" }), ctx)).status,
    ).toBe(201);
    st.injuries = [{ id: "i1", region: "KNEE" }];
    expect(
      (await addInjury(post("/api/injuries", { region: "KNEE" }), ctx)).status,
    ).toBe(409);
  });

  it("schedules a deload, but not in the past, overlapping, or with odd cuts", async () => {
    const body = { weeks: 1, volumeCut: 40, intensityCut: 10 };
    const res = await scheduleDeload(
      post("/api/deloads?tz=-330", {
        ...body,
        startDate: "2999-01-04",
        weeks: 2,
      }),
      ctx,
    );
    expect(res.status).toBe(201);
    expect((await res.json()).endDate).toBe("2999-01-17");

    expect(
      (
        await scheduleDeload(
          post("/api/deloads", { ...body, startDate: "2000-01-03" }),
          ctx,
        )
      ).status,
    ).toBe(400);

    st.deloads = [{ startDate: "2999-01-04", endDate: "2999-01-17" }];
    expect(
      (
        await scheduleDeload(
          post("/api/deloads", { ...body, startDate: "2999-01-11" }),
          ctx,
        )
      ).status,
    ).toBe(409);

    expect(
      (
        await scheduleDeload(
          post("/api/deloads", {
            ...body,
            startDate: "2999-03-01",
            volumeCut: 45,
          }),
          ctx,
        )
      ).status,
    ).toBe(400);
  });
});
