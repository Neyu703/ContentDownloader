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

/** The first file of a download that `accept` lets through, or null. */
export function findDownloadFile(id: string, accept: (name: string) => boolean): string | null {
  const name = fs.readdirSync(DOWNLOADS_DIR).find((candidate) => candidate.startsWith(`${id}.`) && accept(candidate));
  return name ? path.join(DOWNLOADS_DIR, name) : null;
}

/** What yt-dlp has not finished writing of a download; picture and sound can come in a file each. Mirrored in DownloadQueue.kt. */
export function findPartialFiles(id: string): string[] {
  return listDownloadFiles()
    .filter((name) => name.startsWith(`${id}.`) && name.endsWith(".part"))
    .sort()
    .map((name) => path.join(DOWNLOADS_DIR, name));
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

const BYTES_PER_MB = 1024 * 1024;

function sizeOf(name: string): number {
  try {
    return fs.statSync(path.join(DOWNLOADS_DIR, name)).size;
  } catch {
    return 0;
  }
}

/** What the files of this server take up, and what is left on their drive. */
export function getStorage(): { usedMB: number; freeMB: number } {
  const usedBytes = listDownloadFiles().filter((name) => DOWNLOAD_FILE_PATTERN.test(name)).reduce((sum, name) => sum + sizeOf(name), 0);
  const { bavail, bsize } = fs.statfsSync(DOWNLOADS_DIR);
  return { usedMB: usedBytes / BYTES_PER_MB, freeMB: (bavail * bsize) / BYTES_PER_MB };
}

/** `spared` are the ids of the downloads that are not finished: a paused one keeps what it has for longer than that. */
export function sweepExpiredDownloads(spared: ReadonlySet<string> = new Set()): void {
  for (const name of listDownloadFiles()) {
    const id = name.slice(0, name.indexOf("."));
    if (DOWNLOAD_FILE_PATTERN.test(name) && !spared.has(id) && isExpired(name)) removeFile(name);
  }
}

/** Sweeps once now (leftovers of an earlier run) and then hourly, without keeping the process alive. */
export function startDownloadSweeps(unfinishedIds: () => ReadonlySet<string> = () => new Set()): void {
  const sweep = () => sweepExpiredDownloads(unfinishedIds());
  sweep();
  setInterval(sweep, SWEEP_INTERVAL_MS).unref?.();
}
