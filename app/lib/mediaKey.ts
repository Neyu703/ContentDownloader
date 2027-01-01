import { loadHistory, type HistoryEntry } from "./downloadHistory";
import { detectPlatformId, normalizeUrl } from "./platformDetection";

const YOUTUBE_PATH_ID = /^\/(?:shorts|embed|live|v)\/([^/]+)/;

/** Facebook names the video in the query, by one of these. */
const FACEBOOK_ID_PARAMS = ["v", "story_fbid", "fbid"];

/** The same text for every spelling of a link to one video, so that short, mobile and shared links match. */
export function mediaKey(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(normalizeUrl(url));
  } catch {
    return url;
  }
  const platformId = detectPlatformId(url);
  if (platformId === "youtube") {
    const id =
      parsed.hostname === "youtu.be"
        ? parsed.pathname.slice(1)
        : (parsed.searchParams.get("v") ?? YOUTUBE_PATH_ID.exec(parsed.pathname)?.[1]);
    if (id) return `youtube:${id}`;
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (platformId === "facebook") {
    const named = FACEBOOK_ID_PARAMS.flatMap((name) => (parsed.searchParams.has(name) ? [`&${name}=${parsed.searchParams.get(name)}`] : []));
    return `facebook:${path}${named.join("")}`;
  }
  // Bandcamp names the artist in the host.
  if (platformId === "bandcamp") return `bandcamp:${parsed.hostname}${path}`;
  // What follows the path is tracking on the known sites, elsewhere it may name the video.
  return platformId ? `${platformId}:${path}` : `${parsed.hostname.replace(/^www\./, "")}${path}${parsed.search}`;
}

/** The latest history entry of every video that was downloaded as a whole before, by mediaKey(). */
export async function loadKnownMedia(): Promise<ReadonlyMap<string, HistoryEntry>> {
  return new Map((await loadHistory()).filter(({ clip }) => !clip).map((entry) => [mediaKey(entry.url), entry]));
}
