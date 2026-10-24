import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * The exercise edit / clone / form-cue routes against an in-memory stand-in
 * for Prisma. Covers the access rules (another user's private exercise is a
 * 404, the public library is read-only) and the duplicate-name guard. The
 * real-database version of the ownership checks lives in
 * tests/integration/exercises.test.ts.
 */

type Row = {
  id: string;
  userId: string | null;
  isPublic: boolean;
  name: string;
  category: string;
  primaryMuscleGroup: string;
  secondaryMuscles: string[];
  equipment: string | null;
  force: string | null;
  mechanic: string | null;
  instructions: string | null;
  demoKey?: string | null;
  videoUrl?: string | null;
};

const state = vi.hoisted(() => ({
  exercises: [] as Row[],
  notes: [] as Array<{
    userId: string;
    exerciseId: string;
    cue: string | null;
    videoUrl?: string | null;
  }>,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "me" }),
}));

vi.mock("@/lib/db", () => {
  type Where = {
    id?: string | { not: string };
    name?: { equals: string };
    OR?: Array<{ userId?: string; isPublic?: boolean }>;
  };
  const visible = (row: Row, w: Where) => {
    if (typeof w.id === "string" && row.id !== w.id) return false;
    if (typeof w.id === "object" && row.id === w.id.not) return false;
    if (w.name && row.name.toLowerCase() !== w.name.equals.toLowerCase())
      return false;
    if (
      w.OR &&
      !w.OR.some((c) => (c.userId ? row.userId === c.userId : row.isPublic))
    ) {
      return false;
    }
    return true;
  };
  const exercise = {
    findFirst: vi.fn(
      async ({ where }: { where: Where }) =>
        state.exercises.find((r) => visible(r, where)) ?? null,
    ),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<Row>;
      }) => {
        const row = state.exercises.find((r) => r.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
    ),
    create: vi.fn(async ({ data }: { data: Partial<Row> }) => {
      const row = { id: `ex-${state.exercises.length + 1}`, ...data } as Row;
      state.exercises.push(row);
      return row;
    }),
  };
  const key = (w: {
    userId_exerciseId: { userId: string; exerciseId: string };
  }) => w.userId_exerciseId;
  const exerciseNote = {
    findUnique: vi.fn(
      async ({ where }: { where: Parameters<typeof key>[0] }) => {
        const k = key(where);
        return (
          state.notes.find(
            (n) => n.userId === k.userId && n.exerciseId === k.exerciseId,
          ) ?? null
        );
      },
    ),
    create: vi.fn(
      async ({
        data,
      }: {
        data: { userId: string; exerciseId: string; cue: string };
      }) => {
        state.notes.push(data);
        return data;
      },
    ),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: Parameters<typeof key>[0];
        create: { userId: string; exerciseId: string; cue: string };
        update: { cue: string };
      }) => {
        const k = key(where);
        const found = state.notes.find(
          (n) => n.userId === k.userId && n.exerciseId === k.exerciseId,
        );
        if (found) Object.assign(found, update);
        else state.notes.push(create);
        return { cue: (found ?? create).cue, updatedAt: new Date(0) };
      },
    ),
    deleteMany: vi.fn(
      async ({ where }: { where: { userId: string; exerciseId: string } }) => {
        state.notes = state.notes.filter(
          (n) =>
            !(n.userId === where.userId && n.exerciseId === where.exerciseId),
        );
        return { count: 1 };
      },
    ),
  };
  const db = {
    exercise,
    exerciseNote,
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) =>
      fn({ exercise, exerciseNote }),
    ),
  };
  return { db };
});

import { PATCH as patchExercise } from "@/app/api/exercises/[id]/route";
import { POST as cloneExercise } from "@/app/api/exercises/[id]/clone/route";
import {
  GET as getNote,
  PUT as putNote,
} from "@/app/api/exercises/[id]/note/route";

function row(overrides: Partial<Row>): Row {
  return {
    id: "x",
    userId: null,
    isPublic: true,
    name: "Bench Press",
    category: "STRENGTH",
    primaryMuscleGroup: "Chest",
    secondaryMuscles: ["Triceps", "Shoulders"],
    equipment: "Barbell",
    force: "PUSH",
    mechanic: "COMPOUND",
    instructions: null,
    ...overrides,
  };
}

