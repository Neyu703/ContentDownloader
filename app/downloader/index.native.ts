import { AppState } from "react-native";
import i18n from "../i18n";
import Ytdlp, { type NativeEngineStatus, type NativeJob, type NativeRequest, type NativeState } from "../modules/ytdlp";
import { loadDownloadOptions, segmentsToSkip } from "./downloadOptions";
import type { Downloader, DownloadRequest, EngineStatus, JobState, MediaExt, MediaFormat, SearchSite, SetupState, SourceFormat, SubscriptionList } from "./types";
import { mimeTypeForExt, sanitizeFilename, toFileUri } from "../lib/format";
import { REPORT_FILENAME } from "../lib/report";
import { displayTitle } from "../lib/title";

/** Narrows a native bridge's loosely-typed params object to the shape JobState/SetupState expect. */
function toParams(params: Record<string, unknown> | null): Record<string, string | number> | undefined {
  return (params as Record<string, string | number> | null) ?? undefined;
}

function toJobState(job: NativeJob): JobState {
  return {
    id: job.id,
    url: job.url,
    format: job.format,
    quality: job.quality,
    phase: job.phase,
    title: job.title,
    uploader: job.uploader,
    thumbnail: job.thumbnail,
    duration: job.duration ?? undefined,
    progress: job.progress,
    etaSeconds: job.etaSeconds,
    lastLine: job.lastLine,
    lastLineKey: job.lastLineKey ?? undefined,
    lastLineParams: toParams(job.lastLineParams),
    hasStartedOver: job.hasStartedOver,
    result: job.filePath,
    ext: job.ext,
    errorKey: job.error ?? undefined,
    errorParams: toParams(job.errorParams),
    savedTo: job.savedTo ?? undefined,
    saveErrorKey: job.saveError ?? undefined,
    saveErrorParams: toParams(job.saveErrorParams),
    isFromLastRun: job.isFromLastRun,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    groupId: job.groupId,
    groupTitle: job.groupTitle,
    playlistPosition: job.options.position,
    subfolder: job.options.subfolder,
    audioLanguage: job.options.audioLanguage,
    isPrivate: job.options.isPrivate,
    splitChapters: job.options.splitChapters,
    clip: job.options.clip,
    subtitleLanguage: job.options.subtitleLanguage,
    asGif: job.options.asGif,
    isLive: job.isLive,
    recordingSince: job.isLive && job.phase === "downloading" ? job.startedAt : null,
    startAt: job.scheduledAt,
    isLate: job.isLate,
  };
}

// Every report holds all downloads; only those that changed may become new objects, or each card renders again.
let knownStates = new Map<string, { json: string; state: JobState }>();

function toJobStates(jobs: NativeJob[]): JobState[] {
  const nextStates: typeof knownStates = new Map();
  for (const job of jobs) {
    const json = JSON.stringify(job);
    const known = knownStates.get(job.id);
    nextStates.set(job.id, known?.json === json ? known : { json, state: toJobState(job) });
  }
  knownStates = nextStates;
  return Array.from(nextStates.values(), ({ state }) => state);
}

function toSetupState(state: NativeState["setup"]): SetupState {
  return {
    phase: state.phase,
    message: state.message,
    messageParams: toParams(state.messageParams),
  };
}

function toEngineStatus({ version, updatedAt, error, errorParams }: NativeEngineStatus): EngineStatus {
  return { version, updatedAt, errorKey: error ?? undefined, errorParams: toParams(errorParams) };
}

/** Native calls reject with a message that holds a translation key; the ones in `keys` become their text. */
async function withTranslatedErrors<T>(keys: string[], call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (err) {
    const key = keys.find((candidate) => String(err).includes(candidate));
    throw key ? new Error(i18n.t(key)) : err;
  }
}

/** `source` is a path in the app's cache or the content URI of a saved copy. */
function openFile(source: string, ext: MediaExt | null): Promise<void> {
  return withTranslatedErrors(["errors.savedFileGone", "errors.noAppForFile"], Ytdlp.openFile(source, mimeTypeForExt(ext)));
}

