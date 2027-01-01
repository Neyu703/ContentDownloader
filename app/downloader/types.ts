import type { ClipRange, JobPhase, PlaylistEntry, PlaylistInfo, SetupPhase, Subscription, SubscriptionChange } from "../shared-types";

export type { ClipRange, JobPhase, PlaylistEntry, PlaylistInfo, SetupPhase, Subscription, SubscriptionChange };

export interface SubscriptionList {
  subscriptions: Subscription[];
  /** Where the server keeps what they download; null in the app, which saves to the downloads folder. */
  folder: string | null;
}

export type MediaFormat = "audio" | "video";

export type MediaExt = "mp3" | "m4a" | "opus" | "flac" | "mp4" | "gif";

/** One stream of the source under yt-dlp's own names. */
export interface SourceFormat {
  ext?: string | null;
  vcodec?: string | null;
  acodec?: string | null;
  width?: number | null;
  height?: number | null;
  filesize?: number | null;
  filesize_approx?: number | null;
  /** Bitrate in kbps. */
  tbr?: number | null;
  /** Of the sound, as a language tag. */
  language?: string | null;
  /** The higher, the more this is the language to take unasked; the original has the highest. */
  language_preference?: number | null;
}

export interface VideoInfo {
  title: string;
  duration: number;
  thumbnail: string | null;
  uploader: string | null;
  /** YYYYMMDD. */
  uploadDate?: string | null;
  /** What the source offers, worst first, see lib/mediaPlan.ts. */
  formats?: SourceFormat[];
  /** Servers before 1.22 don't say. */
  chapterCount?: number;
  /** Is being broadcast right now. Servers before 1.27 don't say. */
  isLive?: boolean;
  /** Language tags of the subtitles someone has written. Servers before 1.25 don't say. */
  subtitles?: string[];
  /** The same for generated ones, translations included. */
  automaticCaptions?: string[];
  /** What is spoken, as far as the source says so. */
  language?: string | null;
}

/** What a music player sorts by; an empty text stands for a missing one. */
export interface AudioTags {
  title: string;
  artist: string;
  album: string;
}

/** Partial video metadata used to patch a job that was already started before the full preview arrived. */
export type PreviewPatch = {
  title?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
  uploader?: string | null;
  uploadDate?: string | null;
};

export interface JobState {
  id: string;
  url: string;
  format: MediaFormat;
  quality: string;
  phase: JobPhase;
  title: string | null;
  /** Channel or account name, where the source names one. */
  uploader?: string | null;
  /** Web only — carried over from the preview fetched before submit; native jobs never set this. */
  duration?: number | null;
  progress: number | null;
  downloadedMB?: number;
  totalMB?: number;
  speedMBs?: number;
  etaSeconds: number | null;
  /** Native only — the raw last yt-dlp output line, genuinely untranslated diagnostic text. */
  lastLine: string;
  /** Translatable status message (e.g. a retry notice), rendered via `translate(lastLineKey, lastLineParams)`. */
  lastLineKey?: string;
  lastLineParams?: Record<string, string | number>;
  /** Carried over from the preview or the playlist; a native job replaces it with what it finds itself. */
  thumbnail?: string | null;
  /** Local file path (native) or download URL (web) once phase is "done". */
  result: string | null;
  ext: MediaExt | null;
  errorKey?: string;
  errorParams?: Record<string, string | number>;
  /** The source could not go on where the download had stopped, so it loads everything again. */
  hasStartedOver?: boolean;
  /** Web only: the place in the list, native reports its jobs in order. */
  position?: number;
  /** Set once the file was saved: the folder's name, or null for the default place. Native also names the copy. */
  savedTo?: { folder: string | null; uri?: string };
  /** Why saving it failed; the file itself is still there. */
  saveErrorKey?: string;
  saveErrorParams?: Record<string, string | number>;
  /** Had already ended when the app started; taken over from the last run. */
  isFromLastRun?: boolean;
  createdAt: number;
  updatedAt: number;
  /** Set when this job was started as part of a playlist download; jobs share one groupId/groupTitle. */
  groupId?: string | null;
  groupTitle?: string | null;
  /** What goes in front of the file name, such as "03"; only set while playlists are numbered. */
  playlistPosition?: string | null;
  /** Native only: the folder inside the chosen one that the file is saved into. */
  subfolder?: string | null;
  /** The chosen language of the sound, unless it is the original. */
  audioLanguage?: string | null;
  /** Stays out of the history, and notifications do not name it. */
  isPrivate?: boolean;
  /** Is or was to become one file per chapter; together with a group it is one of them, see lib/tracks.ts. */
  splitChapters?: boolean;
  /** Only this part of it. */
  clip?: ClipRange | null;
  /** Language tag of the subtitles inside the video. */
  subtitleLanguage?: string | null;
  /** Is a live stream. Only Android says so. */
  isLive?: boolean;
  /** When the recording of a live stream began (ms epoch), for as long as it runs. */
  recordingSince?: number | null;
  /** Ends up as a GIF instead of a video. */
  asGif?: boolean;
  /** When it starts or was to start (ms epoch), if it was scheduled. */
  startAt?: number | null;
  /** It began well after that time. */
  isLate?: boolean;
}

