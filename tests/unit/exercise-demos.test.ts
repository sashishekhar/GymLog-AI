import { existsSync, readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  DEMO_MEDIA_VERSION,
  DEMOS_WITHOUT_PHOTOS,
  LIBRARY_DEMO_KEYS,
  demoFrameUrl,
  demoKeyFor,
  demoThumbUrl,
} from "@/lib/exercise-demos";
import { DEMO_STEPS } from "@/lib/exercise-demo-steps";
import { youtubeLinkSchema } from "@/lib/schemas";
import {
  canonicalYouTubeUrl,
  parseYouTubeUrl,
  youtubeEmbedUrl,
  youtubeSearchUrl,
} from "@/lib/youtube";

const seed = readFileSync("scripts/seed-exercises.ts", "utf8");
const libraryNames = [...seed.matchAll(/\{\s*name: "([^"]+)",[^}]*\}/g)].map(
  (m) => m[1],
);
const keys = [...new Set(Object.values(LIBRARY_DEMO_KEYS))].filter(
  (key) => !DEMOS_WITHOUT_PHOTOS.has(key),
);

describe("library demo data", () => {
  it("decides a demo (or explicitly none) for every library exercise", () => {
    expect(Object.keys(LIBRARY_DEMO_KEYS).sort()).toEqual(
      [...libraryNames].sort(),
    );
  });

  it("has photos for all but a few, which are explicitly listed", () => {
    expect([...DEMOS_WITHOUT_PHOTOS].sort()).toEqual([
      "burpee",
      "pendlay-row",
      "pike-push-ups",
      "shoulder-dislocates",
    ]);
    for (const key of DEMOS_WITHOUT_PHOTOS) {
      expect(Object.values(LIBRARY_DEMO_KEYS)).toContain(key);
    }
  });

  it("has both photos, a thumbnail and steps for every demo", () => {
    for (const key of keys) {
      for (const url of [
        demoFrameUrl(key, 0),
        demoFrameUrl(key, 1),
        demoThumbUrl(key),
      ]) {
        expect(existsSync(`public${url}`), url).toBe(true);
      }
      expect(DEMO_STEPS[key]?.length, key).toBeGreaterThan(0);
    }
  });

  it("serves photos from the versioned folder the service worker caches", () => {
    expect(demoFrameUrl("squat", 1)).toBe(
      `/exercise-media/${DEMO_MEDIA_VERSION}/squat-1.webp`,
    );
    expect(readFileSync("public/sw.js", "utf8")).toContain(
      '"/exercise-media/"',
    );
  });

  it("the migration sets every library demo key", () => {
    const sql = readFileSync(
      "prisma/migrations/20261025150000_exercise_demos/migration.sql",
      "utf8",
    );
    for (const [name, key] of Object.entries(LIBRARY_DEMO_KEYS)) {
      expect(sql, name).toContain(`('${name.replace(/'/g, "''")}', '${key}')`);
    }
  });

  it("an exercise's own demo key wins; otherwise the library name decides", () => {
    expect(demoKeyFor({ name: "Tempo Bench", demoKey: "bench-press" })).toBe(
      "bench-press",
    );
    expect(demoKeyFor({ name: "Squat" })).toBe("squat");
    expect(demoKeyFor({ name: "Face Pull (Shoulders)" })).toBe("face-pull");
    expect(demoKeyFor({ name: "Burpee" })).toBe("burpee");
    expect(demoKeyFor({ name: "My Made-Up Lift", demoKey: null })).toBeNull();
  });
});

describe("parseYouTubeUrl", () => {
  const id = "dQw4w9WgXcQ";

  it.each([
    [`https://www.youtube.com/watch?v=${id}`, 0, false],
    [`https://youtube.com/watch?v=${id}&t=90`, 90, false],
    [`https://m.youtube.com/watch?v=${id}&t=1m30s`, 90, false],
    [`youtube.com/watch?v=${id}`, 0, false],
    [`https://youtu.be/${id}?t=45`, 45, false],
    [`https://youtu.be/${id}?si=abc123`, 0, false],
    [`https://www.youtube.com/shorts/${id}`, 0, true],
    [`https://www.youtube.com/embed/${id}?start=12`, 12, false],
    [`https://www.youtube-nocookie.com/embed/${id}`, 0, false],
    [`https://music.youtube.com/watch?v=${id}`, 0, false],
    [`  https://youtu.be/${id}  `, 0, false],
  ])("reads %s", (input, start, vertical) => {
    expect(parseYouTubeUrl(input)).toEqual({ id, start, vertical });
  });

  it.each([
    "",
    "not a link",
    "https://vimeo.com/123456",
    `https://youtube.com.evil.com/watch?v=${id}`,
    `https://evil.com/?v=${id}`,
    `javascript:alert(1)//youtube.com/watch?v=${id}`,
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ<script>",
    "https://www.youtube.com/channel/UC1234567890",
    "https://www.instagram.com/reel/abc",
  ])("rejects %s", (input) => {
    expect(parseYouTubeUrl(input)).toBeNull();
  });

  it("rebuilds every URL from the id only", () => {
    const ref = { id, start: 30, vertical: false };
    expect(canonicalYouTubeUrl(ref)).toBe(
      `https://www.youtube.com/watch?v=${id}&t=30s`,
    );
    expect(canonicalYouTubeUrl({ ...ref, vertical: true })).toBe(
      `https://www.youtube.com/shorts/${id}`,
    );
    const embed = youtubeEmbedUrl(ref);
    expect(
      embed.startsWith(`https://www.youtube-nocookie.com/embed/${id}?`),
    ).toBe(true);
    expect(embed).toContain("start=30");
    expect(embed).toContain("playsinline=1");
    expect(youtubeSearchUrl("Bench Press")).toBe(
      "https://www.youtube.com/results?search_query=Bench%20Press%20exercise%20form",
    );
  });
});

describe("youtubeLinkSchema", () => {
  it("stores canonical links and treats empty as removal", () => {
    expect(youtubeLinkSchema.parse("https://youtu.be/dQw4w9WgXcQ?t=5")).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5s",
    );
    expect(youtubeLinkSchema.parse("")).toBeNull();
    expect(youtubeLinkSchema.parse(null)).toBeNull();
    expect(youtubeLinkSchema.safeParse("https://vimeo.com/1").success).toBe(
      false,
    );
  });
});
