/** How many downloads run at the same time — mirrors MAX_PARALLEL in DownloadQueue.kt. */
export const MAX_PARALLEL_DOWNLOADS = 2;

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
  const freeSlots = MAX_PARALLEL_DOWNLOADS - entries.filter((entry) => entry.controller).length;
  const next = entries.filter((entry) => !entry.controller && !entry.isPaused).slice(0, freeSlots);
  for (const entry of next) void start(entry);
}

export function enqueueDownload(id: string, run: Entry["run"]): void {
  entries.push({ id, run, isPaused: false, isCancelled: false, controller: null });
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