export interface DownloadRequest {
  url: string;
  format: MediaFormat;
  quality: string;
  /** Already known from the preview or the playlist, so that JobCard shows it instead of the raw URL. Native only takes title and thumbnail. */
  title?: string | null;
  durationSeconds?: number | null;
  thumbnail?: string | null;
  uploader?: string | null;
  /** YYYYMMDD. */
  uploadDate?: string | null;
  /** Set when this request is one entry of a playlist download; jobs share one groupId/groupTitle. */
  groupId?: string | null;
  groupTitle?: string | null;
  /** The entry's place in its playlist, padded so that names sort in order. */
  playlistPosition?: string | null;
  /** A language tag, null for the original. */
  audioLanguage?: string | null;
  /** Keeps a download private that was started as such, whatever the switch says by now. */
  isPrivate?: boolean;
  /** Makes one file per chapter; they take the place of the download as a group of finished ones. */
  splitChapters?: boolean;
  /** Only this part of it. */
  clip?: ClipRange | null;
  /** Language tag of the subtitles inside the video. */
  subtitleLanguage?: string | null;
  /** A live stream, which is recorded until pause() ends it. */
  isLive?: boolean;
  /** Turns the video into a GIF; only for a part of at most MAX_GIF_SECONDS, see lib/clip.ts. */
  asGif?: boolean;
  /** Waits until then (ms epoch). */
  startAt?: number | null;
  /** Native only: the folder inside the chosen one to save into, unless the settings give a playlist its own. */
  subfolder?: string | null;
}

/**
 * What a browser may do with the server: everything ("local"), everything but opening it for others
 * ("unmanaged", when it already listens for other computers), downloads only ("paired"), or nothing yet.
 */
export type ServerAccess = "local" | "unmanaged" | "paired" | "pairingRequired";

/** The access for other devices in the home network; mirrors server/wifi/access.ts. */
export interface WifiStatus {
  isOn: boolean;
  hasWebApp: boolean;
  /** Addresses to open on the other device, the likeliest first. */
  urls: string[];
  code: string;
  /** SVG source. */
  qrCode: string | null;
  devices: { id: string; name: string; pairedAt: string; lastSeenAt: string }[];
}

export type ServerKeyResult = "accepted" | "rejected" | "unreachable";

export interface SetupState {
  phase: SetupPhase;
  /** Translation key (native) or empty string (web, which has no setup phase). Render via `translate(message, messageParams)`. */
  message: string;
  messageParams?: Record<string, string | number>;
}

/** What the downloads take up where they are loaded to, without files that were saved somewhere else. */
export interface StorageStatus {
  usedMB: number;
  freeMB: number;
}

/** How many downloads may run at the same time; mirrored by MAX_PARALLEL in server/downloadQueue.ts and by ParallelPreference.kt. */
export const PARALLEL_CHOICES = [1, 2, 3, 4] as const;

/** The yt-dlp that does the downloading. */
export interface EngineStatus {
  version: string | null;
  /** When an update last worked, null if that is not known. */
  updatedAt: number | null;
  /** Of the server, which looks for them on its computer; the app brings its own. Servers before 1.28 don't say. */
  hasFfmpeg?: boolean | null;
  /** Without it YouTube often refuses a download. */
  hasYoutubeToken?: boolean;
  /** The server came with the Windows setup, and this is its computer. Servers before 1.30 don't say. */
  isInstalled?: boolean;
  /** Why the last update failed, unless it worked; the version from before goes on working. */
  errorKey?: string;
  errorParams?: Record<string, string | number>;
}

