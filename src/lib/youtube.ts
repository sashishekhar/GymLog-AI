/**
 * YouTube links for exercise videos. A pasted link is reduced to a video id
 * (plus start time); the player URL is always rebuilt from that id, so no
 * arbitrary site can ever end up in an iframe.
 */

export interface YouTubeRef {
  id: string;
  /** Seconds into the video to start. */
  start: number;
  /** A Short: 9:16, not 16:9. */
  vertical: boolean;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** "90", "90s", "1m30s", "1h2m3s" → seconds. */
function parseStart(value: string | null): number {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match || !match[0]) return 0;
  const [, h = "0", m = "0", s = "0"] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

/**
 * Accepts youtube.com/watch?v=, youtu.be/, /shorts/, /embed/, /live/, the
 * m. / music. / nocookie hosts, with or without https://. Anything else is
 * null.
 */
export function parseYouTubeUrl(input: string): YouTubeRef | null {
  const raw = input.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  let vertical = false;

  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      const match = /^\/(shorts|embed|live|v)\/([^/]+)/.exec(url.pathname);
      if (match) {
        id = match[2];
        vertical = match[1] === "shorts";
      }
    }
  } else {
    return null;
  }

  if (!id || !VIDEO_ID.test(id)) return null;
  return {
    id,
    start: parseStart(
      url.searchParams.get("t") ?? url.searchParams.get("start"),
    ),
    vertical,
  };
}

/** The form we store: one canonical link per video. */
export function canonicalYouTubeUrl(ref: YouTubeRef): string {
  if (ref.vertical) return `https://www.youtube.com/shorts/${ref.id}`;
  return `https://www.youtube.com/watch?v=${ref.id}${ref.start ? `&t=${ref.start}s` : ""}`;
}

/**
 * The privacy-enhanced player: no cookies until play. playsinline keeps
 * iPhones from jumping to full screen; rel=0 keeps suggestions to the same
 * channel.
 */
export function youtubeEmbedUrl(ref: YouTubeRef): string {
  const params = new URLSearchParams({ rel: "0", playsinline: "1" });
  if (ref.start) params.set("start", String(ref.start));
  return `https://www.youtube-nocookie.com/embed/${ref.id}?${params}`;
}

export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/** Open in the YouTube app / site, at the same start time. */
export function youtubeWatchUrl(ref: YouTubeRef): string {
  return canonicalYouTubeUrl({ ...ref, vertical: false });
}

/** Fallback when there is no video: a search for the exercise's form. */
export function youtubeSearchUrl(exerciseName: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${exerciseName} exercise form`,
  )}`;
}
