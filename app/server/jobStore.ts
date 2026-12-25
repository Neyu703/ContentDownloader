import { DOWNLOAD_TTL_MS } from "./downloadFiles.js";
import type { ProgressUpdate } from "./progress.js";

export type JobState = Omit<ProgressUpdate, "stage"> & {
  stage: ProgressUpdate["stage"] | "starting" | "done" | "error";
  resultId?: string;
  title?: string;
  ext?: string;
  errorKey?: string;
  errorParams?: Record<string, string | number>;
};

const jobs = new Map<string, JobState>();
/** One per queued or running job, dropped once the job has ended. */
const controllers = new Map<string, AbortController>();

/** Registers a new job; the returned signal aborts when the job is removed before it has ended. */
export function createJob(jobId: string): AbortSignal {
  jobs.set(jobId, { stage: "starting", messageKey: "job.starting", progress: null });
  const controller = new AbortController();
  controllers.set(jobId, controller);
  return controller.signal;
}

/** Updates a still-running job's progress. Does not schedule eviction — only finishJob() does. */
export function updateJob(jobId: string, update: JobState): void {
  if (jobs.has(jobId)) jobs.set(jobId, update);
}

export function getJob(jobId: string): JobState | undefined {
  return jobs.get(jobId);
}

/** Stores a job's final state and schedules its removal together with its file's expiry. */
export function finishJob(jobId: string, state: JobState): void {
  if (!jobs.has(jobId)) return;
  jobs.set(jobId, state);
  controllers.delete(jobId);
  setTimeout(() => jobs.delete(jobId), DOWNLOAD_TTL_MS);
}

/** Forgets a job, aborting it if it is still queued or running, and returns its last state. */
export function removeJob(jobId: string): JobState | undefined {
  const job = jobs.get(jobId);
  jobs.delete(jobId);
  controllers.get(jobId)?.abort();
  controllers.delete(jobId);
  return job;
}
