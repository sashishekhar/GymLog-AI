/**
 * Checks every curated exercise video is still up, still embeddable, and
 * still from the channel we credit. Uses YouTube's public oEmbed endpoint
 * (no API key). Network-dependent, so it's a script, not a unit test —
 * run it before a release or every month or so:
 *
 *   npx tsx --tsconfig tsconfig.json scripts/check-exercise-videos.ts
 *
 * Exits 1 if any video is gone, private, blocks embedding, or moved channel.
 */

import { CHANNELS, LIBRARY_VIDEOS } from "@/lib/exercise-videos";
import { parseYouTubeUrl } from "@/lib/youtube";

async function main() {
  const problems: string[] = [];
  const entries = Object.entries(LIBRARY_VIDEOS);
  for (const [key, video] of entries) {
    const ref = parseYouTubeUrl(video.url);
    if (!ref) {
      problems.push(`${key}: not a YouTube link (${video.url})`);
      continue;
    }
    const response = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${ref.id}`,
      )}`,
    );
    if (!response.ok) {
      // 401: embedding disabled. 404/400: removed or private.
      problems.push(`${key}: HTTP ${response.status} for ${video.url}`);
      continue;
    }
    const meta = (await response.json()) as { author_name?: string };
    if (!CHANNELS[video.channel].pattern.test(meta.author_name ?? "")) {
      problems.push(
        `${key}: now by "${meta.author_name}", credited to ${video.channel}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  console.log(`${entries.length - problems.length}/${entries.length} OK`);
  for (const problem of problems) console.log(`  ✗ ${problem}`);
  if (problems.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
