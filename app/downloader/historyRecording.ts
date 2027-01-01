import { downloader } from "./index";
import { appendHistoryEntries, setHistorySavedUris } from "../lib/downloadHistory";
import { countDownloads } from "../lib/statistics";
import { isTrack, wholeOf } from "../lib/tracks";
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
  const notedUris = new Map<string, string>();

  /** A file can be saved long after its download has ended, and once more under another name. */
  function noteSavedFiles(jobs: JobState[]) {
    const news = new Map<string, string>();
    for (const job of jobs) {
      const uri = job.savedTo?.uri;
      // Tracks share one entry, which stands for none of their files.
      if (uri && !isTrack(job) && notedUris.get(job.id) !== uri) news.set(job.id, uri);
    }
    if (news.size === 0) return;
    news.forEach((uri, id) => notedUris.set(id, uri));
    void setHistorySavedUris(news);
  }

  return downloader.subscribe((jobs: JobState[]) => {
    // What ended in an earlier run was recorded back then, and may have been deleted since.
    const newlyDone = jobs
      .filter((job) => job.phase === "done" && !job.isPrivate && !job.isFromLastRun)
      // The link of a track leads to all of them, so they count as the one download they were.
      .map(wholeOf)
      .filter((job) => !recordedIds.has(job.id) && recordedIds.add(job.id));
    if (newlyDone.length > 0) {
      const entries = newlyDone.map((job) => ({
        id: job.id,
        url: job.url,
        format: job.format,
        quality: job.quality,
        title: job.title,
        uploader: job.uploader ?? null,
        thumbnail: job.thumbnail ?? null,
        result: job.result,
        ext: job.ext,
        clip: job.clip ?? undefined,
        asGif: job.asGif || undefined,
        splitChapters: job.splitChapters || undefined,
        audioLanguage: job.audioLanguage ?? undefined,
        subtitleLanguage: job.subtitleLanguage ?? undefined,
        isLive: job.isLive || undefined,
        createdAt: job.createdAt,
        completedAt: job.updatedAt,
      }));
      void appendHistoryEntries(entries);
      void countDownloads(entries);
    }
    noteSavedFiles(jobs);
  });
}
