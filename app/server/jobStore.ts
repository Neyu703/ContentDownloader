import fs from "node:fs";
import { dataFile, writeDataFile } from "./dataFiles.js";
import { DOWNLOAD_TTL_MS } from "./downloadFiles.js";
import { log } from "./log.js";
import type { Track } from "./mediaFile.js";
import type { DownloadOptions, MediaFormat } from "./platforms/Platform.js";
import type { ProgressUpdate } from "./progress.js";
import { errorMessage } from "./utils.js";

const JOBS_FILE = dataFile("jobs.json");
/** So that a long playlist writes the list once and not once per entry. */
const SAVE_DELAY_MS = 200;

/** What a download needs to begin, or to go on after a restart of the server. */
export interface JobRequest {
  url: string;
  format: MediaFormat;
  quality: string;
  options: DownloadOptions;
  /** A folder that the finished files are copied to, where they stay. */
  saveTo?: string;
}

export type JobState = Omit<ProgressUpdate, "stage"> & {
  stage: ProgressUpdate["stage"] | "starting" | "scheduled" | "paused" | "done" | "error";
  resultId?: string;
  title?: string;
  ext?: string;
  uploader?: string | null;
  uploadDate?: string | null;
  resolution?: number | null;
  /** Each of them is a finished job of its own too. */
  tracks?: Track[];
  /** Set once the files were copied there; the name of the folder. */
  savedTo?: { folder: string };
  /** When it starts or was to start (ms epoch). */
  startAt?: number;
  /** It began well after its start time, for example because the server was off. */
  isLate?: boolean;
  errorKey?: string;
  errorParams?: Record<string, string | number>;
};

/** What a recording needs to be finished when the stream may be over already. */
export interface Recording {
  title: string;
  uploader: string | null;
  uploadDate: string | null;
}

interface StoredJob {
  state: JobState;
  /** Only while there is something left to do. */
  request?: JobRequest;
  /** Set while it records a live stream. */
  recording?: Recording;
  finishedAt?: number;
  /** Kept beside the state, which every progress report replaces. */
  startAt?: number;
  isLate?: boolean;
}

/** A start this much after its time counts as late. */
const LATE_AFTER_MS = 5 * 60_000;

const jobs = new Map<string, StoredJob>();

let saveTimer: NodeJS.Timeout | null = null;

/** Writes the list, whole or not at all. */
export function saveJobs(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  try {
    writeDataFile(`${JOBS_FILE}.new`, JSON.stringify([...jobs]), "utf-8");
    fs.renameSync(`${JOBS_FILE}.new`, JOBS_FILE);
  } catch (err) {
    log.warn("jobs.save", "Die Liste der Downloads lässt sich nicht speichern", { error: errorMessage(err) });
  }
}

/** Progress is not worth a write. */
function save(): void {
  saveTimer ??= setTimeout(saveJobs, SAVE_DELAY_MS);
}

/** Takes over the jobs from before a restart and returns those that are not finished, in their order. */
export function restoreJobs(): { id: string; request: JobRequest; isPaused: boolean; startAt?: number }[] {
  let stored: [string, StoredJob][] = [];
  try {
    stored = JSON.parse(fs.readFileSync(JOBS_FILE, "utf-8")) as [string, StoredJob][];
  } catch {
    // Not there yet, or damaged.
  }
  const unfinished: ReturnType<typeof restoreJobs> = [];
  for (const [id, job] of stored) {
    if (job.finishedAt !== undefined) {
      jobs.set(id, job);
      forgetLater(id, job.finishedAt);
    } else if (job.request) {
      const isPaused = job.state.stage === "paused";
      const startAt = job.state.stage === "scheduled" ? job.startAt : undefined;
      const { progress } = job.state;
      jobs.set(id, isPaused || startAt !== undefined ? job : { ...job, state: { stage: "starting", messageKey: "job.starting", progress } });
      unfinished.push({ id, request: job.request, isPaused, ...(startAt !== undefined && { startAt }) });
    }
  }
  return unfinished;
}

function forgetLater(id: string, finishedAt: number): void {
  setTimeout(() => removeJob(id), Math.max(0, finishedAt + DOWNLOAD_TTL_MS - Date.now())).unref();
}

