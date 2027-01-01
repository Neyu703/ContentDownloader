import type { MediaFormat } from "../downloader/types";
import type { HistoryEntry } from "./downloadHistory";
import { detectPlatformId, normalizeUrl, PLATFORM_HOSTS } from "./platformDetection";
import { displayTitle } from "./title";

export type HistorySort = "newest" | "oldest" | "title";

export interface HistoryFilter {
  /** null stands for every format. */
  format: MediaFormat | null;
  /** A value of siteOf(), null for every site. */
  site: string | null;
  sort: HistorySort;
}

export const NO_FILTER: HistoryFilter = { format: null, site: null, sort: "newest" };

/** The id of a supported platform, otherwise the host, so that all links of one site belong together. */
export function siteOf(url: string): string {
  const platformId = detectPlatformId(url);
  if (platformId) return platformId;
  try {
    return new URL(normalizeUrl(url)).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** What siteOf() found, as people call it. */
export const siteName = (site: string, translate: (key: string) => string): string =>
  site in PLATFORM_HOSTS ? translate(`platforms.${site}`) : site;

/** The sites that occur in the entries, each once, the most frequent first. */
export function sitesOf(entries: HistoryEntry[]): string[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const site = siteOf(entry.url);
    counts.set(site, (counts.get(site) ?? 0) + 1);
  }
  return [...counts].sort((first, second) => second[1] - first[1]).map(([site]) => site);
}

const COMPARE: Record<HistorySort, (first: HistoryEntry, second: HistoryEntry) => number> = {
  newest: (first, second) => second.completedAt - first.completedAt,
  oldest: (first, second) => first.completedAt - second.completedAt,
  title: (first, second) => titleOf(first).localeCompare(titleOf(second)),
};

function titleOf(entry: HistoryEntry): string {
  return displayTitle(entry.title) ?? entry.url;
}

/** The entries that pass the filter in the chosen order, favourites on top. */
export function filterHistory(entries: HistoryEntry[], { format, site, sort }: HistoryFilter): HistoryEntry[] {
  return entries
    .filter((entry) => (format === null || entry.format === format) && (site === null || siteOf(entry.url) === site))
    .sort((first, second) => Number(Boolean(second.pinned)) - Number(Boolean(first.pinned)) || COMPARE[sort](first, second));
}
