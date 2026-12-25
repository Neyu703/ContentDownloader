import type { VideoInfo } from "./platforms/Platform.js";

const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 100;

interface CacheEntry {
  info: Promise<VideoInfo>;
  expiresAt: number;
}

// In insertion order, so the first key is always the oldest entry.
const entries = new Map<string, CacheEntry>();

/** Whether a lookup for this URL is running or was recently successful. */
export function hasCachedInfo(url: string): boolean {
  const entry = entries.get(url);
  return entry !== undefined && Date.now() < entry.expiresAt;
}

/**
 * Metadata for `url`: the preview and the download share one `lookUp`, which takes yt-dlp several
 * seconds. A failed lookup is forgotten at once.
 */
export function cachedInfo(url: string, lookUp: () => Promise<VideoInfo>): Promise<VideoInfo> {
  if (hasCachedInfo(url)) return entries.get(url)!.info;

  const info = lookUp();
  const entry: CacheEntry = { info, expiresAt: Date.now() + TTL_MS };
  entries.delete(url);
  entries.set(url, entry);
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
  // A side branch: the caller still gets the original promise and handles its rejection.
  info.catch(() => {
    if (entries.get(url) === entry) entries.delete(url);
  });
  return info;
}

export function clearInfoCache(): void {
  entries.clear();
}