function send(
  handler: (
    req: Request,
    ctx: { params: Promise<Record<string, string>> },
  ) => Promise<Response>,
  id: string,
  method: string,
  body?: unknown,
) {
  return handler(
    new Request(`http://localhost/api/exercises/${id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(() => {
  state.exercises = [
    row({ id: "public-bench" }),
    row({
      id: "my-squat",
      userId: "me",
      isPublic: false,
      name: "Paused Squat",
      primaryMuscleGroup: "Quads",
    }),
    row({
      id: "their-secret",
      userId: "someone-else",
      isPublic: false,
      name: "Secret Lift",
    }),
  ];
  state.notes = [];
});

describe("PATCH /api/exercises/[id]", () => {
  it("renames the user's own exercise", async () => {
    const res = await send(patchExercise, "my-squat", "PATCH", {
      name: "Pin Squat",
    });
    expect(res.status).toBe(200);
    expect((await res.json()).name).toBe("Pin Squat");
  });

  it("refuses to edit a public library exercise", async () => {
    const res = await send(patchExercise, "public-bench", "PATCH", {
      name: "Mine Now",
    });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("READ_ONLY");
  });

  it("hides another user's exercise behind a 404", async () => {
    const res = await send(patchExercise, "their-secret", "PATCH", {
      name: "Stolen",
    });
    expect(res.status).toBe(404);
  });

  it("rejects a name that already exists in the visible library", async () => {
    const res = await send(patchExercise, "my-squat", "PATCH", {
      name: "bench press",
    });
    expect(res.status).toBe(409);
  });
});

describe("POST /api/exercises/[id]/clone", () => {
  it("copies a public exercise into a private one with the same muscles", async () => {
    const res = await send(cloneExercise, "public-bench", "POST", {
      name: "Tempo Bench Press",
    });
    expect(res.status).toBe(201);
    const clone = await res.json();
    expect(clone).toMatchObject({
      name: "Tempo Bench Press",
      userId: "me",
      isPublic: false,
      secondaryMuscles: ["Triceps", "Shoulders"],
      equipment: "Barbell",
    });
  });

  it("carries the user's form cue over to the copy", async () => {
    state.notes.push({
      userId: "me",
      exerciseId: "public-bench",
      cue: "Tuck the elbows",
    });
    const clone = await (
      await send(cloneExercise, "public-bench", "POST", {
        name: "Paused Bench",
      })
    ).json();
    expect(state.notes).toContainEqual({
      userId: "me",
      exerciseId: clone.id,
      cue: "Tuck the elbows",
    });
  });

  it("cannot clone another user's private exercise", async () => {
    const res = await send(cloneExercise, "their-secret", "POST", {
      name: "Copy",
    });
    expect(res.status).toBe(404);
  });

  it("rejects a duplicate name", async () => {
    const res = await send(cloneExercise, "public-bench", "POST", {
      name: "Bench Press",
    });
    expect(res.status).toBe(409);
  });
});

describe("/api/exercises/[id]/note", () => {
  it("saves, reads back, and clears a cue", async () => {
    expect(
      (await (await send(getNote, "public-bench", "GET")).json()).cue,
    ).toBeNull();

    const put = await send(putNote, "public-bench", "PUT", {
      cue: "  Drive through the heels  ",
    });
    expect(put.status).toBe(200);
    expect(
      (await (await send(getNote, "public-bench", "GET")).json()).cue,
    ).toBe("Drive through the heels");

    await send(putNote, "public-bench", "PUT", { cue: "" });
    expect(
      (await (await send(getNote, "public-bench", "GET")).json()).cue,
    ).toBeNull();
  });

  it("404s for an exercise the user can't see", async () => {
    expect((await send(getNote, "their-secret", "GET")).status).toBe(404);
    expect(
      (await send(putNote, "their-secret", "PUT", { cue: "hi" })).status,
    ).toBe(404);
  });
});

describe("exercise demos and videos", () => {
  it("attaches a YouTube link to the user's own exercise, stored canonically", async () => {
    const res = await send(patchExercise, "my-squat", "PATCH", {
      videoUrl: "https://youtu.be/dQw4w9WgXcQ?t=42",
    });
    expect(res.status).toBe(200);
    expect(state.exercises.find((e) => e.id === "my-squat")!.videoUrl).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
    );
  });

  it("refuses anything that isn't a YouTube link", async () => {
    const res = await send(patchExercise, "my-squat", "PATCH", {
      videoUrl: "https://evil.example/video",
    });
    expect(res.status).toBe(400);
    expect(state.exercises.find((e) => e.id === "my-squat")!.videoUrl).toBe(
      undefined,
    );
  });

  it("removes the link with null", async () => {
    state.exercises.find((e) => e.id === "my-squat")!.videoUrl =
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const res = await send(patchExercise, "my-squat", "PATCH", {
      videoUrl: null,
    });
    expect(res.status).toBe(200);
    expect(state.exercises.find((e) => e.id === "my-squat")!.videoUrl).toBe(
      null,
    );
  });

  it("can't attach a video to a library exercise", async () => {
    const res = await send(patchExercise, "public-bench", "PATCH", {
      videoUrl: "https://youtu.be/dQw4w9WgXcQ",
    });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("READ_ONLY");
  });

  it("a clone keeps the original's demo photos and video", async () => {
    state.exercises.find((e) => e.id === "public-bench")!.demoKey =
      "bench-press";
    const res = await send(cloneExercise, "public-bench", "POST", {
      name: "Tempo Bench",
    });
    expect(res.status).toBe(201);
    const clone = state.exercises.find((e) => e.name === "Tempo Bench")!;
    expect(clone).toMatchObject({ demoKey: "bench-press", isPublic: false });

    state.exercises.find((e) => e.id === "my-squat")!.videoUrl =
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    await send(cloneExercise, "my-squat", "POST", { name: "Pin Squat" });
    expect(state.exercises.find((e) => e.name === "Pin Squat")!.videoUrl).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
  });
});

describe("your own video for any exercise", () => {
  const video = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const readNote = async (id: string) =>
    (await send(getNote, id, "GET")).json();

  it("saves your pick for a library exercise and keeps your cue", async () => {
    await send(putNote, "public-bench", "PUT", { cue: "Tuck the elbows" });
    const put = await send(putNote, "public-bench", "PUT", {
      videoUrl: "https://youtu.be/dQw4w9WgXcQ",
    });
    expect(put.status).toBe(200);
    expect(await readNote("public-bench")).toMatchObject({
      cue: "Tuck the elbows",
      videoUrl: video,
    });
  });

  it("clearing the cue keeps the video; clearing both deletes the note", async () => {
    await send(putNote, "public-bench", "PUT", {
      cue: "Tuck the elbows",
      videoUrl: video,
    });
    await send(putNote, "public-bench", "PUT", { cue: "" });
    expect(await readNote("public-bench")).toMatchObject({
      cue: null,
      videoUrl: video,
    });
    await send(putNote, "public-bench", "PUT", { videoUrl: null });
    expect(state.notes).toHaveLength(0);
    expect(await readNote("public-bench")).toMatchObject({
      cue: null,
      videoUrl: null,
    });
  });

  it("rejects anything but YouTube, and an empty update", async () => {
    expect(
      (
        await send(putNote, "public-bench", "PUT", {
          videoUrl: "https://evil.example/x",
        })
      ).status,
    ).toBe(400);
    expect((await send(putNote, "public-bench", "PUT", {})).status).toBe(400);
    expect(state.notes).toHaveLength(0);
  });

  it("a clone carries your video over with your cue", async () => {
    await send(putNote, "public-bench", "PUT", {
      cue: "Tuck the elbows",
      videoUrl: video,
    });
    await send(cloneExercise, "public-bench", "POST", { name: "Spoto Press" });
    const clone = state.exercises.find((e) => e.name === "Spoto Press")!;
    expect(state.notes.find((n) => n.exerciseId === clone.id)).toMatchObject({
      cue: "Tuck the elbows",
      videoUrl: video,
    });
  });
});
