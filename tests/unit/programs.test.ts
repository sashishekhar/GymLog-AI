import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

import {
  allProgramExerciseNames,
  daysPerWeek,
  excludedIn,
  exercisesPerWorkout,
  findProgram,
  formatPrescription,
  matchProgram,
  programMinutes,
  restSeconds,
  sizeBucket,
  timeBucket,
  workoutMinutes,
  type RoutineShape,
  programRoutineDays,
  programTemplateRows,
  PROGRAMS,
  uniqueName,
  WEEK,
} from "@/lib/programs";
import { createRoutineSchema, templateSchema } from "@/lib/schemas";
import { RPE_VALUES } from "@/lib/training";

// name → equipment / primary muscle, straight from the public library seed.
const seed = readFileSync("scripts/seed-exercises.ts", "utf8");
const seedEntries = [...seed.matchAll(/\{\s*name: "([^"]+)",[^}]*\}/g)];
const library = new Map(
  seedEntries.map((m) => [
    m[1],
    /equipment: "([^"]+)"/.exec(m[0])?.[1] ?? null,
  ]),
);
const muscleOf = new Map(
  seedEntries.map((m) => [
    m[1],
    /primaryMuscleGroup: "([^"]+)"/.exec(m[0])?.[1] ?? null,
  ]),
);

describe("program library data", () => {
  it("parses the seed library", () => {
    expect(library.size).toBeGreaterThan(50);
    expect(library.get("Bench Press")).toBe("Barbell");
  });

  it("has unique slugs and unique template names", () => {
    const slugs = PROGRAMS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const names = PROGRAMS.flatMap((p) => p.workouts.map((w) => w.name));
    expect(new Set(names).size).toBe(names.length);
  });

  for (const program of PROGRAMS) {
    describe(program.name, () => {
      it("only uses exercises from the public library", () => {
        for (const workout of program.workouts) {
          for (const exercise of workout.exercises) {
            expect(library.has(exercise.name), exercise.name).toBe(true);
          }
        }
      });

      it("schedules every workout on a real weekday", () => {
        const used = new Set(Object.values(program.schedule));
        program.workouts.forEach((_, index) =>
          expect(used.has(index), program.workouts[index].name).toBe(true),
        );
        for (const index of used) {
          expect(program.workouts[index!]).toBeDefined();
        }
        expect(daysPerWeek(program)).toBeGreaterThanOrEqual(2);
      });

      it("has sane prescriptions", () => {
        for (const workout of program.workouts) {
          expect(workout.short.length).toBeLessThanOrEqual(5); // week strip
          const names = workout.exercises.map((e) => e.name);
          expect(new Set(names).size).toBe(names.length);
          for (const e of workout.exercises) {
            expect(e.reps[0]).toBeLessThanOrEqual(e.reps[1]);
            if (e.rpe !== undefined) expect(RPE_VALUES).toContain(e.rpe);
          }
        }
      });

      it("builds templates and a routine the normal API would accept", () => {
        const ids = new Map([...library.keys()].map((n) => [n, `id:${n}`]));
        const templateIds: string[] = [];
        for (const workout of program.workouts) {
          const rows = programTemplateRows(workout, ids);
          const body = {
            name: workout.name,
            exercises: rows.map((r) => ({
              exerciseId: r.exerciseId,
              targetSets: r.targetSets,
              targetRepsMin: r.targetRepsMin,
              targetRepsMax: r.targetRepsMax,
              targetRpe: r.targetRpe ?? undefined,
            })),
          };
          expect(templateSchema.safeParse(body).success).toBe(true);
          expect(rows.map((r) => r.order)).toEqual(rows.map((_, i) => i + 1));
          templateIds.push(`t:${workout.name}`);
        }
        const days = programRoutineDays(program, templateIds);
        expect(days.map((d) => d.dayOfWeek)).toEqual([...WEEK]);
        expect(days.filter((d) => !d.isRestDay)).toHaveLength(
          daysPerWeek(program),
        );
        expect(
          createRoutineSchema.safeParse({
            name: program.name,
            days: days.map(({ dayOfWeek, isRestDay, templateId }) => ({
              dayOfWeek,
              isRestDay,
              templateId,
            })),
          }).success,
        ).toBe(true);
      });

      const kit: Partial<Record<string, string[]>> = {
        DUMBBELLS: ["Dumbbell", "Bodyweight"],
        MACHINES: ["Machine", "Cable"],
        BODYWEIGHT: ["Bodyweight"],
      };
      const allowed = kit[program.equipment];
      if (allowed) {
        it(`really needs only: ${allowed.join(" / ")}`, () => {
          for (const workout of program.workouts) {
            for (const e of workout.exercises) {
              expect(allowed, e.name).toContain(library.get(e.name));
            }
          }
        });
      }
    });
  }
});

