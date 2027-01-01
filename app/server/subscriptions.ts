import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { dataFile, writeDataFile } from "./dataFiles.js";
import { getJob, type JobRequest } from "./jobStore.js";
import { startDownload } from "./jobs.js";
import { keptFolder } from "./keptFiles.js";
import { log } from "./log.js";
import { isPlaylistCapable, type DownloadOptions, type MediaFormat, type PlaylistCapablePlatform, type PlaylistEntry, type PlaylistInfo } from "./platforms/Platform.js";
import { detectPlatform } from "./platforms/registry.js";
import { errorMessage, sanitizeFilename } from "./utils.js";

const SUBSCRIPTIONS_FILE = dataFile("follows.json");
const HOUR_MS = 60 * 60_000;
/** How often each list is looked at; more often, and a site may lock the server out. */
const CHECK_INTERVAL_MS = 6 * HOUR_MS;
const DUE_POLL_MS = 10 * 60_000;
/** Entries looked at from each end of a list: new videos come first in a channel and last in a playlist. */
const CHECK_WINDOW = 50;
/** Wider when following, or an old one that moves up after a deletion would pass for new. */
const FOLLOW_WINDOW = 200;
/** What one check starts at most; the rest follows with the next one. */
const MAX_PER_CHECK = 5;
const MAX_SEEN = 2000;
const MAX_LISTED_JOBS = 20;

export interface SubscriptionJob {
  id: string;
  url: string;
  title: string;
  thumbnail: string | null;
  format: MediaFormat;
  quality: string;
  createdAt: number;
}

interface StoredSubscription {
  id: string;
  url: string;
  title: string;
  format: MediaFormat;
  quality: string;
  options: DownloadOptions;
  isPaused: boolean;
  checkedAt: number | null;
  /** How many the last check has started. */
  foundCount: number;
  errorKey?: string;
  errorParams?: Record<string, string | number>;
  /** Ids of the entries that are not new any more, whatever became of their downloads. */
  seen: string[];
  jobs: SubscriptionJob[];
}

export type Subscription = Omit<StoredSubscription, "options" | "seen" | "jobs">;

let stored: StoredSubscription[] | null = null;

function all(): StoredSubscription[] {
  if (stored) return stored;
  try {
    stored = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, "utf-8")) as StoredSubscription[];
  } catch {
    // Not there yet, or damaged.
    stored = [];
  }
  return stored;
}

/** Written at once and whole or not at all: what is lost here would be downloaded twice. */
function save(): void {
  try {
    writeDataFile(`${SUBSCRIPTIONS_FILE}.new`, JSON.stringify(all()), "utf-8");
    fs.renameSync(`${SUBSCRIPTIONS_FILE}.new`, SUBSCRIPTIONS_FILE);
  } catch (err) {
    log.warn("follows.save", "Die Abos lassen sich nicht speichern", { error: errorMessage(err) });
  }
}

const find = (id: string): StoredSubscription | undefined => all().find((subscription) => subscription.id === id);

/** What is followed, and the downloads from it that the server still knows. */
export function getSubscriptions(): { folder: string; subscriptions: Subscription[]; jobs: SubscriptionJob[] } {
  return {
    folder: keptFolder(),
    subscriptions: all().map(({ options, seen, jobs, ...subscription }) => subscription),
    jobs: all().flatMap((subscription) => subscription.jobs.filter((job) => getJob(job.id))),
  };
}

