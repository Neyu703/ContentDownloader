import fs from "node:fs";
import path from "node:path";

const SETTINGS_FILE = path.join(process.cwd(), "data", "download-queue.json");

/** How many downloads may run at the same time; mirrored by ParallelPreference.kt and PARALLEL_CHOICES in downloader/types.ts. */
const DEFAULT_PARALLEL = 2;
const MAX_PARALLEL = 4;

let parallel: number | null = null;

const isParallel = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_PARALLEL;

export function getParallelDownloads(): number {
  if (parallel !== null) return parallel;
  try {
    const stored: unknown = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf-8")).parallel;
    parallel = isParallel(stored) ? stored : DEFAULT_PARALLEL;
  } catch {
    // Not there yet, or damaged.
    parallel = DEFAULT_PARALLEL;
  }
  return parallel;
}

/** More of them start at once; with fewer, the running ones end first. Returns false for a number that is not on offer. */
export function setParallelDownloads(next: unknown): boolean {
  if (!isParallel(next)) return false;
  parallel = next;
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ parallel }), "utf-8");
  startNext();
  return true;
}

/** Why a download was stopped: what it has loaded stays, so that it can go on later. */
export class DownloadPausedError extends Error {}

interface Entry {
  id: string;
  /** Has to reject only when it was stopped by a pause; every other end is final. */
  run: (signal: AbortSignal) => Promise<void>;
  isPaused: boolean;
  /** Only until it has come to a stop. */
  isCancelled: boolean;
  /** Set while it takes up a slot, also while it is still coming to a stop. */
  controller: AbortController | null;
}

/** Waiting downloads start in this order. */
const entries: Entry[] = [];

const isStopping = (entry: Entry): boolean => Boolean(entry.controller?.signal.aborted);
const isWaiting = (entry: Entry): boolean => !entry.isPaused && !entry.isCancelled && (!entry.controller || isStopping(entry));
const findEntry = (id: string): Entry | undefined => entries.find((entry) => entry.id === id);

function drop(entry: Entry): void {
  entries.splice(entries.indexOf(entry), 1);
}

async function start(entry: Entry): Promise<void> {
  const controller = new AbortController();
  entry.controller = controller;
  const isFinal = await entry.run(controller.signal).then(
    () => true,
    () => false
  );
  entry.controller = null;
  if (isFinal || entry.isCancelled) drop(entry);
  startNext();
}

/** Fills the free slots with the first waiting downloads. */
function startNext(): void {
  const freeSlots = getParallelDownloads() - entries.filter((entry) => entry.controller).length;
  const next = entries.filter((entry) => !entry.controller && !entry.isPaused).slice(0, Math.max(0, freeSlots));
  for (const entry of next) void start(entry);
}

export function enqueueDownload(id: string, run: Entry["run"], isPaused = false): void {
  entries.push({ id, run, isPaused, isCancelled: false, controller: null });
  startNext();
}

/** Stops a download so that it can go on later, and gives its slot to the next one. */
export function pauseDownload(id: string): void {
  const entry = findEntry(id);
  if (!entry) return;
  entry.isPaused = true;
  entry.controller?.abort(new DownloadPausedError());
}

/** Lines a paused download up again, at the place it had. */
export function resumeDownload(id: string): void {
  const entry = findEntry(id);
  if (!entry) return;
  entry.isPaused = false;
  startNext();
}

/** Makes a waiting download the next one to start. */
export function moveDownloadToFront(id: string): void {
  const entry = findEntry(id);
  if (!entry || !isWaiting(entry)) return;
  const front = entries.findIndex(isWaiting);
  drop(entry);
  entries.splice(front, 0, entry);
}

/** Takes a download out of the queue; a running one keeps its slot until it has stopped. */
export function cancelDownload(id: string): void {
  const entry = findEntry(id);
  if (!entry) return;
  if (!entry.controller) {
    drop(entry);
    return;
  }
  entry.isCancelled = true;
  entry.controller.abort();
}
