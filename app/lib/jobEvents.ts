import type { JobState } from "../downloader/types";
import { isFinishedPhase } from "./format";

/** What has happened to a download, or to a playlist as a whole. */
export interface JobEvent {
  kind: "started" | "done" | "failed";
  /** One of its downloads, which names it. */
  job: JobState;
  isPlaylist: boolean;
  done: number;
  failed: number;
}

/** Whether each download or playlist is still going on, by the id of the playlist or the download. */
type Progress = ReadonlyMap<string, boolean>;

/** Compares a report of the downloader with the one before; without one there is no news. */
export function findJobEvents(before: Progress | null, jobs: JobState[]): { progress: Progress; events: JobEvent[] } {
  // The files a download is split into go by its id, so they count as its end.
  const groups = new Map<string, JobState[]>();
  for (const job of jobs) {
    const key = job.groupId ?? job.id;
    groups.set(key, [...(groups.get(key) ?? []), job]);
  }

  const progress = new Map<string, boolean>();
  const events: JobEvent[] = [];
  for (const [key, group] of groups) {
    const isRunning = group.some((job) => !isFinishedPhase(job.phase));
    progress.set(key, isRunning);
    const wasRunning = before?.get(key) ?? false;
    if (!before || isRunning === wasRunning) continue;
    const failed = group.filter((job) => job.phase === "error").length;
    const kind = isRunning ? "started" : failed > 0 ? "failed" : "done";
    events.push({ kind, job: group[0], isPlaylist: Boolean(group[0].groupId), done: group.length - failed, failed });
  }
  return { progress, events };
}