/** The first `size` entries and, of a longer list, the last ones too. */
async function listEnds(platform: PlaylistCapablePlatform, size: number): Promise<PlaylistInfo> {
  const head = await platform.fetchPlaylistInfo(1, size);
  if (head.totalCount === null || head.totalCount <= size) return head;
  const tail = await platform.fetchPlaylistInfo(Math.max(size + 1, head.totalCount - size + 1), size);
  return { ...head, entries: [...head.entries, ...tail.entries] };
}

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/** Starts following a list without loading anything of it. Returns why it can't be followed, if it can't. */
export async function follow(request: JobRequest, platform: PlaylistCapablePlatform): Promise<string | null> {
  const { url, format, quality, options } = request;
  const isFollowed = () => all().some((subscription) => subscription.url === url);
  if (isFollowed()) return "errors.alreadyFollowed";
  const info = await listEnds(platform, FOLLOW_WINDOW);
  if (info.isSingle) return "errors.cannotFollow";
  // Asked twice in a row.
  if (isFollowed()) return "errors.alreadyFollowed";
  all().push({
    id: randomUUID(),
    url,
    // What yt-dlp calls the videos of a channel.
    title: info.title.replace(/ - Videos$/, ""),
    format,
    quality,
    options,
    isPaused: false,
    checkedAt: Date.now(),
    foundCount: 0,
    seen: unique(info.entries.filter((entry) => !entry.isPending).map((entry) => entry.id)),
    jobs: [],
  });
  save();
  return null;
}

export function unfollow(id: string): void {
  stored = all().filter((subscription) => subscription.id !== id);
  save();
}

/** Returns false if there is no such subscription. */
export function changeSubscription(id: string, change: Partial<Pick<StoredSubscription, "isPaused" | "format" | "quality">>): boolean {
  const subscription = find(id);
  if (!subscription) return false;
  Object.assign(subscription, change);
  save();
  return true;
}

function startNew(subscription: StoredSubscription, entries: PlaylistEntry[]): void {
  const { format, quality, options, title } = subscription;
  // Noted before anything starts, so that nothing is loaded twice.
  subscription.seen = unique([...entries.map((entry) => entry.id), ...subscription.seen]).slice(0, MAX_SEEN);
  const saveTo = path.join(keptFolder(), sanitizeFilename(title).replace(/^\.+$/, "audio"));
  const jobs = entries.flatMap((entry): SubscriptionJob[] => {
    const platform = detectPlatform(entry.url);
    if (!platform) return [];
    const job = { id: randomUUID(), url: entry.url, title: entry.title, thumbnail: entry.thumbnail, format, quality, createdAt: Date.now() };
    startDownload(job.id, { url: entry.url, format, quality, options, saveTo }, platform);
    return [job];
  });
  subscription.jobs = [...jobs, ...subscription.jobs].slice(0, MAX_LISTED_JOBS);
  subscription.foundCount = jobs.length;
}

async function check(id: string): Promise<void> {
  const subscription = find(id);
  const platform = subscription && detectPlatform(subscription.url);
  if (!subscription || !platform || !isPlaylistCapable(platform)) return;
  try {
    const { entries } = await listEnds(platform, CHECK_WINDOW);
    // Unfollowed meanwhile.
    if (!find(id)) return;
    const seen = new Set(subscription.seen);
    const news = new Map(entries.filter((entry) => !entry.isPending && !seen.has(entry.id)).map((entry) => [entry.id, entry]));
    // A channel lists its newest first, so the downloads begin with the oldest.
    startNew(subscription, [...news.values()].reverse().slice(0, MAX_PER_CHECK));
    delete subscription.errorKey;
    delete subscription.errorParams;
  } catch (err) {
    const { key, params } = platform.describeError(err);
    Object.assign(subscription, { errorKey: key, errorParams: params, foundCount: 0 });
  }
  subscription.checkedAt = Date.now();
  save();
}

// One after the other, so that a site is not asked about several lists at once.
let queue: Promise<void> = Promise.resolve();

export function checkSubscription(id: string): Promise<void> {
  queue = queue.then(() => check(id));
  return queue;
}

function checkDue(): void {
  for (const { id, isPaused, checkedAt } of all()) {
    if (!isPaused && (checkedAt === null || Date.now() - checkedAt >= CHECK_INTERVAL_MS)) void checkSubscription(id);
  }
}

/** Looks for what is new for as long as the server runs. */
export function startSubscriptionChecks(): void {
  checkDue();
  setInterval(checkDue, DUE_POLL_MS).unref();
}
