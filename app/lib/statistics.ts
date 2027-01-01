import { createPersistedSetting } from "./persistedSetting";
import { loadHistory, type HistoryEntry } from "./downloadHistory";
import { siteOf } from "./historyFilter";

type Counts = Record<string, number>;

/** How much was downloaded, kept on this device only. Unlike the history it forgets no download, but knows none of them. */
export interface Statistics {
  /** When the counting began. */
  since: number;
  /** By format and quality, such as "audio:320". */
  kinds: Counts;
  /** By values of siteOf(). */
  sites: Counts;
}

type CountedEntry = Pick<HistoryEntry, "id" | "url" | "format" | "quality" | "completedAt">;

const isCounts = (value: unknown): value is Counts =>
  typeof value === "object" && value !== null && Object.values(value).every((count) => typeof count === "number");

const setting = createPersistedSetting<Statistics | null>("contentdownloader.statistics", {
  fallback: null,
  parse: (raw) => {
    try {
      const { since, kinds, sites } = JSON.parse(raw) as Record<string, unknown>;
      return typeof since === "number" && isCounts(kinds) && isCounts(sites) ? { since, kinds, sites } : null;
    } catch {
      return null;
    }
  },
  serialize: (value) => JSON.stringify(value),
});

function add(statistics: Statistics, entries: CountedEntry[]): Statistics {
  const kinds = { ...statistics.kinds };
  const sites = { ...statistics.sites };
  let { since } = statistics;
  for (const { format, quality, url, completedAt } of entries) {
    const kind = `${format}:${quality}`;
    const site = siteOf(url);
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    sites[site] = (sites[site] ?? 0) + 1;
    since = Math.min(since, completedAt);
  }
  return { since, kinds, sites };
}

const empty = (): Statistics => ({ since: Date.now(), kinds: {}, sites: {} });

/** What was counted so far. It starts with what the history still knows. */
export async function loadStatistics(): Promise<Statistics> {
  return (await setting.load()) ?? add(empty(), await loadHistory());
}

let pendingChange: Promise<void> = Promise.resolve();

/** Counts finished downloads, one call after another, as two at once would overwrite each other. */
export function countDownloads(entries: CountedEntry[]): Promise<void> {
  const count = async () => {
    const stored = await setting.load();
    const newIds = new Set(entries.map((entry) => entry.id));
    // The history may have recorded them already.
    const before = stored ?? add(empty(), (await loadHistory()).filter((entry) => !newIds.has(entry.id)));
    await setting.save(add(before, entries));
  };
  // A device that is full or a browser that blocks storage costs the count, nothing else.
  pendingChange = pendingChange.then(count).catch(() => {});
  return pendingChange;
}

/** Starts again at zero. */
export async function resetStatistics(): Promise<Statistics> {
  const statistics = empty();
  await setting.save(statistics);
  return statistics;
}

const sum = (counts: number[]) => counts.reduce((total, count) => total + count, 0);

export const totalOf = ({ kinds }: Statistics): number => sum(Object.values(kinds));

export const countOf = ({ kinds }: Statistics, format: HistoryEntry["format"]): number =>
  sum(Object.entries(kinds).flatMap(([kind, count]) => (kind.startsWith(`${format}:`) ? [count] : [])));

/** The most frequent key, null if nothing was counted. */
export function mostFrequent(counts: Counts): string | null {
  const [first] = Object.entries(counts).sort((one, other) => other[1] - one[1]);
  return first?.[0] ?? null;
}
