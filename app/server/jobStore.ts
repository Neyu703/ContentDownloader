import { DOWNLOAD_TTL_MS } from "./downloadFiles.js";
import type { Track } from "./mediaFile.js";
import type { ProgressUpdate } from "./progress.js";

export type JobState = Omit<ProgressUpdate, "stage"> & {
  stage: ProgressUpdate["stage"] | "starting" | "paused" | "done" | "error";
  resultId?: string;
  title?: string;
  ext?: string;
  uploader?: string | null;
  uploadDate?: string | null;
  resolution?: number | null;
  /** Each of them is a finished job of its own too. */
  tracks?: Track[];
  errorKey?: string;
  errorParams?: Record<string, string | number>;
};

const jobs = new Map<string, JobState>();

/** The stages in which a job can be paused; converting would have to start all over. */
const PAUSABLE_STAGES: readonly JobState["stage"][] = ["starting", "fetching_info", "waiting", "downloading"];

export function createJob(jobId: string): void {
  jobs.set(jobId, { stage: "starting", messageKey: "job.starting", progress: null });
}

/** Updates a still-running job's progress; not to be called for one that was removed. Only finishJob() schedules the eviction. */
export function updateJob(jobId: string, update: JobState): void {
  jobs.set(jobId, update);
}

export function getJob(jobId: string): JobState | undefined {
  return jobs.get(jobId);
}

/** Stores a job's final state and schedules its removal together with its file's expiry. */
export function finishJob(jobId: string, state: JobState): void {
  if (!jobs.has(jobId)) return;
  jobs.set(jobId, state);
  setTimeout(() => jobs.delete(jobId), DOWNLOAD_TTL_MS);
}

/** Marks a job as paused and returns whether that was possible. */
export function markPaused(jobId: string): boolean {
  const job = jobs.get(jobId);
  if (!job || !PAUSABLE_STAGES.includes(job.stage)) return false;
  jobs.set(jobId, { ...job, stage: "paused", messageKey: "job.paused", messageParams: undefined, speedMBs: undefined, eta: undefined });
  return true;
}

/** Puts a paused job back in line and returns whether it was paused. */
export function markResumed(jobId: string): boolean {
  const job = jobs.get(jobId);
  if (job?.stage !== "paused") return false;
  jobs.set(jobId, { ...job, stage: "starting", messageKey: "job.starting" });
  return true;
}

/** Forgets a job and returns its last state. */
export function removeJob(jobId: string): JobState | undefined {
  const job = jobs.get(jobId);
  jobs.delete(jobId);
  return job;
}