describe("helpers", () => {
  it("uniqueName adds (2), (3)… and never repeats itself", () => {
    const taken = new Set(["push", "push (2)"]);
    expect(uniqueName("Push", taken)).toBe("Push (3)");
    expect(uniqueName("Push", taken)).toBe("Push (4)");
    expect(uniqueName("Pull", taken)).toBe("Pull");
    expect(uniqueName("PULL", taken)).toBe("PULL (2)");
  });

  it("formatPrescription", () => {
    expect(formatPrescription({ sets: 4, reps: [6, 8], rpe: 8 })).toBe(
      "4 × 6–8 @ RPE 8",
    );
    expect(formatPrescription({ sets: 5, reps: [5, 5] })).toBe("5 × 5");
    expect(
      formatPrescription({ sets: 3, reps: [5, null], percent1RM: 80 }),
    ).toBe("3 × 5 · 80% of max");
    expect(formatPrescription({ sets: null, reps: [null, null] })).toBe(
      "— × —",
    );
  });
});

// ── Routes against an in-memory database ───────────────────────────────────

type Row = Record<string, unknown> & { id: string };

const st = vi.hoisted(() => ({
  me: "me",
  exercises: [] as Array<Record<string, unknown> & { id: string }>,
  templates: [] as Array<Record<string, unknown> & { id: string }>,
  routines: [] as Array<Record<string, unknown> & { id: string }>,
  excluded: [] as Array<Record<string, unknown> & { id: string }>,
  seq: 0,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(async () => ({ id: st.me })),
}));
vi.mock("@/lib/rate-limit", () => ({ withRateLimit: vi.fn(async () => null) }));

vi.mock("@/lib/db", () => {
  type Where = Record<string, unknown>;
  const match = (row: Record<string, unknown>, where: Where): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (key === "AND") return (value as Where[]).every((w) => match(row, w));
      if (key === "OR") return (value as Where[]).some((w) => match(row, w));
      if (value && typeof value === "object") {
        const f = value as { in?: string[]; equals?: string; mode?: string };
        const field = String(row[key]);
        if (f.in) return f.in.includes(field);
        if (f.equals !== undefined) {
          return f.mode === "insensitive"
            ? field.toLowerCase() === f.equals.toLowerCase()
            : field === f.equals;
        }
      }
      return row[key] === value;
    });
  const id = (prefix: string) => `${prefix}-${++st.seq}`;
  const withExercises = (t: Row) => ({
    ...t,
    templateExercises: (t.templateExercises as Row[]).map((te) => ({
      ...te,
      exercise: st.exercises.find((e) => e.id === te.exerciseId),
    })),
  });

  const withDays = (r: Row) => ({
    ...r,
    days: [...(r.days as Row[])]
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
      .map((d) => {
        const t = st.templates.find((row) => row.id === d.templateId);
        return { ...d, workoutTemplate: t ? withExercises(t) : null };
      }),
  });

  const db = {
    exercise: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        st.exercises.filter((e) => match(e, where)),
      ),
      create: vi.fn(async ({ data }: { data: Where }) => {
        const row = { id: id("ex"), ...data };
        st.exercises.push(row);
        return row;
      }),
    },
    workoutTemplate: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        st.templates.filter((t) => match(t, where)),
      ),
      findFirst: vi.fn(
        async ({ where }: { where: Where }) =>
          st.templates.find((t) => match(t, where)) ?? null,
      ),
      findUnique: vi.fn(async ({ where }: { where: Where }) => {
        const t = st.templates.find((row) => match(row, where));
        return t ? withExercises(t) : null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Where }) => {
          const t = st.templates.find((row) => row.id === where.id)!;
          Object.assign(t, data);
          return t;
        },
      ),
      updateMany: vi.fn(
        async ({ where, data }: { where: Where; data: Where }) => {
          const rows = st.templates.filter((t) => match(t, where));
          rows.forEach((t) => Object.assign(t, data));
          return { count: rows.length };
        },
      ),
      create: vi.fn(async ({ data }: { data: Where }) => {
        const { templateExercises, ...rest } = data as {
          templateExercises: { create: Row[] };
        };
        const row = {
          id: id("tpl"),
          shareCode: null,
          ...rest,
          templateExercises: templateExercises.create,
        };
        st.templates.push(row);
        return row;
      }),
    },
    weeklyRoutine: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        st.routines.filter((r) => match(r, where)),
      ),
      findFirst: vi.fn(async ({ where }: { where: Where }) => {
        const r = st.routines.find((row) => match(row, where));
        return r ? withDays(r) : null;
      }),
      findUnique: vi.fn(async ({ where }: { where: Where }) => {
        const r = st.routines.find((row) => match(row, where));
        return r ? withDays(r) : null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Where }) => {
          const r = st.routines.find((row) => row.id === where.id)!;
          Object.assign(r, data);
          return r;
        },
      ),
      updateMany: vi.fn(
        async ({ where, data }: { where: Where; data: Where }) => {
          const rows = st.routines.filter((r) => match(r, where));
          rows.forEach((r) => Object.assign(r, data));
          return { count: rows.length };
        },
      ),
      create: vi.fn(async ({ data }: { data: Where }) => {
        const { days, ...rest } = data as { days: { create: Row[] } };
        const row = { id: id("rt"), ...rest, days: days.create };
        st.routines.push(row);
        return row;
      }),
    },
    excludedExercise: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        st.excluded
          .filter((e) => match(e, where))
          .sort((a, b) => String(a.name).localeCompare(String(b.name))),
      ),
      deleteMany: vi.fn(async ({ where }: { where: Where }) => {
        const before = st.excluded.length;
        st.excluded = st.excluded.filter((e) => !match(e, where));
        return { count: before - st.excluded.length };
      }),
      createMany: vi.fn(async ({ data }: { data: Where[] }) => {
        data.forEach((row) => st.excluded.push({ id: id("exc"), ...row }));
        return { count: data.length };
      }),
    },
    $transaction: vi.fn(async (arg: unknown) =>
      typeof arg === "function"
        ? (arg as (tx: unknown) => unknown)(db)
        : Promise.all(arg as Promise<unknown>[]),
    ),
  };
  return { db };
});

