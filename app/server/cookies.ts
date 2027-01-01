import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { cookieSites, mergeCookies, withoutNewSites, withoutSite } from "./cookieSites.js";
import { dataFile, writeDataFile } from "./dataFiles.js";
import { clearInfoCache } from "./infoCache.js";

export const COOKIES_FILE = dataFile("cookies.txt");
const COPY_NAME = /^cookies-.+\.txt$/;

/**
 * Stores the Netscape-format cookies.txt content. Logins for sites it does not name stay. Locked to
 * owner-only read/write (0600) — this file holds real login-session cookies. The `mode`
 * option on writeFileSync only applies when the file doesn't already exist yet, so chmod
 * explicitly afterwards to also cover the overwrite case.
 */
export function saveCookies(text: string): void {
  write(mergeCookies(readStoredCookies(), text));
}

function write(text: string): void {
  writeDataFile(COOKIES_FILE, text, { encoding: "utf-8", mode: 0o600 });
  fs.chmodSync(COOKIES_FILE, 0o600);
  // What yt-dlp can see of a link depends on the login.
  clearInfoCache();
}

function readIfPresent(file: string): string | null {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : null;
}

/** The stored cookies.txt, empty if there is none. */
export const readStoredCookies = (): string => readIfPresent(COOKIES_FILE) ?? "";

/**
 * Calls `run` with the stored cookies in `args` swapped for a copy of their own. yt-dlp rewrites its cookies
 * file when it exits, which would bring back cookies that were removed or replaced in the meantime. What it
 * refreshed is only kept while the stored cookies are still the ones it started with.
 */
export function withCookiesCopy<T>(args: string[], run: (args: string[]) => Promise<T>): Promise<T> {
  return args.includes(COOKIES_FILE) ? runWithCopy(args, run) : run(args);
}

async function runWithCopy<T>(args: string[], run: (args: string[]) => Promise<T>): Promise<T> {
  const copy = path.join(path.dirname(COOKIES_FILE), `cookies-${randomUUID()}.txt`);
  const original = readIfPresent(COOKIES_FILE);
  if (original !== null) fs.writeFileSync(copy, original, { encoding: "utf-8", mode: 0o600 });
  try {
    const result = await run(args.map((arg) => (arg === COOKIES_FILE ? copy : arg)));
    const refreshed = readIfPresent(copy);
    if (original !== null && refreshed && refreshed !== original && readIfPresent(COOKIES_FILE) === original) {
      fs.writeFileSync(COOKIES_FILE, withoutNewSites(original, refreshed), "utf-8");
    }
    return result;
  } finally {
    fs.rmSync(copy, { force: true });
  }
}

/** Removes the stored cookies file, if any, and copies a killed server left behind. */
export function deleteCookies(): void {
  const dir = path.dirname(COOKIES_FILE);
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      if (name === path.basename(COOKIES_FILE) || COPY_NAME.test(name)) fs.rmSync(path.join(dir, name), { force: true });
    }
  }
  clearInfoCache();
}

/** Removes the login for one site; with the last one the file goes too. */
export function deleteSiteCookies(site: string): void {
  const rest = withoutSite(readStoredCookies(), site);
  if (cookieSites(rest).length === 0) deleteCookies();
  else write(rest);
}

export interface CookiesStatus {
  present: boolean;
  updatedAt: string | null;
}

/** Whether cookies are currently stored, and when they were last written. */
export function getCookiesStatus(): CookiesStatus {
  if (!fs.existsSync(COOKIES_FILE)) return { present: false, updatedAt: null };
  return { present: true, updatedAt: fs.statSync(COOKIES_FILE).mtime.toISOString() };
}

/** What there is a login for, such as "youtube.com". */
export const getCookieSites = (): string[] => cookieSites(readStoredCookies());

/** The `--cookies <file>` yt-dlp flag if cookies are stored, otherwise no flag at all. */
export function cookiesArgs(): string[] {
  return fs.existsSync(COOKIES_FILE) ? ["--cookies", COOKIES_FILE] : [];
}
