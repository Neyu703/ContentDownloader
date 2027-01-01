import i18n from "../i18n";
import { imageExtension, isActivePhase, isFinishedPhase, sanitizeFilename } from "../lib/format";
import { saveBlob } from "../lib/saveBlob.web";
import { serverKeySetting } from "../lib/serverKey";
import { startBrowserDownload } from "../lib/startBrowserDownload.web";
import { displayTitle } from "../lib/title";
import { composeFileName } from "../lib/fileName";
import { autoSaveSetting } from "./autoSavePreference";
import { loadDownloadOptions, segmentsToSkip, type DownloadOptions as StoredOptions } from "./downloadOptions";
import { clipTitle } from "../lib/clip";
import { notifyEnded, requestFinishedNotifications } from "./finishedNotification";
import { forgetJob, loadJob, loadJobs, storeJob } from "./jobStore.web";
import type { AudioTags, CookiesStatus, Downloader, DownloadRequest, EngineStatus, JobPhase, JobState, PlaylistEntry, PlaylistInfo, PreviewPatch, ServerAccess, SetupState, StorageStatus, Subscription, SubscriptionList, VideoInfo, WifiStatus } from "./types";

// In dev (`expo start --web`) the API runs as a separate process on its own port. In a production
// export, the same Node process that serves this bundle also serves the API, so relative paths
// resolve against the page's own origin — no separate URL, and no cross-port CORS involved.
// EXPO_PUBLIC_SERVER_URL is only set by the GitHub Pages export, whose page talks to a server on the
// visitor's own computer.
const CONFIGURED_SERVER_URL = process.env.EXPO_PUBLIC_SERVER_URL;
const SERVER_URL = CONFIGURED_SERVER_URL || (__DEV__ ? "http://localhost:3001" : "");

/** The server as named to the user: a page that the server itself delivers has no address of its own for it. */
function serverAddress(): string {
  return SERVER_URL || window.location.origin;
}
function unreachableError(): Error {
  return new Error(i18n.t("errors.serverUnreachable", { serverUrl: serverAddress() }));
}
const POLL_INTERVAL_MS = 600;
// A short network hiccup must not fail a download that goes on in the server, so only more than
// this many failed polls in a row (about 6 s) count as the server being gone.
const MAX_FAILED_POLLS = 10;
// The server runs up to four downloads at once in the order they came in, so only the oldest can have news. Asking for
// every entry of a long playlist would flood it.
const MAX_POLLED_JOBS = 6;
// A public page calling localhost stays pending while the browser asks the user for permission, so
// the Pages build waits much longer. A server that isn't running still fails at once.
const PING_TIMEOUT_MS = CONFIGURED_SERVER_URL ? 120_000 : 2000;

interface ServerJob {
  stage: "starting" | "fetching_info" | "waiting" | "scheduled" | "paused" | "downloading" | "converting" | "done" | "error";
  messageKey: string;
  messageParams?: Record<string, string | number>;
  progress: number | null;
  downloadedMB?: number;
  totalMB?: number;
  speedMBs?: number;
  eta?: string;
  hasStartedOver?: boolean;
  recordingSince?: number;
  startAt?: number;
  isLate?: boolean;
  resultId?: string;
  title?: string;
  ext?: string;
  uploader?: string | null;
  uploadDate?: string | null;
  resolution?: number | null;
  savedTo?: { folder: string };
  tracks?: { id: string; title: string; duration: number }[];
  errorKey?: string;
  errorParams?: Record<string, string | number>;
}

// yt-dlp reports ETA as an already-formatted "M:SS" / "H:MM:SS" string, not seconds.
function parseEtaToSeconds(eta: string): number | null {
  const parts = eta.split(":").map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => Number.isNaN(n))) return null;
  return parts.reduce((acc, part) => acc * 60 + part, 0);
}

const jobs = new Map<string, JobState>();
const listeners = new Set<(jobs: JobState[], setup: SetupState) => void>();

