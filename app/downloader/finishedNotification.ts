import i18n from "../i18n";
import { isFinishedPhase } from "../lib/format";
import { displayTitle } from "../lib/title";
import type { JobState } from "./types";

/** Asks for permission while a click is being handled, which is when browsers allow it. */
export function requestFinishedNotifications(): void {
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  Notification.requestPermission()?.catch(() => {});
}

function endTitle(isPlaylist: boolean, done: number, failed: number): string {
  if (!isPlaylist) return i18n.t(failed > 0 ? "notification.downloadFailed" : "notification.downloadFinished");
  return failed > 0 ? i18n.t("notification.playlistPartlyFinished", { done, failed }) : i18n.t("notification.playlistFinished");
}

/**
 * Web only: tells the user that a download has ended, well or not, while the page is in the background. A
 * playlist is announced once, when its last job has ended.
 */
export function notifyEnded(job: JobState, allJobs: JobState[]): void {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (document.visibilityState !== "hidden") return;
  const group = job.groupId ? allJobs.filter((other) => other.groupId === job.groupId) : [job];
  if (group.some((other) => !isFinishedPhase(other.phase))) return;
  const failed = group.filter((other) => other.phase === "error").length;
  const name = job.isPrivate ? i18n.t("notification.privateDownload") : (displayTitle(job.groupTitle ?? job.title) ?? job.url);
  const reason = failed > 0 && !job.groupId ? i18n.t(job.errorKey ?? "errors.unknown", job.errorParams) : null;
  try {
    new Notification(endTitle(Boolean(job.groupId), group.length - failed, failed), { body: [name, reason].filter(Boolean).join("\n"), tag: job.groupId ?? job.id });
  } catch {
    // Chrome on Android only allows notifications through a service worker, which this app has none of.
  }
}
