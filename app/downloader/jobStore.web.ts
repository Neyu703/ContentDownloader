import { isFinishedPhase, isMediaExt } from "../lib/format";
import type { JobPhase, JobState } from "./types";

// One key per job, so that several open tabs do not overwrite each other's downloads.
const KEY_PREFIX = "contentdownloader.job.";

const RUNNING_PHASES: readonly JobPhase[] = ["queued", "fetching_info", "waiting", "scheduled", "paused", "downloading", "converting", "merging"];

function isStoredJob(value: unknown): value is JobState {
  if (typeof value !== "object" || value === null) return false;
  const job = value as Partial<Record<keyof JobState, unknown>>;
  const phase = job.phase as JobPhase;
  return (
    typeof job.id === "string" &&
    typeof job.url === "string" &&
    (job.format === "audio" || job.format === "video") &&
    typeof job.quality === "string" &&
    typeof job.createdAt === "number" &&
    typeof job.updatedAt === "number" &&
    (RUNNING_PHASES.includes(phase) || isFinishedPhase(phase)) &&
    (phase !== "done" || (typeof job.result === "string" && isMediaExt(job.ext)))
  );
}

function parseJob(raw: string | null): JobState | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isStoredJob(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Runs `action` with the browser's storage; blocked or full storage only costs the list after a reload. */
function withStorage<T>(fallback: T, action: (storage: Storage) => T): T {
  try {
    return action(window.localStorage);
  } catch {
    return fallback;
  }
}

/** The download as it was stored last, by whichever tab. */
export const loadJob = (id: string): JobState | null =>
  withStorage(null, (storage) => parseJob(storage.getItem(KEY_PREFIX + id)));

export const loadJobs = (): JobState[] =>
  withStorage([], (storage) =>
    Object.keys(storage)
      .filter((key) => key.startsWith(KEY_PREFIX))
      .flatMap((key) => parseJob(storage.getItem(key)) ?? [])
  );

export const storeJob = (job: JobState): void =>
  withStorage(undefined, (storage) => storage.setItem(KEY_PREFIX + job.id, JSON.stringify(job)));

export const forgetJob = (id: string): void =>
  withStorage(undefined, (storage) => storage.removeItem(KEY_PREFIX + id));