/** The stored logins. */
export interface CookiesStatus {
  present: boolean;
  /** When they were last changed; native never says. */
  updatedAt: string | null;
  /** What there is a login for, such as "youtube.com". Servers before 1.31 don't say. */
  sites?: string[];
}

export interface ThumbnailSource {
  /** The media page. */
  url: string;
  thumbnail: string;
  title: string | null;
}

/** The sites that can be searched. */
export const SEARCH_SITES = ["youtube", "soundcloud"] as const;
export type SearchSite = (typeof SEARCH_SITES)[number];

export interface Downloader {
  /** Current jobs plus setup state; fires once immediately and on every change. */
  subscribe(listener: (jobs: JobState[], setup: SetupState) => void): () => void;
  enqueue(request: DownloadRequest): Promise<string>;
  cancel(id: string): void;
  /** Stops a download but keeps what it has loaded; of a live stream that is the finished file. No-op while it is being converted. Rejects if the server can't do it. */
  pause(id: string): Promise<void>;
  /** Lines a paused download up again. */
  resume(id: string): Promise<void>;
  /** Moves the start of a scheduled download, or starts it now with null. Rejects if the server can't do it. */
  schedule(id: string, startAt: number | null): Promise<void>;
  /** Makes a waiting download the next one to start. */
  moveToFront(id: string): Promise<void>;
  /** Dismisses a single finished (done/error/cancelled) job, e.g. right before retrying it. No-op for an active job. */
  removeJob(id: string): void;
  /**
   * Native only — writes a rolling log of phase transitions and full stack traces to a cache
   * file for bug reports and returns its file:// URI.
   */
  getDebugLogFileUri?(): Promise<string>;
  /** Native only: saves that log like a finished file. */
  saveDebugLog?(): Promise<void>;
  /** Web only: what the server has logged about a download; rejects once that is gone. */
  getReport?(id: string): Promise<string>;
  getStorage(): Promise<StorageStatus>;
  /** What the language with this tag is called in the app's language. */
  getLanguageName(tag: string): string;
  getEngineStatus(): Promise<EngineStatus>;
  /** Gets the newest yt-dlp now; the status says whether that worked. Rejects if it can't be tried. */
  updateEngine(): Promise<EngineStatus>;
  /**
   * Native only — copies a finished job's file into the device's public Downloads folder (or the
   * folder picked via pickDownloadsFolder(), if any). `filenameOverride`, when given, replaces the
   * auto-picked title as the saved file's base name (still passed through sanitizeFilename()).
   */
  saveToDownloads?(job: JobState, filenameOverride?: string): Promise<void>;
  /** Saves those of the finished downloads that are not saved yet. Each job says what became of it. */
  saveAll(jobs: JobState[]): Promise<void>;
  /** Web only: the same as one ZIP file. Rejects if none of the files is there any more. */
  saveAsZip?(jobs: JobState[], title: string): Promise<void>;
  /** Plays or shows a finished file, natively in the app the user has for it. */
  openFile(job: JobState): Promise<void>;
  /** Native only: the same for a saved copy, whose download may be long gone. */
  openSavedFile?(uri: string, ext: MediaExt | null): Promise<void>;
  /** Native only: when a text with a link was copied (ms epoch), null without one. */
  getLinkCopiedAt?(): Promise<number | null>;
  /** How many downloads run at the same time; rejects with a server that always runs two. */
  getParallelDownloads(): Promise<number>;
  setParallelDownloads(count: number): Promise<void>;
  /** Native only: whether downloads wait for a connection that is not metered. */
  getWifiOnly?(): Promise<boolean>;
  setWifiOnly?(isOn: boolean): Promise<void>;
  /** Native only: loads a download that waits for Wi-Fi right away. */
  allowMobileData?(id: string): Promise<void>;
  /** Native only: after how many days ended downloads are removed on their own, 0 for never. A server always does so after some hours. */
  getKeepDays?(): Promise<number>;
  setKeepDays?(days: number): Promise<void>;
  /** What is written in a finished audio file. */
  readTags(job: JobState): Promise<AudioTags>;
  /** Replaces that in the file of the download; copies that were already saved stay as they are. */
  writeTags(job: JobState, tags: AudioTags): Promise<void>;
  /** Native only — opens Android's folder picker; returns the picked folder's display name, or null if the user cancelled. */
  pickDownloadsFolder?(): Promise<string | null>;
  /** Native only — the currently picked folder's display name, or null when using the default public Downloads folder. */
  getDownloadsFolderName?(): Promise<string | null>;
  /** Native only — resets saveToDownloads() back to the default public Downloads folder. */
  resetDownloadsFolder?(): Promise<void>;
  /** Whether finished files are saved without a tap. */
  getAutoSave(): Promise<boolean>;
  setAutoSave(isOn: boolean): Promise<void>;
  /** Web only — the key saved for a server that asks for one, "" without one. */
  getServerKey?(): Promise<string>;
  /** Web only — saves the key ("" removes it) and reports what the server says to it. */
  setServerKey?(key: string): Promise<ServerKeyResult>;
  /** Web only — null while the server doesn't answer. */
  getServerAccess?(): Promise<ServerAccess | null>;
  /** Web only — makes this browser known to a server in the home network; rejects for a wrong code. */
  pairDevice?(code: string): Promise<void>;
  /** Web only, like the next two for the computer the server runs on. */
  getWifiStatus?(): Promise<WifiStatus>;
  setWifiAccess?(isOn: boolean): Promise<WifiStatus>;
  removeWifiDevice?(id: string): Promise<WifiStatus>;
  /** GitHub Pages build only — whether the Reaper server on this computer answers. */
  checkServer?(): Promise<boolean>;
  /**
   * Web only — whether a finished job's file can still be downloaded. Resolves to false (and turns
   * the job into an error) once the server no longer has it; rejects if the server can't be asked.
   */
  checkResult?(job: JobState): Promise<boolean>;
  /** Native only: prepares yt-dlp again after that has failed; the outcome arrives as setup state. */
  retrySetup?(): Promise<void>;
  /** Looks up title, channel, length and picture for a preview. Aborting `signal` stops the lookup. */
  getVideoInfo?(url: string, signal?: AbortSignal): Promise<VideoInfo>;
  /** Saves only the preview picture of a video, named after it. */
  saveThumbnail(video: ThumbnailSource): Promise<void>;
  /** Saves the subtitles in this language as an SRT file, named after the video. */
  saveSubtitles(video: Pick<ThumbnailSource, "url" | "title">, language: string): Promise<void>;
  /** Web only — patches title/duration/thumbnail onto a job that was already started before the preview info arrived. */
  updateJobPreview?(id: string, info: PreviewPatch): void;
  /**
   * Lists one page of a playlist's entries (1-indexed start) without downloading anything.
   * Implemented on both platforms.
   */
  getPlaylistInfo(url: string, start: number): Promise<PlaylistInfo>;
  /** The followed channels and playlists. Like the next four, rejects with a server that can't follow any. */
  getSubscriptions(): Promise<SubscriptionList>;
  /** Downloads what appears in the list behind a link from now on. */
  follow(url: string, format: MediaFormat, quality: string): Promise<SubscriptionList>;
  unfollow(id: string): Promise<SubscriptionList>;
  changeSubscription(id: string, change: SubscriptionChange): Promise<SubscriptionList>;
  /** Looks for new videos now. */
  checkSubscription(id: string): Promise<SubscriptionList>;
  /** Web only: takes the downloads that the server has started on its own into the list. */
  syncSubscriptions?(): Promise<void>;
  /** The videos or tracks a site finds for a text, the best match first. */
  search(site: SearchSite, query: string): Promise<PlaylistEntry[]>;
  /** Stores a Netscape-format cookies.txt, read by every subsequent yt-dlp invocation. Logins for sites it does not name stay. */
  importCookies(cookiesText: string): Promise<void>;
  getCookiesStatus(): Promise<CookiesStatus>;
  /** Removes the login for one site, or all of them. */
  clearCookies(site?: string): Promise<void>;
}
