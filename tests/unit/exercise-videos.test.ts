import { describe, it, expect } from "vitest";

import { LIBRARY_DEMO_KEYS } from "@/lib/exercise-demos";
import { CHANNELS, LIBRARY_VIDEOS, videoFor } from "@/lib/exercise-videos";
import { parseYouTubeUrl } from "@/lib/youtube";

const demoKeys = new Set(Object.values(LIBRARY_DEMO_KEYS));
// 58 of 89 movements had a verified, on-topic video from the two channels;
// the rest fall back to "Search YouTube".
const MIN_COVERAGE = 58;

describe("curated library videos", () => {
  it("only uses known demo keys, valid YouTube links and the two channels", () => {
    for (const [key, video] of Object.entries(LIBRARY_VIDEOS)) {
      expect(demoKeys.has(key), key).toBe(true);
      expect(parseYouTubeUrl(video.url), `${key}: ${video.url}`).not.toBeNull();
      expect(Object.keys(CHANNELS), key).toContain(video.channel);
      expect(video.title.trim().length, key).toBeGreaterThan(0);
    }
  });

  it("covers most of the library", () => {
    expect(Object.keys(LIBRARY_VIDEOS).length).toBeGreaterThanOrEqual(
      MIN_COVERAGE,
    );
  });

  it("never reuses one video for two different movements", () => {
    const ids = Object.values(LIBRARY_VIDEOS).map(
      (v) => parseYouTubeUrl(v.url)!.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("videoFor: which video plays", () => {
  const [curatedKey] = Object.keys(LIBRARY_VIDEOS);
  const personal = "https://youtu.be/aaaaaaaaaaa";
  const own = "https://youtu.be/bbbbbbbbbbb";

  it("prefers your own pick, then the exercise's link, then the curated one", () => {
    expect(
      videoFor({
        personalUrl: personal,
        exerciseUrl: own,
        demoKey: curatedKey,
      }),
    ).toMatchObject({ source: "personal", ref: { id: "aaaaaaaaaaa" } });
    expect(videoFor({ exerciseUrl: own, demoKey: curatedKey })).toMatchObject({
      source: "exercise",
      ref: { id: "bbbbbbbbbbb" },
    });
    const curated = videoFor({ demoKey: curatedKey });
    expect(curated?.source).toBe("curated");
    expect(curated?.credit).toContain(
      CHANNELS[LIBRARY_VIDEOS[curatedKey].channel].label,
    );
  });

  it("falls back to nothing (→ Search YouTube) and ignores junk links", () => {
    expect(videoFor({ demoKey: "not-a-demo" })).toBeNull();
    expect(
      videoFor({ personalUrl: "https://evil.example", demoKey: "not-a-demo" }),
    ).toBeNull();
  });
});
