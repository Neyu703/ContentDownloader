import i18n from "../i18n";
import { isFinishedPhase } from "../lib/format";
import { displayTitle } from "../lib/title";
import type { JobState } from "./types";

/** Asks for permission while a click is being handled, which is when browsers allow it. */
export function requestFinishedNotifications(): void {
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  Notification.requestPermission()?.catch(() => {});
}

/**
 * Web only: tells the user that a download has finished while the page is in the background. A
 * playlist is announced once, when its last job has ended.
 */
export function notifyFinished(job: JobState, allJobs: JobState[]): void {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (document.visibilityState !== "hidden") return;
  if (job.groupId && allJobs.some((other) => other.groupId === job.groupId && !isFinishedPhase(other.phase))) return;
  const title = i18n.t(job.groupId ? "notification.playlistFinished" : "notification.downloadFinished");
  try {
    new Notification(title, { body: displayTitle(job.groupTitle ?? job.title) ?? job.url, tag: job.groupId ?? job.id });
  } catch {
    // Chrome on Android only allows notifications through a service worker, which this app has none of.
  }
}