// The web build talks to the local Express server; without a bounded timeout a dropped connection
// leaves fetch() hanging forever instead of failing (see contentdownloader-dev-server-networking memory).
async function askForAccess(): Promise<ServerAccess | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  try {
    const res = await fetch(`${SERVER_URL}/api/ping`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.service !== "content-downloader-server") return null;
    // Servers before 1.18 don't say, and can't be opened for other devices.
    return data.access ?? "unmanaged";
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function isServerReachable(): Promise<boolean> {
  return (await askForAccess()) !== null;
}

// Read once, so that a request starts without waiting for the storage each time.
let cachedKey: string | null = null;

/** fetch() against the server, with the saved key if there is one. */
async function serverFetch(path: string, init?: RequestInit): Promise<Response> {
  cachedKey ??= await serverKeySetting.load();
  const url = `${SERVER_URL}${path}`;
  const keyedInit = cachedKey
    ? { ...init, headers: { ...init?.headers, "X-Api-Key": encodeURIComponent(cachedKey) } }
    : init;
  const res = await (keyedInit ? fetch(url, keyedInit) : fetch(url));
  // Another tab may have saved a new key in the meantime.
  if (res?.status === 401) cachedKey = null;
  return res;
}

interface ParsedError {
  errorKey: string;
  errorParams?: Record<string, string | number>;
}

async function parseErrorKeyParams(res: Response): Promise<ParsedError> {
  try {
    const data = await res.json();
    return typeof data.errorKey === "string" ? { errorKey: data.errorKey, errorParams: data.errorParams } : { errorKey: "errors.unknown" };
  } catch {
    return { errorKey: "errors.unknown" };
  }
}

/** For one-shot (non-job) failures — resolves straight to translated text since there's no persistent UI element to keep reactive across a later language switch. */
async function parseError(res: Response): Promise<string> {
  const { errorKey, errorParams } = await parseErrorKeyParams(res);
  return i18n.t(errorKey, errorParams);
}

/** serverFetch() that throws a translated error on a non-ok response. */
async function fetchOk(path: string, init?: RequestInit): Promise<Response> {
  const res = await serverFetch(path, init);
  if (!res.ok) throw new Error(await parseError(res));
  return res;
}

/** Fetches JSON from the local server. */
async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  return (await fetchOk(path, init)).json() as Promise<T>;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return fetchJson<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

/** What the settings say about a download, as the server takes it. */
function requestOptions(options: StoredOptions, { asGif, clip }: Pick<DownloadRequest, "asGif" | "clip">) {
  return {
    // A GIF plays everywhere as it is.
    playsEverywhere: options.playsEverywhere && !asGif,
    // Their times belong to the whole video.
    skipSegments: clip ? [] : segmentsToSkip(options),
    evenLoudness: options.isLoudnessEven,
  };
}

interface ServerSubscriptions {
  folder: string;
  subscriptions: Subscription[];
  /** The downloads that the server has started for them. */
  jobs: Pick<JobState, "id" | "url" | "title" | "thumbnail" | "format" | "quality" | "createdAt">[];
}

/** Takes over downloads that the page has not started itself. */
function adoptJobs(started: ServerSubscriptions["jobs"]): void {
  const unknown = started.filter(({ id }) => !jobs.has(id) && !loadJob(id));
  if (unknown.length === 0) return;
  for (const known of unknown) {
    const job: JobState = {
      ...known,
      phase: "queued",
      progress: null,
      etaSeconds: null,
      lastLine: "",
      result: null,
      ext: null,
      position: known.createdAt,
      updatedAt: Date.now(),
    };
    jobs.set(job.id, job);
    storeJob(job);
  }
  notify();
  schedulePoll();
}

/** Asks the server about the subscriptions and applies what it says. */
async function subscriptionList(path = "", init?: RequestInit): Promise<SubscriptionList> {
  let res: Response;
  try {
    res = await serverFetch(`/api/subscriptions${path}`, init);
  } catch {
    throw unreachableError();
  }
  if (!res.ok) {
    const { errorKey, errorParams } = await parseErrorKeyParams(res);
    // Servers before 1.37 can't follow anything.
    throw new Error(i18n.t(errorKey === "errors.notFound" ? "errors.serverOutdated" : errorKey, errorParams));
  }
  const { folder, subscriptions, jobs: started } = (await res.json()) as ServerSubscriptions;
  adoptJobs(started);
  return { folder, subscriptions };
}

const withBody = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const READY_SETUP: SetupState = { phase: "ready", message: "" };

// Jobs from before 1.20 have no position of their own.
const positionOf = (job: JobState): number => job.position ?? job.createdAt;

function sortedJobs(): JobState[] {
  return Array.from(jobs.values()).sort((a, b) => positionOf(a) - positionOf(b));
}

function notify() {
  const list = sortedJobs();
  listeners.forEach((listener) => listener(list, READY_SETUP));
}

function patchJob(id: string, patch: Partial<JobState>) {
  const existing = jobs.get(id);
  if (!existing) return;
  const patched = { ...existing, ...patch, updatedAt: Date.now() };
  jobs.set(id, patched);
  // Progress alone is not worth a write, the server has it anyway.
  if (patched.phase !== existing.phase || patch.phase === undefined) storeJob(patched);
  notify();
  // A finished job can still turn into a failed one, when the server has deleted its file.
  if (isFinishedPhase(existing.phase) || !isFinishedPhase(patched.phase)) return;
  notifyEnded(patched, sortedJobs());
  if (patched.phase === "done") void saveAutomatically(id);
}

/** Hands a finished file to the browser if the user wants that for every download. */
async function saveAutomatically(id: string): Promise<void> {
  if (!(await autoSaveSetting.load())) return;
  const job = jobs.get(id);
  // Another tab watching the same download may have been faster.
  if (!job?.result || loadJob(id)?.savedTo) return;
  patchJob(id, { savedTo: { folder: null } });
  startBrowserDownload(job.result);
}

let hasRestored = false;

/** Takes over the downloads from before the page was loaded and goes on asking for the running ones. */
function restoreJobs(): void {
  if (hasRestored) return;
  hasRestored = true;
  const finished: JobState[] = [];
  for (const job of loadJobs()) {
    const isFromLastRun = isFinishedPhase(job.phase);
    // The server takes up its downloads again after a restart, so this one may well be going on.
    if (job.errorKey === "errors.serverUnreachable") jobs.set(job.id, { ...job, phase: "queued", errorKey: undefined, errorParams: undefined });
    else jobs.set(job.id, { ...job, isFromLastRun });
    if (job.phase === "done") finished.push(job);
  }
  schedulePoll();
  // Another tab or the server itself may have changed them meanwhile.
  void pollScheduled(() => true);
  scheduleWake();
  void markExpiredFiles(finished);
}

/** The server drops a file after some hours; asked one after another, as there may be hundreds. */
async function markExpiredFiles(finished: JobState[]): Promise<void> {
  for (const job of finished) {
    try {
      await downloader.checkResult!(job);
    } catch {
      // Without a server nothing is known about the others either.
      return;
    }
  }
}

/** Has the server cancel the job or discard its file. Fire-and-forget: the list is already updated. */
async function deleteServerJob(id: string): Promise<void> {
  try {
    await serverFetch(`/api/job/${id}`, { method: "DELETE" });
  } catch {
    // The server's own expiry cleans up whatever this request couldn't.
  }
}

/** Asks the server for the job once and applies the answer. */
async function pollOnce(id: string): Promise<void> {
  await applyAnswer(id, await serverFetch(`/api/job/${id}`));
}

/** Has the server do something with the job; it answers with the state after that. */
async function changeServerJob(id: string, action: "pause" | "resume" | "front"): Promise<void> {
  let res: Response;
  try {
    res = await serverFetch(`/api/job/${id}/${action}`, { method: "POST" });
  } catch {
    throw unreachableError();
  }
  await applyAnswer(id, res);
}

/** Puts the files that a download was split into at its place in the list, under a heading like a playlist's. */
function replaceByTracks(job: JobState, groupTitle: string, tracks: { id: string; title: string; duration: number }[]): JobState[] {
  const digits = String(tracks.length).length;
  const trackJobs = tracks.map(({ id, title, duration }, index) => ({
    ...job,
    id,
    title,
    duration,
    groupId: job.id,
    groupTitle,
    playlistPosition: String(index + 1).padStart(digits, "0"),
    // Before whatever comes next, which is at least 1 further on.
    position: positionOf(job) + index / tracks.length,
  }));
  jobs.delete(job.id);
  forgetJob(job.id);
  // All of them first: the end of a group is announced once none of it is running.
  trackJobs.forEach((track) => jobs.set(track.id, track));
  return trackJobs;
}

async function applyAnswer(id: string, res: Response): Promise<void> {
  if (!res.ok) {
    const { errorKey, errorParams } = await parseErrorKeyParams(res);
    // Servers before 1.20 have no address for pausing and moving.
    if (errorKey === "errors.notFound") throw new Error(i18n.t("errors.serverOutdated"));
    // The server was restarted meanwhile and knows nothing of the download any more.
    const isLost = errorKey === "errors.jobNotFound";
    patchJob(id, { phase: "error", errorKey: isLost ? "errors.interrupted" : errorKey, errorParams });
    return;
  }
  const job: ServerJob = await res.json();

  if (job.stage === "done" && job.resultId && job.title && job.ext) {
    const { nameParts } = await loadDownloadOptions();
    const known = jobs.get(id);
    // Cancelled in the meantime.
    if (!known) return;
    const { format, quality } = known;
    const finish = (jobId: string, resultId: string, title: string, position = known.playlistPosition) => {
      const name = composeFileName(nameParts, { ...job, position, title: displayTitle(title), format, quality });
      patchJob(jobId, {
        phase: "done",
        title,
        ext: job.ext as JobState["ext"],
        progress: 100,
        result: `${SERVER_URL}/api/download/${resultId}?name=${encodeURIComponent(name)}`,
        ...(job.savedTo && { savedTo: job.savedTo }),
      });
    };
    if (job.tracks) {
      for (const track of replaceByTracks(known, job.title, job.tracks)) finish(track.id, track.id, track.title!, track.playlistPosition);
    } else {
      finish(id, job.resultId, clipTitle(job.title, known.clip));
    }
    return;
  }
  if (job.stage === "error") {
    patchJob(id, {
      phase: "error",
      errorKey: job.errorKey ?? "errors.unknown",
      errorParams: job.errorParams,
    });
    return;
  }
  patchJob(id, {
    phase: job.stage === "starting" ? "queued" : job.stage,
    progress: job.progress,
    downloadedMB: job.downloadedMB,
    totalMB: job.totalMB,
    speedMBs: job.speedMBs,
    etaSeconds: job.eta ? parseEtaToSeconds(job.eta) : null,
    lastLine: "",
    lastLineKey: job.messageKey,
    lastLineParams: job.messageParams,
    hasStartedOver: job.hasStartedOver,
    recordingSince: job.recordingSince,
    startAt: job.startAt,
    isLate: job.isLate,
  });
  // Only then: the polls of other downloads would keep putting the timer off.
  if (job.stage === "scheduled") scheduleWake();
}

const runningJobs = () => sortedJobs().filter((job) => isActivePhase(job.phase));

let isPolling = false;

/** How soon a scheduled job is asked about again once its time has come, or the server did not answer. */
const WAKE_RETRY_MS = 5000;
let wakeTimer: ReturnType<typeof setTimeout> | null = null;

const scheduledJobs = () => sortedJobs().filter((job) => job.phase === "scheduled");

/** Scheduled jobs are not polled; this asks for them when the first one is due. */
function scheduleWake(minimumMs = WAKE_RETRY_MS): void {
  if (wakeTimer) clearTimeout(wakeTimer);
  wakeTimer = null;
  const times = scheduledJobs().map((job) => job.startAt!);
  if (times.length === 0) return;
  wakeTimer = setTimeout(
    async () => {
      wakeTimer = null;
      await pollScheduled((job) => job.startAt! <= Date.now());
      scheduleWake();
    },
    Math.max(minimumMs, Math.min(...times) - Date.now())
  );
}

async function pollScheduled(isWanted: (job: JobState) => boolean): Promise<void> {
  await Promise.allSettled(scheduledJobs().filter(isWanted).map((job) => pollOnce(job.id)));
  schedulePoll();
}

/** Asks for the running downloads until none is left, starting each round only after the previous one ended. */
function schedulePoll(failedPolls = 0): void {
  if (isPolling || runningJobs().length === 0) return;
  isPolling = true;
  setTimeout(async () => {
    const polls = await Promise.allSettled(runningJobs().slice(0, MAX_POLLED_JOBS).map((job) => pollOnce(job.id)));
    const hasFailed = polls.length > 0 && polls.every((poll) => poll.status === "rejected");
    const failuresInARow = hasFailed ? failedPolls + 1 : 0;
    if (failuresInARow > MAX_FAILED_POLLS) {
      for (const job of runningJobs()) {
        patchJob(job.id, { phase: "error", errorKey: "errors.serverUnreachable", errorParams: { serverUrl: serverAddress() } });
      }
    }
    isPolling = false;
    schedulePoll(failuresInARow);
  }, POLL_INTERVAL_MS);
}

export const downloader: Downloader = {
  checkServer: CONFIGURED_SERVER_URL ? isServerReachable : undefined,

  getSubscriptions: () => subscriptionList(),
  follow: async (url, format, quality) =>
    subscriptionList("", withBody({ url, format, quality, ...requestOptions(await loadDownloadOptions(), {}) })),
  unfollow: (id) => subscriptionList(`/${id}`, { method: "DELETE" }),
  changeSubscription: (id, change) => subscriptionList(`/${id}`, withBody(change)),
  checkSubscription: (id) => subscriptionList(`/${id}/check`, { method: "POST" }),
  async syncSubscriptions() {
    await subscriptionList();
  },

  subscribe(listener) {
    restoreJobs();
    listeners.add(listener);
    listener(sortedJobs(), READY_SETUP);
    return () => listeners.delete(listener);
  },

  async enqueue(request: DownloadRequest) {
    requestFinishedNotifications();
    if (!(await isServerReachable())) {
      throw unreachableError();
    }

    const options = await loadDownloadOptions();
    const playlistPosition = (options.isNumberingPlaylists && request.playlistPosition) || null;
    const { jobId, startAt } = await postJson<{ jobId: string; startAt?: number }>("/api/convert", {
      ...request,
      trackNumber: playlistPosition && Number(playlistPosition),
      ...requestOptions(options, request),
    });
    // An older server knows no start times and is loading already.
    if (request.startAt && request.startAt > Date.now() && !startAt) {
      await deleteServerJob(jobId);
      throw new Error(i18n.t("errors.serverOutdated"));
    }
    const now = Date.now();
    const lastPosition = Math.max(0, ...Array.from(jobs.values(), positionOf));
    const job: JobState = {
      id: jobId,
      url: request.url,
      format: request.format,
      quality: request.quality,
      phase: startAt ? "scheduled" : "queued",
      startAt,
      title: request.title ?? null,
      uploader: request.uploader ?? null,
      duration: request.durationSeconds ?? null,
      progress: null,
      etaSeconds: null,
      lastLine: "",
      thumbnail: request.thumbnail ?? null,
      result: null,
      ext: null,
      createdAt: now,
      // Never the same as another one's, or the two could not change places.
      position: Math.max(now, lastPosition + 1),
      updatedAt: now,
      groupId: request.groupId ?? null,
      groupTitle: request.groupTitle ?? null,
      playlistPosition,
      audioLanguage: request.audioLanguage ?? null,
      isPrivate: request.isPrivate || options.isPrivate,
      splitChapters: request.splitChapters,
      clip: request.clip,
      subtitleLanguage: request.subtitleLanguage,
      asGif: request.asGif,
    };
    jobs.set(jobId, job);
    storeJob(job);
    notify();
    schedulePoll();
    scheduleWake();
    return jobId;
  },

  async getVideoInfo(url: string, signal?: AbortSignal) {
    return fetchJson<VideoInfo>(`/api/info?url=${encodeURIComponent(url)}`, { signal });
  },

  async getPlaylistInfo(url: string, start: number) {
    return fetchJson<PlaylistInfo>(`/api/playlist-info?url=${encodeURIComponent(url)}&start=${start}`);
  },

  async search(site, query) {
    const { entries } = await fetchJson<{ entries: PlaylistEntry[] }>(`/api/search?site=${site}&query=${encodeURIComponent(query)}`);
    return entries;
  },

  async importCookies(cookiesText: string) {
    await postJson("/api/cookies", { cookies: cookiesText });
  },

  async getCookiesStatus() {
    return fetchJson<CookiesStatus>("/api/cookies");
  },

  async clearCookies(site) {
    await fetchJson(site ? `/api/cookies?site=${encodeURIComponent(site)}` : "/api/cookies", { method: "DELETE" });
  },

  async getReport(id: string) {
    return (await fetchJson<{ log: string }>(`/api/job/${id}/report`)).log;
  },

  getLanguageName(tag: string) {
    const names = new Intl.DisplayNames([i18n.language], { type: "language" });
    const parts = tag.split("-");
    // Some sources have tags such as "en-x-autogen", which the browser refuses: then the longest beginning it takes counts.
    for (let length = parts.length; length > 0; length--) {
      try {
        return names.of(parts.slice(0, length).join("-"))!;
      } catch {
        // Not a valid tag yet.
      }
    }
    return tag;
  },

  async getStorage() {
    return fetchJson<StorageStatus>("/api/storage");
  },

  async getEngineStatus() {
    return fetchJson<EngineStatus>("/api/engine");
  },

  async updateEngine() {
    return fetchJson<EngineStatus>("/api/engine", { method: "POST" });
  },

  getAutoSave: autoSaveSetting.load,

  setAutoSave: autoSaveSetting.save,

  async getServerKey() {
    return serverKeySetting.load();
  },

  async setServerKey(key: string) {
    await serverKeySetting.save(key);
    cachedKey = key;
    try {
      // Any protected request tells whether the key fits; this one only reads.
      const res = await serverFetch("/api/cookies");
      return res.status === 401 ? "rejected" : "accepted";
    } catch {
      return "unreachable";
    }
  },

  getServerAccess: askForAccess,

  async pairDevice(code: string) {
    await postJson("/api/pair", { code });
  },

  async getWifiStatus() {
    return fetchJson<WifiStatus>("/api/wifi");
  },

  async setWifiAccess(isOn: boolean) {
    return postJson<WifiStatus>("/api/wifi", { isOn });
  },

  async removeWifiDevice(id: string) {
    return fetchJson<WifiStatus>(`/api/wifi/devices/${id}`, { method: "DELETE" });
  },

  async saveAll(finishedJobs) {
    for (const { id, result, savedTo } of finishedJobs) {
      if (savedTo || !result) continue;
      patchJob(id, { savedTo: { folder: null } });
      startBrowserDownload(result);
    }
  },

  async saveAsZip(finishedJobs, title) {
    const files = finishedJobs.map(({ result }) => {
      const { pathname, searchParams } = new URL(result!, window.location.href);
      return { id: pathname.split("/").pop(), name: searchParams.get("name") };
    });
    // Older servers don't name the files they took.
    const { id, ids } = await postJson<{ id: string; ids?: string[] }>("/api/zip", { files });
    startBrowserDownload(`${SERVER_URL}/api/download/${id}?name=${encodeURIComponent(title)}`);
    finishedJobs.forEach((job, index) => {
      if (!ids || ids.includes(files[index].id!)) patchJob(job.id, { savedTo: { folder: null } });
      else patchJob(job.id, { phase: "error", errorKey: "errors.fileExpired" });
    });
  },

  async openFile(job) {
    // Opened first: a browser only allows a new tab while the click is being handled.
    const tab = window.open("about:blank", "_blank");
    try {
      if (!(await downloader.checkResult!(job))) throw new Error(i18n.t("errors.fileExpired"));
    } catch (err) {
      tab?.close();
      throw err;
    }
    if (tab) tab.location.href = `${job.result}&inline`;
  },

  async getParallelDownloads() {
    return (await fetchJson<{ parallel: number }>("/api/queue")).parallel;
  },

  async setParallelDownloads(parallel: number) {
    await postJson("/api/queue", { parallel });
  },

  async readTags(job) {
    return fetchJson<AudioTags>(`/api/job/${job.id}/tags`);
  },

  async writeTags(job, tags) {
    await postJson(`/api/job/${job.id}/tags`, tags);
  },

  async checkResult(job) {
    // Only called for a finished job, which always has a result url.
    const [fileUrl] = job.result!.split("?");
    let res: Response;
    try {
      res = await fetch(fileUrl, { method: "HEAD" });
    } catch {
      throw unreachableError();
    }
    if (res.status === 404) {
      patchJob(job.id, { phase: "error", errorKey: "errors.fileExpired" });
      return false;
    }
    if (!res.ok) throw new Error(i18n.t("errors.unknown"));
    return true;
  },

  async saveSubtitles({ url, title }, language) {
    const res = await fetchOk(`/api/subtitles?url=${encodeURIComponent(url)}&language=${encodeURIComponent(language)}`);
    saveBlob(`${sanitizeFilename(displayTitle(title) ?? "subtitles")}.${language}.srt`, await res.blob());
  },

  async saveThumbnail({ url, title }) {
    // Through the server: the picture's own host sends no CORS headers, so the page can't save it.
    const res = await fetchOk(`/api/thumbnail?url=${encodeURIComponent(url)}`);
    const blob = await res.blob();
    saveBlob(`${sanitizeFilename(displayTitle(title) ?? "thumbnail")}.${imageExtension(blob.type)}`, blob);
  },

  updateJobPreview(id, info: PreviewPatch) {
    // Only fills in fields still missing — never overwrites the confirmed title the server sends
    // once the job actually finishes.
    const existing = jobs.get(id);
    if (!existing) return;
    patchJob(id, {
      title: existing.title ?? info.title ?? null,
      uploader: existing.uploader ?? info.uploader ?? null,
      duration: existing.duration ?? info.duration ?? null,
      thumbnail: existing.thumbnail ?? info.thumbnail ?? null,
    });
  },

  cancel(id: string) {
    // The job is removed immediately rather than left sitting in the list as "Abgebrochen" until
    // "Fertige entfernen" is clicked; the server stops yt-dlp in the background.
    if (jobs.delete(id)) void deleteServerJob(id);
    forgetJob(id);
    notify();
  },

  pause: (id: string) => changeServerJob(id, "pause"),

  async resume(id: string) {
    await changeServerJob(id, "resume");
    schedulePoll();
  },

  async schedule(id: string, startAt: number | null) {
    let res: Response;
    try {
      res = await serverFetch(`/api/job/${id}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startAt }),
      });
    } catch {
      throw unreachableError();
    }
    await applyAnswer(id, res);
    schedulePoll();
  },

  async moveToFront(id: string) {
    await changeServerJob(id, "front");
    const moved = jobs.get(id);
    if (moved?.phase !== "queued") return;
    const waiting = sortedJobs().filter((job) => job.phase === "queued");
    const positions = waiting.map(positionOf);
    // The waiting ones share out the places they already have.
    const inNewOrder = [moved, ...waiting.filter((job) => job !== moved)];
    inNewOrder.forEach((job, index) => {
      const placed = { ...job, position: positions[index] };
      jobs.set(job.id, placed);
      storeJob(placed);
    });
    notify();
  },

  removeJob(id: string) {
    const job = jobs.get(id);
    if (!job || !isFinishedPhase(job.phase)) return;
    jobs.delete(id);
    forgetJob(id);
    void deleteServerJob(id);
    notify();
  },
};