type StateListener = Parameters<Downloader["subscribe"]>[0];
// An object per subscription: the same function may subscribe twice.
type Subscriber = { listener: StateListener };

const subscribers = new Set<Subscriber>();
let stopListening: (() => void) | null = null;

/** Converted once for all. Whoever has unsubscribed, also while this runs, is left out. */
function deliver(targets: Iterable<Subscriber>, state: NativeState): void {
  const jobs = toJobStates(state.jobs);
  const setup = toSetupState(state.setup);
  for (const target of [...targets]) {
    if (subscribers.has(target)) target.listener(jobs, setup);
  }
}

function pushCurrentState(targets: Iterable<Subscriber>): void {
  Ytdlp.getState().then((state) => deliver(targets, state));
}

/** The one native and AppState listener behind all subscribers; returns how to remove them. */
function listenToNative(): () => void {
  const events = Ytdlp.addListener("onStateChange", (state) => deliver(subscribers, state));
  // Foreground-service updates land natively even while JS is suspended; re-sync on resume so
  // nothing that happened in the background is missed.
  const appState = AppState.addEventListener("change", (next) => {
    if (next === "active") pushCurrentState(subscribers);
  });
  return () => {
    events.remove();
    appState.remove();
  };
}

let initPromise: Promise<void> | null = null;
let notificationRequested = false;
let lookupCount = 0;

/** Runs until it has worked once per process: unpack Python/ffmpeg and pull the newest yt-dlp. Safe to call repeatedly. */
function ensureInitialized(): Promise<void> {
  initPromise ??= Ytdlp.initialize().catch((error) => {
    // So that the next download, or the button beside the message, tries again.
    initPromise = null;
    throw error;
  });
  return initPromise;
}

/** Asked with the first download rather than at start, once per process. A refusal only hides the notifications. */
function requestNotifications(): void {
  if (notificationRequested) return;
  notificationRequested = true;
  Ytdlp.requestNotificationPermission().catch(() => {});
}

/** What the settings say about a download that no form stands behind. */
async function subscriptionRequest(url: string, format: MediaFormat, quality: string): Promise<NativeRequest> {
  const options = await loadDownloadOptions();
  return {
    url,
    format,
    quality,
    groupId: null,
    groupTitle: null,
    title: null,
    thumbnail: null,
    uploader: null,
    duration: null,
    uploadDate: null,
    playsEverywhere: options.playsEverywhere,
    skipSegments: segmentsToSkip(options),
    nameParts: options.nameParts,
    position: null,
    subfolder: null,
    audioLanguage: null,
    isPrivate: options.isPrivate,
    splitChapters: false,
    clip: null,
    subtitleLanguage: null,
    evenLoudness: options.isLoudnessEven,
    asGif: false,
    isLive: false,
    startAt: null,
  };
}

async function subscriptionList(): Promise<SubscriptionList> {
  return { subscriptions: await Ytdlp.getSubscriptions(), folder: null };
}

/** Runs a change and answers with the list as it is afterwards. */
async function afterChange(change: Promise<void>): Promise<SubscriptionList> {
  await withTranslatedErrors(["errors.cannotFollow", "errors.alreadyFollowed", "errors.invalidUrl", "errors.lookupTimedOut", "errors.noConnection"], change);
  return subscriptionList();
}

