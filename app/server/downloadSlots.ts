/** How many downloads run at the same time — mirrors MAX_PARALLEL in DownloadQueue.kt. */
export const MAX_PARALLEL_DOWNLOADS = 2;

let activeCount = 0;
const waiting: (() => void)[] = [];

/** Runs `task` as soon as one of the download slots is free; waiting tasks start in the order they came in. */
export async function withDownloadSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeCount < MAX_PARALLEL_DOWNLOADS) activeCount++;
  else await new Promise<void>((resolve) => waiting.push(resolve));

  try {
    return await task();
  } finally {
    // The slot is handed straight to the next waiter, so a newly arriving task can't jump the queue.
    const next = waiting.shift();
    if (next) next();
    else activeCount--;
  }
}