import { POST as importProgramRoute } from "@/app/api/programs/[slug]/import/route";
import {
  POST as shareOn,
  DELETE as shareOff,
} from "@/app/api/templates/[id]/share/route";
import { GET as previewRoute } from "@/app/api/shared-templates/[code]/route";
import { POST as importSharedRoute } from "@/app/api/shared-templates/[code]/import/route";
import {
  GET as routineShareState,
  POST as routineShareOn,
  DELETE as routineShareOff,
} from "@/app/api/routines/[id]/share/route";
import { GET as routinePreviewRoute } from "@/app/api/shared-routines/[code]/route";
import { POST as importRoutineRoute } from "@/app/api/shared-routines/[code]/import/route";
import {
  GET as readPreferences,
  PUT as savePreferences,
} from "@/app/api/preferences/excluded-exercises/route";

const ctx = (params: Record<string, string>) => ({
  params: Promise.resolve(params),
});
const req = (body?: unknown) =>
  new Request("http://x/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const publicLibrary = () =>
  [...library.entries()].map(([name, equipment]) => ({
    id: `pub:${name}`,
    userId: null,
    isPublic: true,
    name,
    equipment,
    primaryMuscleGroup: "Any",
  }));

beforeEach(() => {
  st.me = "me";
  st.seq = 0;
  st.exercises = publicLibrary();
  st.templates = [];
  st.routines = [];
  st.excluded = [];
});

describe("POST /api/programs/<slug>/import", () => {
  it("404s for an unknown program", async () => {
    const res = await importProgramRoute(req({}), ctx({ slug: "nope" }));
    expect(res.status).toBe(404);
  });

  it("adds the workouts as the user's own templates", async () => {
    const res = await importProgramRoute(
      req(),
      ctx({ slug: "push-pull-legs" }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.routine).toBeNull();
    expect(body.templates.map((t: { name: string }) => t.name)).toEqual([
      "PPL Push",
      "PPL Pull",
      "PPL Legs",
    ]);
    expect(st.templates.every((t) => t.userId === "me")).toBe(true);
    const push = st.templates[0].templateExercises as Row[];
    expect(push[0]).toMatchObject({
      exerciseId: "pub:Bench Press",
      order: 1,
      targetSets: 4,
      targetRepsMin: 6,
      targetRepsMax: 8,
      targetRpe: 8,
    });
    expect(st.routines).toHaveLength(0);
  });

  it("can also make it the active week, replacing the old one", async () => {
    st.routines.push({
      id: "old",
      userId: "me",
      name: "My week",
      isActive: true,
      days: [],
    });
    st.routines.push({
      id: "theirs",
      userId: "someone",
      name: "Theirs",
      isActive: true,
      days: [],
    });

    const res = await importProgramRoute(
      req({ setAsRoutine: true }),
      ctx({ slug: "strength-5x5" }),
    );
    expect(res.status).toBe(201);

    const routine = st.routines.find(
      (r) => r.id !== "old" && r.id !== "theirs",
    )!;
    expect(routine).toMatchObject({ userId: "me", isActive: true });
    expect(st.routines.find((r) => r.id === "old")!.isActive).toBe(false);
    expect(st.routines.find((r) => r.id === "theirs")!.isActive).toBe(true);

    const [a, b] = st.templates.map((t) => t.id);
    const days = routine.days as Array<{
      dayOfWeek: string;
      templateId: string | null;
      isRestDay: boolean;
    }>;
    expect(days).toHaveLength(7);
    expect(days.find((d) => d.dayOfWeek === "MONDAY")!.templateId).toBe(a);
    expect(days.find((d) => d.dayOfWeek === "WEDNESDAY")!.templateId).toBe(b);
    expect(days.find((d) => d.dayOfWeek === "FRIDAY")!.templateId).toBe(a);
    expect(days.find((d) => d.dayOfWeek === "SUNDAY")!.isRestDay).toBe(true);
  });

  it("adding a program twice doesn't create look-alike names", async () => {
    await importProgramRoute(req(), ctx({ slug: "strength-5x5" }));
    await importProgramRoute(req(), ctx({ slug: "strength-5x5" }));
    expect(st.templates.map((t) => t.name)).toEqual([
      "5×5 Workout A",
      "5×5 Workout B",
      "5×5 Workout A (2)",
      "5×5 Workout B (2)",
    ]);
  });

  it("refuses (and writes nothing) if the library is missing an exercise", async () => {
    st.exercises = st.exercises.filter((e) => e.name !== "Barbell Row");
    const res = await importProgramRoute(req(), ctx({ slug: "strength-5x5" }));
    expect(res.status).toBe(503);
    expect(st.templates).toHaveLength(0);
  });
});

describe("share links", () => {
  const ownTemplate = (overrides: Record<string, unknown> = {}) => {
    const row = {
      id: "t1",
      userId: "me",
      name: "My Push",
      description: "Heavy day",
      shareCode: null as string | null,
      templateExercises: [] as Row[],
      ...overrides,
    };
    st.templates.push(row);
    return row;
  };

  it("turning sharing on makes a 12-character code, and keeps it", async () => {
    const t = ownTemplate();
    const first = await shareOn(req(), ctx({ id: "t1" }));
    expect(first.status).toBe(201);
    const { shareCode } = await first.json();
    expect(shareCode).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(t.shareCode).toBe(shareCode);

    const again = await shareOn(req(), ctx({ id: "t1" }));
    expect((await again.json()).shareCode).toBe(shareCode);
  });

  it("can't share or unshare someone else's template", async () => {
    ownTemplate({ userId: "someone", shareCode: "AAAAAAAAAAAA" });
    expect((await shareOn(req(), ctx({ id: "t1" }))).status).toBe(404);
    expect((await shareOff(req(), ctx({ id: "t1" }))).status).toBe(404);
    expect(st.templates[0].shareCode).toBe("AAAAAAAAAAAA");
  });

  it("turning it off kills the link", async () => {
    ownTemplate({ shareCode: "AAAAAAAAAAAA" });
    expect((await shareOff(req(), ctx({ id: "t1" }))).status).toBe(200);
    st.me = "friend";
    const res = await previewRoute(req(), ctx({ code: "AAAAAAAAAAAA" }));
    expect(res.status).toBe(404);
  });

  it("rejects malformed codes without touching the database", async () => {
    const res = await previewRoute(req(), ctx({ code: "../../etc" }));
    expect(res.status).toBe(404);
  });

  describe("importing someone else's template", () => {
    beforeEach(() => {
      st.exercises.push(
        {
          id: "their-tempo",
          userId: "sharer",
          isPublic: false,
          name: "Tempo Bench",
          demoKey: "bench-press",
          videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          category: "STRENGTH",
          primaryMuscleGroup: "Chest",
          secondaryMuscles: [],
          equipment: "Barbell",
          force: "PUSH",
          mechanic: "COMPOUND",
          instructions: null,
        },
        {
          id: "their-landmine",
          userId: "sharer",
          isPublic: false,
          name: "Landmine Press",
          category: "STRENGTH",
          primaryMuscleGroup: "Shoulders",
          secondaryMuscles: [],
          equipment: "Barbell",
          force: "PUSH",
          mechanic: "COMPOUND",
          instructions: null,
        },
        {
          id: "my-landmine",
          userId: "friend",
          isPublic: false,
          name: "landmine press",
          primaryMuscleGroup: "Shoulders",
        },
      );
      st.templates.push({
        id: "src",
        userId: "sharer",
        name: "Push Day",
        description: "From my coach",
        shareCode: "Abc123_-Xyz9",
        templateExercises: [
          {
            exerciseId: "pub:Bench Press",
            order: 1,
            targetSets: 4,
            targetRepsMin: 5,
            targetRepsMax: 8,
            targetRpe: 8,
            targetPercent1RM: null,
            notes: "Pause on chest",
          },
          {
            exerciseId: "their-tempo",
            order: 2,
            targetSets: 3,
            targetRepsMin: 6,
            targetRepsMax: 8,
            targetRpe: null,
            targetPercent1RM: 70,
            notes: null,
          },
          {
            exerciseId: "their-landmine",
            order: 3,
            targetSets: 3,
            targetRepsMin: 8,
            targetRepsMax: 12,
            targetRpe: null,
            targetPercent1RM: null,
            notes: null,
          },
        ],
      });
      st.me = "friend";
    });

    it("previews the plan without leaking account details", async () => {
      const res = await previewRoute(req(), ctx({ code: "Abc123_-Xyz9" }));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ name: "Push Day", isOwn: false });
      expect(JSON.stringify(body)).not.toContain("sharer");
      expect(
        body.exercises.map((e: { name: string; custom: boolean }) => [
          e.name,
          e.custom,
        ]),
      ).toEqual([
        ["Bench Press", false],
        ["Tempo Bench", true],
        ["Landmine Press", true],
      ]);
    });

    it("copies it, reusing what the importer already has", async () => {
      const res = await importSharedRoute(req(), ctx({ code: "Abc123_-Xyz9" }));
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.copiedExercises).toBe(1);

      const copy = st.templates.find((t) => t.userId === "friend")!;
      expect(copy).toMatchObject({ name: "Push Day", shareCode: null });
      const rows = copy.templateExercises as Row[];
      const tempoCopy = st.exercises.find(
        (e) => e.userId === "friend" && e.name === "Tempo Bench",
      )!;
      expect(rows.map((r) => r.exerciseId)).toEqual([
        "pub:Bench Press", // public: reused
        tempoCopy.id, // sharer's private exercise: copied, never linked
        "my-landmine", // the friend already had one with that name
      ]);
      expect(rows[0]).toMatchObject({ notes: "Pause on chest", targetRpe: 8 });
      expect(rows[1]).toMatchObject({ targetPercent1RM: 70 });
      expect(tempoCopy).toMatchObject({
        isPublic: false,
        equipment: "Barbell",
        // Its demo photos and video travel with it.
        demoKey: "bench-press",
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      });

      // The source is untouched.
      expect(st.templates.find((t) => t.id === "src")!.userId).toBe("sharer");
    });

    it("importing twice gives a distinct name", async () => {
      await importSharedRoute(req(), ctx({ code: "Abc123_-Xyz9" }));
      await importSharedRoute(req(), ctx({ code: "Abc123_-Xyz9" }));
      expect(
        st.templates.filter((t) => t.userId === "friend").map((t) => t.name),
      ).toEqual(["Push Day", "Push Day (2)"]);
      // The custom exercise is copied once, then reused.
      expect(
        st.exercises.filter(
          (e) => e.userId === "friend" && e.name === "Tempo Bench",
        ),
      ).toHaveLength(1);
    });

    it("the owner sees it as their own", async () => {
      st.me = "sharer";
      const body = await (
        await previewRoute(req(), ctx({ code: "Abc123_-Xyz9" }))
      ).json();
      expect(body.isOwn).toBe(true);
      expect(body.exercises.every((e: { custom: boolean }) => !e.custom)).toBe(
        true,
      );
    });
  });
});