/** The downloads that still have something to do, paused ones included: their files and logs must stay. */
export function unfinishedJobIds(): Set<string> {
  return new Set([...jobs].filter(([, job]) => job.finishedAt === undefined).map(([id]) => id));
}

/** How many jobs are in which stage. */
export function countJobs(): Partial<Record<JobState["stage"], number>> {
  const counts: ReturnType<typeof countJobs> = {};
  for (const { state } of jobs.values()) counts[state.stage] = (counts[state.stage] ?? 0) + 1;
  return counts;
}

/** The stages in which a job can be paused; converting would have to start all over. */
const PAUSABLE_STAGES: readonly JobState["stage"][] = ["starting", "fetching_info", "waiting", "downloading"];

const scheduledState = (): JobState => ({ stage: "scheduled", messageKey: "job.scheduled", progress: null });

export function createJob(jobId: string, request?: JobRequest, startAt?: number): void {
  const state: JobState = startAt === undefined ? { stage: "starting", messageKey: "job.starting", progress: null } : scheduledState();
  jobs.set(jobId, { state, request, startAt });
  save();
}

/** Moves the start of a job that still waits for it; returns whether it did. */
export function setStartAt(jobId: string, startAt: number): boolean {
  const job = jobs.get(jobId);
  if (job?.state.stage !== "scheduled") return false;
  jobs.set(jobId, { ...job, startAt });
  save();
  return true;
}

/** Puts a scheduled job in line and returns what it is to load. */
export function beginScheduled(jobId: string): JobRequest | undefined {
  const job = jobs.get(jobId);
  if (job?.state.stage !== "scheduled") return undefined;
  const isLate = Date.now() - job.startAt! > LATE_AFTER_MS;
  jobs.set(jobId, { ...job, isLate, state: { stage: "starting", messageKey: "job.starting", progress: null } });
  save();
  return job.request;
}

/** Saved at once: a server that ends without notice must still know that it was recording. */
export function noteRecording(jobId: string, recording: Recording | undefined): void {
  const job = jobs.get(jobId);
  if (!job || (!recording && !job.recording)) return;
  jobs.set(jobId, { ...job, recording });
  saveJobs();
}

export const getRecording = (jobId: string): Recording | undefined => jobs.get(jobId)?.recording;

/** Updates a still-running job's progress; not to be called for one that was removed. Only finishJob() schedules the eviction. */
export function updateJob(jobId: string, update: JobState): void {
  jobs.set(jobId, { ...jobs.get(jobId), state: update });
}

export function getJob(jobId: string): JobState | undefined {
  const job = jobs.get(jobId);
  if (!job) return undefined;
  const { state, startAt, isLate } = job;
  return startAt === undefined ? state : { ...state, startAt, ...(isLate && { isLate }) };
}

/** Stores a job's final state and schedules its removal together with its file's expiry. */
export function finishJob(jobId: string, state: JobState): void {
  const job = jobs.get(jobId);
  if (!job) return;
  const finishedAt = Date.now();
  const { startAt, isLate } = job;
  jobs.set(jobId, { state, finishedAt, startAt, isLate });
  forgetLater(jobId, finishedAt);
  save();
}

/** Marks a job as paused and returns whether that was possible. */
export function markPaused(jobId: string): boolean {
  const job = jobs.get(jobId);
  if (!job || !PAUSABLE_STAGES.includes(job.state.stage)) return false;
  const state: JobState = { ...job.state, stage: "paused", messageKey: "job.paused", messageParams: undefined, speedMBs: undefined, eta: undefined };
  jobs.set(jobId, { ...job, state });
  save();
  return true;
}

/** Puts a paused job back in line and returns whether it was paused. */
export function markResumed(jobId: string): boolean {
  const job = jobs.get(jobId);
  if (job?.state.stage !== "paused") return false;
  jobs.set(jobId, { ...job, state: { ...job.state, stage: "starting", messageKey: "job.starting" } });
  save();
  return true;
}

/** Forgets a job and returns its last state. */
export function removeJob(jobId: string): JobState | undefined {
  const job = jobs.get(jobId);
  jobs.delete(jobId);
  save();
  return job?.state;
}
