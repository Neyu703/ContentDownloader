import { deleteDownloadFiles } from "./downloadFiles.js";
import { DownloadPausedError, enqueueDownload } from "./downloadQueue.js";
import { keepFiles } from "./keptFiles.js";
import { beginScheduled, createJob, finishJob, getJob, type JobRequest, restoreJobs, setStartAt, updateJob } from "./jobStore.js";
import { log } from "./log.js";
import type { Platform } from "./platforms/Platform.js";
import { detectPlatform } from "./platforms/registry.js";
import type { ProgressUpdate } from "./progress.js";

function fail(jobId: string, errorKey: string, errorParams?: Record<string, string | number>): void {
  finishJob(jobId, { stage: "error", messageKey: "job.conversionFailed", progress: null, errorKey, errorParams });
}

async function run(jobId: string, platform: Platform, { format, quality, options, saveTo }: JobRequest, signal: AbortSignal): Promise<void> {
  // A resumed download goes through the lookup and the first messages again, but it has not lost anything.
  let lastProgress = getJob(jobId)?.progress ?? null;
  const onProgress = (update: ProgressUpdate) => {
    // Stopped, but still coming to an end.
    if (signal.aborted) return;
    if (update.messageKey === "job.downloading") lastProgress = update.progress;
    updateJob(jobId, update.stage === "converting" ? update : { ...update, progress: update.progress || lastProgress || update.progress });
  };
  try {
    const result = await platform.download(format, quality, onProgress, signal, jobId, options);
    const { id: resultId, ...media } = result;
    const done = { stage: "done", messageKey: "job.done", progress: 100 } as const;
    for (const { id, title } of result.tracks ?? []) {
      createJob(id);
      finishJob(id, { ...done, ...media, tracks: undefined, resultId: id, title });
    }
    const savedTo = saveTo === undefined ? undefined : await keepFiles(result, saveTo);
    finishJob(jobId, { ...done, ...media, resultId, ...(savedTo && { savedTo }) });
  } catch (err) {
    if (err instanceof DownloadPausedError) {
      // Cancelled while it was coming to a stop, when its files could not be deleted yet.
      if (!getJob(jobId)) deleteDownloadFiles(jobId);
      throw err;
    }
    const { key, params } = platform.describeError(err);
    fail(jobId, key, params);
  }
}

function enqueue(jobId: string, platform: Platform, request: JobRequest, isPaused?: boolean): void {
  enqueueDownload(jobId, (signal) => run(jobId, platform, request, signal), isPaused);
}

/** The clock can jump, for example after standby, so it is looked at again at least this often. */
const MAX_WAIT_MS = 30_000;
const timers = new Map<string, NodeJS.Timeout>();

/** Drops the wait for a start time. */
export function unschedule(jobId: string): void {
  clearTimeout(timers.get(jobId));
  timers.delete(jobId);
}

function startScheduled(jobId: string): void {
  unschedule(jobId);
  const request = beginScheduled(jobId);
  if (!request) return;
  const platform = detectPlatform(request.url);
  if (!platform) fail(jobId, "errors.invalidUrl");
  else enqueue(jobId, platform, request);
}

function waitFor(jobId: string, startAt: number): void {
  unschedule(jobId);
  const timer = setTimeout(
    () => (Date.now() >= startAt ? startScheduled(jobId) : waitFor(jobId, startAt)),
    Math.min(Math.max(0, startAt - Date.now()), MAX_WAIT_MS)
  );
  timers.set(jobId, timer.unref());
}

/** Moves the start of a waiting download, or starts it now with null. Does nothing to one that has started. */
export function reschedule(jobId: string, startAt: number | null): void {
  if (startAt === null || startAt <= Date.now()) startScheduled(jobId);
  else if (setStartAt(jobId, startAt)) waitFor(jobId, startAt);
}

/** Lines a download up under a new id, right away or at `startAt`. */
export function startDownload(jobId: string, request: JobRequest, platform: Platform, startAt?: number): void {
  createJob(jobId, request, startAt);
  if (startAt === undefined) enqueue(jobId, platform, request);
  else waitFor(jobId, startAt);
}

/** Goes on with what a stop of the server has interrupted; yt-dlp picks up what it had already loaded. */
export function continueDownloads(): void {
  const unfinished = restoreJobs();
  for (const { id, request, isPaused, startAt } of unfinished) {
    // One whose time has passed while the server was off starts right away.
    if (startAt !== undefined) {
      waitFor(id, startAt);
      continue;
    }
    const platform = detectPlatform(request.url);
    // A newer Reaper may have given a site up.
    if (!platform) fail(id, "errors.invalidUrl");
    else enqueue(id, platform, request, isPaused);
  }
  if (unfinished.length > 0) log.info("jobs.continue", `${unfinished.length} unterbrochene Downloads gehen weiter`);
}
