import { createJsonSetting } from "./persistedSetting";
import { createSerialQueue } from "./serialQueue";
import type { ClipRange, MediaExt, MediaFormat } from "../downloader/types";
import { isClipRange } from "./clip";
import { isMediaExt } from "./format";

/** A finished download, trimmed down from JobState to what's worth keeping after the job itself is gone. */
export interface HistoryEntry {
  id: string;
  url: string;
  format: MediaFormat;
  quality: string;
  title: string | null;
  /** Missing in entries recorded before the channel was kept. */
  uploader?: string | null;
  thumbnail: string | null;
  result: string | null;
  ext: MediaExt | null;
  createdAt: number;
  completedAt: number;
  /** Android only: the copy that was saved, which the app can open. */
  savedUri?: string;
  /** Set if only a part was loaded. */
  clip?: ClipRange;
  /** The further choices of the download, which downloading it again needs. Missing in older entries. */
  asGif?: boolean;
  splitChapters?: boolean;
  audioLanguage?: string;
  subtitleLanguage?: string;
  /** Was a live stream. */
  isLive?: boolean;
  /** Favourites: listed first, and neither the cap nor "clear history" drops them. */
  pinned?: boolean;
}

const HISTORY_CAP = 200;

export function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    typeof entry.url === "string" &&
    (entry.format === "audio" || entry.format === "video") &&
    typeof entry.quality === "string" &&
    (typeof entry.title === "string" || entry.title === null) &&
    (typeof entry.thumbnail === "string" || entry.thumbnail === null) &&
    (typeof entry.uploader === "string" || entry.uploader === null || entry.uploader === undefined) &&
    (typeof entry.result === "string" || entry.result === null) &&
    (isMediaExt(entry.ext) || entry.ext === null) &&
    (typeof entry.savedUri === "string" || entry.savedUri === undefined) &&
    (isClipRange(entry.clip) || entry.clip === undefined) &&
    (typeof entry.pinned === "boolean" || entry.pinned === undefined) &&
    [entry.asGif, entry.splitChapters, entry.isLive].every((flag) => typeof flag === "boolean" || flag === undefined) &&
    [entry.audioLanguage, entry.subtitleLanguage].every((language) => typeof language === "string" || language === undefined) &&
    typeof entry.createdAt === "number" &&
    typeof entry.completedAt === "number"
  );
}

const historySetting = createJsonSetting<HistoryEntry[]>("contentdownloader.downloadHistory", {
  fallback: [],
  // Filters out individual corrupt/old-shape entries instead of discarding the whole list on one
  // bad entry — unlike formatPreference's single-object fallback, one bad row shouldn't wipe 199 good ones.
  parse: (value) => (Array.isArray(value) ? value.filter(isHistoryEntry) : []),
});

/**
 * Appending and removing are read-modify-write, so they run one after another; otherwise two jobs
 * finishing together would overwrite each other. A failure rejects for its own caller only.
 */
const serialised = createSerialQueue();

/** Reads the saved download history, oldest first. */
export const loadHistory = historySetting.load;

/**
 * Adds one or more history entries in a single read-modify-write, kept sorted oldest-first by
 * completedAt (a stable sort, so freshly finished jobs simply land at the end — and entries
 * restored by HistoryScreen's undo slot back into their original place), capped at HISTORY_CAP
 * entries (oldest dropped first). Entries whose id was already recorded are skipped. Batching
 * (rather than one load+save per job) matters here: several jobs can finish in the same
 * downloader notification, and awaiting each call separately would let concurrent reads see the
 * same stale snapshot and overwrite each other's entry.
 */
export async function appendHistoryEntries(entries: HistoryEntry[]): Promise<number> {
  if (entries.length === 0) return 0;
  let added = 0;
  await serialised(async () => {
    const current = await historySetting.load();
    const recordedIds = new Set(current.map((entry) => entry.id));
    const newEntries = entries.filter((entry) => !recordedIds.has(entry.id));
    if (newEntries.length === 0) return;
    const merged = [...current, ...newEntries].sort((first, second) => first.completedAt - second.completedAt);
    const kept = capped(merged);
    added = newEntries.filter((entry) => kept.includes(entry)).length;
    await historySetting.save(kept);
  });
  return added;
}

/** Drops the oldest unpinned entries until the cap is met; pinned ones always stay. */
function capped(entries: HistoryEntry[]): HistoryEntry[] {
  let excess = entries.length - HISTORY_CAP;
  return entries.filter((entry) => entry.pinned || excess-- <= 0);
}

/** Pins or unpins entries; unknown ids are left alone. */
export function setHistoryEntriesPinned(ids: string[], pinned: boolean): Promise<void> {
  const idsToChange = new Set(ids);
  return serialised(async () => {
    const current = await historySetting.load();
    await historySetting.save(current.map((entry) => (idsToChange.has(entry.id) ? { ...entry, pinned } : entry)));
  });
}

/** Notes where the files of entries were saved, by entry id; unknown ids are left alone. */
export function setHistorySavedUris(uris: ReadonlyMap<string, string>): Promise<void> {
  return serialised(async () => {
    const current = await historySetting.load();
    await historySetting.save(current.map((entry) => (uris.has(entry.id) ? { ...entry, savedUri: uris.get(entry.id) } : entry)));
  });
}

/**
 * Removes the entries with the given ids in one read-modify-write — by id rather than saving an
 * empty list for "clear all", so an entry recorded concurrently (a download finishing meanwhile)
 * survives.
 */
export function removeHistoryEntries(ids: string[]): Promise<void> {
  const idsToRemove = new Set(ids);
  return serialised(async () => {
    const current = await historySetting.load();
    await historySetting.save(current.filter((entry) => !idsToRemove.has(entry.id)));
  });
}