// ── Routine sharing ──────────────────────────────────────────────────────────

describe("matchProgram", () => {
  const shapeOf = (slug: string): RoutineShape => {
    const program = findProgram(slug)!;
    return {
      days: WEEK.map((dayOfWeek) => {
        const index = program.schedule[dayOfWeek];
        return {
          dayOfWeek,
          isRestDay: index === undefined,
          exercises:
            index === undefined
              ? null
              : program.workouts[index].exercises.map((e) => ({
                  name: e.name,
                  isPublic: true,
                  sets: e.sets,
                  repsMin: e.reps[0],
                  repsMax: e.reps[1],
                  rpe: e.rpe ?? null,
                  percent1RM: null,
                })),
        };
      }),
    };
  };

  it("recognises every program as itself", () => {
    for (const program of PROGRAMS) {
      expect(matchProgram(shapeOf(program.slug))?.slug).toBe(program.slug);
    }
  });

  it("any real change makes it the user's own routine", () => {
    const changed = (edit: (s: ReturnType<typeof shapeOf>) => void) => {
      const shape = shapeOf("push-pull-legs");
      edit(shape);
      return matchProgram(shape);
    };
    expect(changed((r) => (r.days[0].exercises![0].sets = 5))).toBeNull();
    expect(changed((r) => (r.days[0].exercises![0].name = "Squat"))).toBeNull();
    expect(
      changed((r) => (r.days[0].exercises![0].isPublic = false)),
    ).toBeNull();
    expect(
      changed((r) => (r.days[0].exercises![0].percent1RM = 80)),
    ).toBeNull();
    expect(changed((r) => r.days[0].exercises!.pop())).toBeNull();
    // A day with no workout on it still counts as rest.
    expect(changed((r) => (r.days[6].isRestDay = false))?.slug).toBe(
      "push-pull-legs",
    );
    expect(
      changed((r) => {
        r.days[0].isRestDay = true;
        r.days[0].exercises = null;
      }),
    ).toBeNull();
  });
});