export const downloader: Downloader = {
  getSubscriptions: subscriptionList,
  async follow(url, format, quality) {
    requestNotifications();
    await ensureInitialized();
    return afterChange(Ytdlp.follow(await subscriptionRequest(url, format, quality)));
  },
  unfollow: (id) => afterChange(Ytdlp.unfollow(id)),
  changeSubscription: (id, { isPaused, format, quality }) => afterChange(Ytdlp.changeSubscription(id, isPaused ?? null, format ?? null, quality ?? null)),
  async checkSubscription(id) {
    await ensureInitialized();
    return afterChange(Ytdlp.checkSubscription(id));
  },

  subscribe(listener) {
    // Failure here already reaches the UI via the onStateChange event below
    // (native flips setup.phase to "failed" before rethrowing) — swallow it so an init
    // failure never surfaces as React Native's global unhandled-rejection crash overlay.
    ensureInitialized().catch(() => {});

    const subscriber: Subscriber = { listener };
    subscribers.add(subscriber);
    pushCurrentState([subscriber]);
    stopListening ??= listenToNative();

    return () => {
      if (!subscribers.delete(subscriber) || subscribers.size > 0) return;
      stopListening!();
      stopListening = null;
    };
  },

  async enqueue(request: DownloadRequest) {
    requestNotifications();
    // Not awaited: the download is listed at once and waits for this itself.
    ensureInitialized().catch(() => {});
    const options = await loadDownloadOptions();
    return Ytdlp.enqueue({
      url: request.url,
      format: request.format,
      quality: request.quality,
      groupId: request.groupId ?? null,
      groupTitle: request.groupTitle ?? null,
      title: request.title ?? null,
      thumbnail: request.thumbnail ?? null,
      uploader: request.uploader ?? null,
      duration: request.durationSeconds ?? null,
      uploadDate: request.uploadDate ?? null,
      // A GIF plays everywhere as it is.
      playsEverywhere: options.playsEverywhere && !request.asGif,
      // Their times belong to the whole video.
      skipSegments: request.clip ? [] : segmentsToSkip(options),
      nameParts: options.nameParts,
      position: (options.isNumberingPlaylists && request.playlistPosition) || null,
      subfolder: (options.hasPlaylistFolders && (request.groupTitle || (request.splitChapters && request.title))) || request.subfolder || null,
      audioLanguage: request.audioLanguage ?? null,
      isPrivate: request.isPrivate || options.isPrivate,
      splitChapters: request.splitChapters ?? false,
      clip: request.clip ?? null,
      subtitleLanguage: request.subtitleLanguage ?? null,
      evenLoudness: options.isLoudnessEven,
      asGif: request.asGif ?? false,
      isLive: request.isLive ?? false,
      startAt: request.startAt ?? null,
    });
  },

  async getVideoInfo(url: string, signal?: AbortSignal) {
    const requestId = `preview-${++lookupCount}`;
    // Ends yt-dlp as well, which would otherwise slow down whatever comes next.
    signal?.addEventListener("abort", () => void Ytdlp.cancelLookup(requestId).catch(() => {}));
    await ensureInitialized();
    // React Native's signals have no throwIfAborted().
    if (signal?.aborted) throw new Error("aborted");
    const { formats, ...info } = await withTranslatedErrors(["errors.noConnection"], Ytdlp.getVideoInfo(url, requestId));
    return { ...info, formats: formats ? (JSON.parse(formats) as SourceFormat[]) : undefined };
  },

  async getPlaylistInfo(url: string, start: number) {
    await ensureInitialized();
    return withTranslatedErrors(["errors.lookupTimedOut"], Ytdlp.getPlaylistInfo(url, start));
  },

  async search(site: SearchSite, query: string) {
    await ensureInitialized();
    return withTranslatedErrors(["errors.lookupTimedOut"], Ytdlp.search(site, query));
  },

  async retrySetup() {
    // The outcome reaches the UI through the state events, as with the first try.
    await ensureInitialized().catch(() => {});
  },

  cancel(id: string) {
    // Fire-and-forget — the resulting state change (or its absence, on failure) reaches the UI via
    // the onStateChange event above regardless.
    Ytdlp.cancel(id).catch(() => {});
  },

  pause: (id: string) => Ytdlp.pause(id),
  resume: (id: string) => Ytdlp.resume(id),
  schedule: (id: string, startAt: number | null) => Ytdlp.schedule(id, startAt),
  moveToFront: (id: string) => Ytdlp.moveToFront(id),
  allowMobileData: (id: string) => Ytdlp.allowMobileData(id),
  getWifiOnly: () => Ytdlp.getWifiOnly(),
  setWifiOnly: (isOn: boolean) => Ytdlp.setWifiOnly(isOn),
  getKeepDays: () => Ytdlp.getKeepDays(),
  setKeepDays: (days: number) => Ytdlp.setKeepDays(days),

  removeJob(id: string) {
    // Same fire-and-forget reasoning as cancel() above.
    Ytdlp.removeIfFinished(id).catch(() => {});
  },

  async getDebugLogFileUri() {
    const path = await Ytdlp.getDebugLogFile();
    return toFileUri(path);
  },

  async saveDebugLog() {
    await Ytdlp.saveToDownloads(await Ytdlp.getDebugLogFile(), REPORT_FILENAME, "text/plain", null);
  },

  getLanguageName: (tag: string) => Ytdlp.getLanguageName(tag, i18n.language),

  getStorage: () => Ytdlp.getStorage(),

  async getEngineStatus() {
    return toEngineStatus(await Ytdlp.getEngineStatus());
  },

  async updateEngine() {
    await ensureInitialized();
    return toEngineStatus(await withTranslatedErrors(["errors.engineBusy"], Ytdlp.updateEngine()));
  },

  async saveToDownloads(job: JobState, filenameOverride?: string) {
    if (!job.result) return;
    // The native side already renamed the file to a sanitized "<video title>.<ext>" — reuse that
    // instead of re-deriving a filename here, unless the user typed their own name first. split()
    // on a non-empty string (guaranteed by the guard above) always yields at least one element, so
    // pop() can never be undefined.
    const autoFilename = job.result.split(/[\\/]/).pop()!;
    const filename = filenameOverride
      ? `${sanitizeFilename(filenameOverride)}.${autoFilename.split(".").pop()}`
      : autoFilename;
    await Ytdlp.saveJob(job.id, filename);
  },

  async saveAll(jobs: JobState[]) {
    // One after the other, and a failure stands in its job.
    for (const job of jobs.filter(({ savedTo }) => !savedTo)) await Ytdlp.saveJob(job.id, null).catch(() => {});
  },

  openFile: (job: JobState) => openFile(job.result!, job.ext),

  openSavedFile: openFile,

  getLinkCopiedAt: () => Ytdlp.getLinkCopiedAt(),

  getParallelDownloads: () => Ytdlp.getParallelDownloads(),

  setParallelDownloads: (count: number) => Ytdlp.setParallelDownloads(count),

  // Both only for a finished job, which always has a file.
  readTags: (job: JobState) => Ytdlp.readTags(job.result!),

  writeTags: (job: JobState, { title, artist, album }) => Ytdlp.writeTags(job.result!, title, artist, album),

  async saveSubtitles({ url, title }, language) {
    await ensureInitialized();
    await withTranslatedErrors(["errors.subtitlesFailed", "errors.lookupTimedOut"], Ytdlp.saveSubtitles(url, language, sanitizeFilename(displayTitle(title) ?? "subtitles")));
  },

  async saveThumbnail({ thumbnail, title }) {
    await Ytdlp.saveThumbnail(thumbnail, sanitizeFilename(displayTitle(title) ?? "thumbnail"));
  },

  getAutoSave: () => Ytdlp.getAutoSave(),
  setAutoSave: (isOn: boolean) => Ytdlp.setAutoSave(isOn),
  pickDownloadsFolder: () => Ytdlp.pickDownloadsFolder(),
  getDownloadsFolderName: () => Ytdlp.getDownloadsFolderName(),
  resetDownloadsFolder: () => Ytdlp.resetDownloadsFolder(),
  importCookies: (cookiesText: string) => Ytdlp.importCookies(cookiesText),

  async getCookiesStatus() {
    const sites = await Ytdlp.getCookieSites();
    return { present: sites.length > 0, sites, updatedAt: null };
  },

  clearCookies: (site) => Ytdlp.clearCookies(site ?? null),
};
