import type { JobState } from "../downloader/types";

/** Whether this is one of the files that a download was split into. Its link leads to the whole. */
export function isTrack(job: Pick<JobState, "splitChapters" | "groupId">): boolean {
  return Boolean(job.splitChapters && job.groupId);
}

/** The download that a file was split off from, as it would be listed without splitting; any other job as it is. */
export function wholeOf(job: JobState): JobState {
  if (!isTrack(job)) return job;
  return { ...job, id: job.groupId!, title: job.groupTitle ?? null, duration: null, groupId: null, groupTitle: null, playlistPosition: null };
}

/** "Artist - Song", as most music videos are called, in its two halves; null for any other title. */
export function splitTitle(title: string): { artist: string; title: string } | null {
  const halves = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  return halves && { artist: halves[1].trim(), title: halves[2].trim() };
}
