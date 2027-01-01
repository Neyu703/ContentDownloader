import { deleteDownloadFiles } from "./downloadFiles.js";
import { DownloadPausedError, enqueueDownload } from "./downloadQueue.js";
import { createJob, finishJob, getJob, type JobRequest, restoreJobs, updateJob } from "./jobStore.js";
import { log } from "./log.js";
import type { Platform } from "./platforms/Platform.js";
import { detectPlatform } from "./platforms/registry.js";
import type { ProgressUpdate } from "./progress.js";

function fail(jobId: string, errorKey: string, errorParams?: Record<string, string | number>): void {
  finishJob(jobId, { stage: "error", messageKey: "job.conversionFailed", progress: null, errorKey, errorParams });
}

async function run(jobId: string, platform: Platform, { format, quality, options }: JobRequest, signal: AbortSignal): Promise<void> {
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
    finishJob(jobId, { ...done, ...media, resultId });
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

/** Lines a download up under a new id. */
export function startDownload(jobId: string, request: JobRequest, platform: Platform): void {
  createJob(jobId, request);
  enqueue(jobId, platform, request);
}

/** Goes on with what a stop of the server has interrupted; yt-dlp picks up what it had already loaded. */
export function continueDownloads(): void {
  const unfinished = restoreJobs();
  for (const { id, request, isPaused } of unfinished) {
    const platform = detectPlatform(request.url);
    // A newer Reaper may have given a site up.
    if (!platform) fail(id, "errors.invalidUrl");
    else enqueue(id, platform, request, isPaused);
  }
  if (unfinished.length > 0) log.info("jobs.continue", `${unfinished.length} unterbrochene Downloads gehen weiter`);
}
