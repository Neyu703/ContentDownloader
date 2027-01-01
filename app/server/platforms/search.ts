import type { PlaylistCapablePlatform } from "./Platform.js";
import { SoundCloud } from "./SoundCloud.js";
import { YouTube } from "./YouTube.js";

/** Enough to find the right one, few enough to come quickly. Mirrored in platforms/Search.kt. */
const RESULT_COUNT = 20;

/** yt-dlp lists the results of a search like a playlist. Null for a site that cannot be searched. */
export function searchOn(site: unknown, query: string): PlaylistCapablePlatform | null {
  if (site === "youtube") return new YouTube(`ytsearch${RESULT_COUNT}:${query}`);
  if (site === "soundcloud") return new SoundCloud(`scsearch${RESULT_COUNT}:${query}`);
  return null;
}
