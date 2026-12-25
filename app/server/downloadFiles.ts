import fs from "node:fs";
import path from "node:path";
import { DOWNLOADS_DIR } from "./environment.js";

/** How long a finished file (and its job) stays available before it is removed. */
export const DOWNLOAD_TTL_MS = 6 * 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 60 * 1000;
/** Matches `<uuid>.<anything>`: the only files this server creates, so the only ones a sweep may remove. */
const DOWNLOAD_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\..+$/i;

function listDownloadFiles(): string[] {
  try {
    return fs.readdirSync(DOWNLOADS_DIR);
  } catch {
    return [];
  }
}

/** Best effort: a locked or already missing file is left to a later sweep. */
function removeFile(name: string): void {
  try {
    fs.unlinkSync(path.join(DOWNLOADS_DIR, name));
  } catch {
    // Nothing to do — see above.
  }
}

/** Removes everything yt-dlp wrote for one download, partial and intermediate files included. */
export function deleteDownloadFiles(id: string): void {
  for (const name of listDownloadFiles()) {
    if (name.startsWith(`${id}.`)) removeFile(name);
  }
}

function isExpired(name: string): boolean {
  try {
    const stats = fs.statSync(path.join(DOWNLOADS_DIR, name));
    // yt-dlp may set the modification time to the upload date, so the change time counts too.
    return Date.now() - Math.max(stats.mtimeMs, stats.ctimeMs) > DOWNLOAD_TTL_MS;
  } catch {
    return false;
  }
}

export function sweepExpiredDownloads(): void {
  for (const name of listDownloadFiles()) {
    if (DOWNLOAD_FILE_PATTERN.test(name) && isExpired(name)) removeFile(name);
  }
}

/** Sweeps once now (leftovers of an earlier run) and then hourly, without keeping the process alive. */
export function startDownloadSweeps(): void {
  sweepExpiredDownloads();
  setInterval(sweepExpiredDownloads, SWEEP_INTERVAL_MS).unref?.();
}
