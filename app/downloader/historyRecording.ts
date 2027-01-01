import { downloader } from "./index";
import { appendHistoryEntries } from "../lib/downloadHistory";
import { wholeOf } from "../lib/tracks";
import type { JobState } from "./types";

/**
 * Subscribes to the downloader and records every job that reaches phase "done" into the
 * persisted download history, exactly once per job id. Only successful downloads are recorded —
 * an errored/cancelled job has no result file worth offering a re-download for. Jobs newly done
 * within the same notification are recorded together in one write (see appendHistoryEntries).
 * Returns the unsubscribe function.
 */
export function startHistoryRecording(): () => void {
  const recordedIds = new Set<string>();

  return downloader.subscribe((jobs: JobState[]) => {
    // What ended in an earlier run was recorded back then, and may have been deleted since.
    const newlyDone = jobs
      .filter((job) => job.phase === "done" && !job.isPrivate && !job.isFromLastRun)
      // The link of a track leads to all of them, so they count as the one download they were.
      .map(wholeOf)
      .filter((job) => !recordedIds.has(job.id) && recordedIds.add(job.id));
    if (newlyDone.length === 0) return;
    appendHistoryEntries(
      newlyDone.map((job) => ({
        id: job.id,
        url: job.url,
        format: job.format,
        quality: job.quality,
        title: job.title,
        uploader: job.uploader ?? null,
        thumbnail: job.thumbnail ?? null,
        result: job.result,
        ext: job.ext,
        createdAt: job.createdAt,
        completedAt: job.updatedAt,
      }))
    );
  });
}