describe("routine share links", () => {
  const library = (name: string) => `pub:${name}`;
  const template = (
    id: string,
    userId: string,
    name: string,
    rows: Array<Record<string, unknown>>,
  ) => {
    st.templates.push({
      id,
      userId,
      name,
      description: null,
      shareCode: null,
      templateExercises: rows,
    });
  };
  const row = (exerciseId: string, extra: Record<string, unknown> = {}) => ({
    exerciseId,
    targetSets: 3,
    targetRepsMin: 8,
    targetRepsMax: 12,
    targetRpe: null,
    targetPercent1RM: null,
    notes: null,
    ...extra,
  });

  beforeEach(() => {
    st.exercises.push({
      id: "their-zercher",
      userId: "sharer",
      isPublic: false,
      name: "Zercher Squat",
      category: "STRENGTH",
      primaryMuscleGroup: "Quads",
      secondaryMuscles: [],
      equipment: "Barbell",
      force: "PUSH",
      mechanic: "COMPOUND",
      instructions: null,
    });
    template("upper", "sharer", "Upper", [row(library("Bench Press"))]);
    template("lower", "sharer", "Lower", [
      row("their-zercher"),
      row(library("Leg Curl")),
    ]);
    st.routines.push({
      id: "week",
      userId: "sharer",
      name: "My Split",
      isActive: true,
      startDay: "MONDAY",
      summaryDay: "SUNDAY",
      shareCode: "Week123_-Abc",
      days: [
        {
          dayOfWeek: "MONDAY",
          order: 0,
          isRestDay: false,
          templateId: "upper",
        },
        {
          dayOfWeek: "TUESDAY",
          order: 1,
          isRestDay: false,
          templateId: "lower",
        },
        { dayOfWeek: "WEDNESDAY", order: 2, isRestDay: true, templateId: null },
        {
          dayOfWeek: "THURSDAY",
          order: 3,
          isRestDay: false,
          templateId: "upper",
        },
        {
          dayOfWeek: "FRIDAY",
          order: 4,
          isRestDay: false,
          templateId: "lower",
        },
      ],
    });
  });

  it("only the owner can turn sharing on or off", async () => {
    st.me = "friend";
    expect((await routineShareOn(req(), ctx({ id: "week" }))).status).toBe(404);
    expect((await routineShareOff(req(), ctx({ id: "week" }))).status).toBe(
      404,
    );
    expect(st.routines[0].shareCode).toBe("Week123_-Abc");

    st.me = "sharer";
    const res = await routineShareOn(req(), ctx({ id: "week" }));
    expect(await res.json()).toEqual({
      shareCode: "Week123_-Abc",
      program: null,
    });
  });

  it("previews the week and each workout once, without account details", async () => {
    st.me = "friend";
    const res = await routinePreviewRoute(req(), ctx({ code: "Week123_-Abc" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain("sharer");
    expect(body).toMatchObject({
      name: "My Split",
      isOwn: false,
      program: null,
    });
    expect(body.workouts.map((w: { name: string }) => w.name)).toEqual([
      "Upper",
      "Lower",
    ]);
    expect(body.days.map((d: { workout: number | null }) => d.workout)).toEqual(
      [0, 1, null, 0, 1],
    );
    expect(body.workouts[1].exercises[0]).toMatchObject({
      name: "Zercher Squat",
      custom: true,
    });
  });

  it("imports the week: each workout copied once, days pointing at the copies", async () => {
    st.me = "friend";
    st.routines.push({
      id: "mine",
      userId: "friend",
      name: "Old week",
      isActive: true,
      days: [],
    });
    const res = await importRoutineRoute(
      req({ setAsRoutine: true }),
      ctx({ code: "Week123_-Abc" }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.copiedExercises).toBe(1);

    const copies = st.templates.filter((t) => t.userId === "friend");
    expect(copies.map((t) => t.name)).toEqual(["Upper", "Lower"]);
    const zercher = st.exercises.find(
      (e) => e.userId === "friend" && e.name === "Zercher Squat",
    )!;
    expect((copies[1].templateExercises as Row[])[0].exerciseId).toBe(
      zercher.id,
    );

    const routine = st.routines.find((r) => r.id === body.routine.id)!;
    expect(routine).toMatchObject({ userId: "friend", isActive: true });
    expect(
      (routine.days as Array<{ templateId: string | null }>).map(
        (d) => d.templateId,
      ),
    ).toEqual([copies[0].id, copies[1].id, null, copies[0].id, copies[1].id]);
    expect(st.routines.find((r) => r.id === "mine")!.isActive).toBe(false);
    // The sharer's week is untouched.
    expect(st.routines.find((r) => r.id === "week")!.isActive).toBe(true);
  });

  it("can be added without switching weeks", async () => {
    st.me = "friend";
    st.routines.push({
      id: "mine",
      userId: "friend",
      name: "My Split",
      isActive: true,
      days: [],
    });
    const body = await (
      await importRoutineRoute(
        req({ setAsRoutine: false }),
        ctx({ code: "Week123_-Abc" }),
      )
    ).json();
    const routine = st.routines.find((r) => r.id === body.routine.id)!;
    expect(routine).toMatchObject({ isActive: false, name: "My Split (2)" });
    expect(st.routines.find((r) => r.id === "mine")!.isActive).toBe(true);
  });

  it("a dead or malformed link is a 404", async () => {
    st.me = "friend";
    expect(
      (await routinePreviewRoute(req(), ctx({ code: "AAAAAAAAAAAA" }))).status,
    ).toBe(404);
    expect(
      (await importRoutineRoute(req(), ctx({ code: "nope" }))).status,
    ).toBe(404);
  });

  it("an unchanged built-in program is shared as that program", async () => {
    st.me = "me";
    await importProgramRoute(
      req({ setAsRoutine: true }),
      ctx({ slug: "upper-lower" }),
    );
    const mine = st.routines.find(
      (r) => r.userId === "me" && r.name === "Upper / Lower",
    )!;

    const on = await (await routineShareOn(req(), ctx({ id: mine.id }))).json();
    expect(on.program).toEqual({ slug: "upper-lower", name: "Upper / Lower" });

    st.me = "friend";
    const preview = await (
      await routinePreviewRoute(req(), ctx({ code: on.shareCode }))
    ).json();
    expect(preview.program).toBe("upper-lower");

    // Edit one set count: now it's the user's own version.
    const upper = st.templates.find(
      (t) => t.userId === "me" && t.name === "Upper A",
    )!;
    (upper.templateExercises as Row[])[0].targetSets = 5;
    st.me = "me";
    const state = await (
      await routineShareState(req(), ctx({ id: mine.id }))
    ).json();
    expect(state).toEqual({ shareCode: on.shareCode, program: null });
  });
});

// ── Size, time and the never-include list ───────────────────────────────────

describe("time and size estimates", () => {
  it("rests longer for heavier sets, briefly in circuits", () => {
    expect(restSeconds(5)).toBe(180);
    expect(restSeconds(8)).toBe(120);
    expect(restSeconds(15)).toBe(75);
    expect(restSeconds(5, true)).toBe(45);
  });

  it("rounds to 5 minutes and counts warm-up and setup", () => {
    const one = {
      name: "x",
      short: "x",
      exercises: [{ name: "Squat", sets: 3, reps: [5, 5] as [number, number] }],
    };
    // 5 min warm-up + 1 min setup + 3 × (40 s + 180 s) = 17 min → 15
    expect(workoutMinutes(one)).toBe(15);
  });

  it("puts every program in a sensible bucket", () => {
    for (const program of PROGRAMS) {
      expect(["small", "medium", "large"]).toContain(sizeBucket(program));
      expect(["30", "45", "60", "60+"]).toContain(timeBucket(program));
      expect(programMinutes(program)).toBeGreaterThanOrEqual(20);
      expect(programMinutes(program)).toBeLessThanOrEqual(90);
    }
    expect(timeBucket(findProgram("express-30")!)).toBe("30");
  });
});

describe("Founder's Split", () => {
  const founder = findProgram("founders-split")!;

  it("is 5 days of 8–9 exercises, 70–80 minutes each", () => {
    expect(daysPerWeek(founder)).toBe(5);
    expect(exercisesPerWorkout(founder)).toEqual([8, 9]);
    for (const workout of founder.workouts) {
      const minutes = workoutMinutes(workout);
      expect(minutes, workout.name).toBeGreaterThanOrEqual(70);
      expect(minutes, workout.name).toBeLessThanOrEqual(80);
    }
  });

  it("hits every major muscle at least twice a week", () => {
    const sessionsPerMuscle = new Map<string, number>();
    for (const index of Object.values(founder.schedule)) {
      const muscles = new Set(
        founder.workouts[index!].exercises.map((e) => muscleOf.get(e.name)),
      );
      for (const muscle of muscles) {
        if (muscle)
          sessionsPerMuscle.set(
            muscle,
            (sessionsPerMuscle.get(muscle) ?? 0) + 1,
          );
      }
    }
    for (const muscle of [
      "Chest",
      "Back",
      "Shoulders",
      "Quads",
      "Hamstrings",
      "Biceps",
      "Triceps",
      "Calves",
    ]) {
      expect(sessionsPerMuscle.get(muscle) ?? 0, muscle).toBeGreaterThanOrEqual(
        2,
      );
    }
  });
});

describe("never-include list", () => {
  it("names the excluded exercises a program contains", () => {
    const ppl = findProgram("push-pull-legs")!;
    expect(excludedIn(ppl, new Set(["Squat", "Deadlift"]))).toEqual(["Squat"]);
    expect(excludedIn(ppl, new Set(["Deadlift"]))).toEqual([]);
  });

  it("offers every exercise any program uses, A–Z", () => {
    const names = allProgramExerciseNames();
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(names).toContain("Bodyweight Squat");
    expect(new Set(names).size).toBe(names.length);
  });

  it("the new bodyweight exercises are in the seed AND the migration", () => {
    const sql = readFileSync(
      "prisma/migrations/20261025140000_bodyweight_library_exercises/migration.sql",
      "utf8",
    );
    for (const name of [
      "Bodyweight Squat",
      "Bodyweight Lunge",
      "Inverted Row",
    ]) {
      expect(library.get(name), name).toBe("Bodyweight");
      expect(sql).toContain(`'${name}'`);
    }
  });
});

describe("GET/PUT /api/preferences/excluded-exercises", () => {
  it("saves to the account, drops unknown names and duplicates", async () => {
    st.me = "me";
    const put = await savePreferences(
      new Request("http://x/api", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          names: ["Deadlift", "Deadlift", "Not A Real Lift", "Squat"],
        }),
      }),
      ctx({}),
    );
    expect(put.status).toBe(200);
    expect(await put.json()).toEqual({ names: ["Deadlift", "Squat"] });

    const get = await readPreferences(req(), ctx({}));
    expect(await get.json()).toEqual({ names: ["Deadlift", "Squat"] });

    // Another user's list is separate.
    st.me = "friend";
    expect(await (await readPreferences(req(), ctx({}))).json()).toEqual({
      names: [],
    });
  });

  it("replaces the whole list, and an empty list clears it", async () => {
    st.me = "me";
    const send = (names: string[]) =>
      savePreferences(
        new Request("http://x/api", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ names }),
        }),
        ctx({}),
      );
    await send(["Deadlift"]);
    await send(["Bench Press"]);
    expect(await (await readPreferences(req(), ctx({}))).json()).toEqual({
      names: ["Bench Press"],
    });
    await send([]);
    expect(await (await readPreferences(req(), ctx({}))).json()).toEqual({
      names: [],
    });
  });

  it("rejects a malformed body", async () => {
    const res = await savePreferences(
      new Request("http://x/api", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ names: "Deadlift" }),
      }),
      ctx({}),
    );
    expect(res.status).toBe(400);
  });
});
