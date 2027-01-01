/* istanbul ignore file -- babel-plugin-istanbul produces an empty statementMap for this file
   (confirmed via coverage-final.json: 0 statements found) even though the module executes
   correctly and index.test.ts's contract test passes — a tooling quirk on this near-all-types
   file (its only runtime line is the default export below), not an actual untested line. */
import { NativeModule, requireNativeModule } from "expo-modules-core";
import type { JobPhase, PlaylistEntry, PlaylistInfo, SetupPhase, Subscription } from "../../shared-types";
import type { AudioTags, StorageStatus, VideoInfo } from "../../downloader/types";

export interface NativeSetupState {
  phase: SetupPhase;
  /** A translation key (see app/i18n), not display text. */
  message: string;
  messageParams: Record<string, unknown> | null;
  ytdlpVersion: string | null;
}

export interface NativeJob {
  id: string;
  url: string;
  format: "audio" | "video";
  quality: string;
  groupId: string | null;
  groupTitle: string | null;
  phase: JobPhase;
  title: string | null;
  thumbnail: string | null;
  uploader: string | null;
  /** Length in seconds. */
  duration: number | null;
  progress: number | null;
  etaSeconds: number | null;
  /** Raw last yt-dlp output line — untranslated diagnostic text. */
  lastLine: string;
  /** Translation key for a higher-level status (e.g. a retry notice), overriding `lastLine` while set. */
  lastLineKey: string | null;
  lastLineParams: Record<string, unknown> | null;
  /** The source could not go on where the download had stopped, so it loads everything again. */
  hasStartedOver: boolean;
  filePath: string | null;
  ext: "mp3" | "m4a" | "opus" | "flac" | "mp4" | "gif" | null;
  /** A translation key (e.g. "errors.signInRequired"), not display text, once set. */
  error: string | null;
  errorParams: Record<string, unknown> | null;
  /** Set once the file was saved; `folder` is null for the public Downloads folder. `uri` is missing in ones saved before 1.23. */
  savedTo: { folder: string | null; uri?: string } | null;
  /** Why saving it failed, as a translation key. */
  saveError: string | null;
  saveErrorParams: Record<string, unknown> | null;
  /** Had already ended when the app was started. */
  isFromLastRun: boolean;
  /** When it starts or was to start (ms epoch), if it was scheduled. */
  scheduledAt: number | null;
  /** It began well after that time. */
  isLate: boolean;
  /** The ones of the request that matter after the download too. */
  isLive: boolean;
  options: Pick<NativeRequest, "position" | "subfolder" | "audioLanguage" | "isPrivate" | "splitChapters" | "clip" | "subtitleLanguage" | "asGif">;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  updatedAt: number;
}

export interface NativeRequest {
  url: string;
  format: "audio" | "video";
  quality: string;
  groupId: string | null;
  groupTitle: string | null;
  /** Known from a playlist or a preview. With title and channel the download does not look them up again. */
  title: string | null;
  thumbnail: string | null;
  uploader: string | null;
  duration: number | null;
  /** YYYYMMDD. */
  uploadDate: string | null;
  playsEverywhere: boolean;
  /** SponsorBlock's names, only heeded for YouTube. */
  skipSegments: string[];
  /** What the file is named after, see downloader/downloadOptions.ts. */
  nameParts: string[];
  /** Goes in front of the file name and, as a number, into the tags of an audio file, such as "03". */
  position: string | null;
  /** Folder inside the chosen one that the file is saved into. */
  subfolder: string | null;
  /** Language tag of the sound, null for the original. */
  audioLanguage: string | null;
  /** Notifications do not name it. */
  isPrivate: boolean;
  /** Makes one file per chapter. */
  splitChapters: boolean;
  /** Only this part, in seconds. */
  clip: { start: number; end: number } | null;
  /** Language tag of the subtitles to put into a video. */
  subtitleLanguage: string | null;
  /** Brings an audio file to the same loudness as all others. */
  evenLoudness: boolean;
  /** Turns the finished video into a GIF. */
  asGif: boolean;
  /** A live stream, as far as the preview says so. */
  isLive: boolean;
  /** Waits until then (ms epoch). */
  startAt: number | null;
}

/** `formats` is the JSON of a list of SourceFormat, or null if the source names none. */
export type NativeVideoInfo = Omit<VideoInfo, "formats"> & { formats: string | null };

export interface NativeEngineStatus {
  version: string | null;
  updatedAt: number | null;
  /** Translation key of why the last update failed. */
  error: string | null;
  errorParams: Record<string, unknown> | null;
}

export interface NativeState {
  setup: NativeSetupState;
  jobs: NativeJob[];
}

type YtdlpEvents = {
  onStateChange: (state: NativeState) => void;
};

declare class NativeYtdlp extends NativeModule<YtdlpEvents> {
  initialize(): Promise<void>;
  getState(): Promise<NativeState>;
  enqueue(request: NativeRequest): Promise<string>;
  /** `requestId` names the lookup for cancelLookup(), which makes it fail. */
  getVideoInfo(url: string, requestId: string): Promise<NativeVideoInfo>;
  cancelLookup(requestId: string): Promise<void>;
  getPlaylistInfo(url: string, start: number): Promise<PlaylistInfo>;
  search(site: string, query: string): Promise<PlaylistEntry[]>;
  getSubscriptions(): Promise<Subscription[]>;
  /** Follows the list behind the link of the request; its other settings apply to every download of it. */
  follow(request: NativeRequest): Promise<void>;
  unfollow(id: string): Promise<void>;
  changeSubscription(id: string, isPaused: boolean | null, format: string | null, quality: string | null): Promise<void>;
  /** Looks for new videos now. */
  checkSubscription(id: string): Promise<void>;
  /** Returns the address of the copy in Downloads or in the chosen folder. */
  saveSubtitles(url: string, language: string, baseName: string): Promise<string>;
  cancel(id: string): Promise<void>;
  /** Stops a download but keeps what it has loaded. No-op while it is being converted. */
  pause(id: string): Promise<void>;
  resume(id: string): Promise<void>;
  /** Moves the start of a scheduled download, or starts it now with null. */
  schedule(id: string, startAt: number | null): Promise<void>;
  /** Makes a waiting download the next one to start. */
  moveToFront(id: string): Promise<void>;
  /** Dismisses a single finished (done/error/cancelled) job. No-op for an active job. */
  removeIfFinished(id: string): Promise<void>;
  /** What is written in an audio file. */
  readTags(filePath: string): Promise<AudioTags>;
  writeTags(filePath: string, title: string, artist: string, album: string): Promise<void>;
  getStorage(): Promise<StorageStatus>;
  /** What the language with this tag is called in the language `locale`. */
  getLanguageName(tag: string, locale: string): string;
  getEngineStatus(): Promise<NativeEngineStatus>;
  /** Rejects with "errors.engineBusy" while downloads are running. */
  updateEngine(): Promise<NativeEngineStatus>;
  /** Writes the current log to a cache file and returns its absolute (non-URI) path. */
  getDebugLogFile(): Promise<string>;
  requestNotificationPermission(): Promise<boolean>;
  /** Copies a cache file into the public Downloads collection (or the picked folder, if any); returns the resulting content URI. */
  saveToDownloads(filePath: string, filename: string, mimeType: string, subfolder: string | null): Promise<string>;
  /** Saves a finished download like that, under `filename` if given. Its job says where to, or why not. */
  saveJob(id: string, filename: string | null): Promise<void>;
  /** Opens a file in another app: a path in the app's cache, or the content URI of a saved copy. */
  openFile(source: string, mimeType: string): Promise<void>;
  /** When a text with a link was copied (ms epoch), null without one. Does not count as reading the clipboard. */
  getLinkCopiedAt(): Promise<number | null>;
  /** Downloads a picture and saves it like saveToDownloads(), named `baseName` plus the matching extension. */
  saveThumbnail(imageUrl: string, baseName: string): Promise<string>;
  /** Whether finished files are saved like saveToDownloads() without a tap. */
  getAutoSave(): Promise<boolean>;
  setAutoSave(isOn: boolean): Promise<void>;
  getWifiOnly(): Promise<boolean>;
  setWifiOnly(isOn: boolean): Promise<void>;
  allowMobileData(id: string): Promise<void>;
  /** 0 keeps everything. */
  getKeepDays(): Promise<number>;
  setKeepDays(days: number): Promise<void>;
  /** How many downloads run at the same time, 1 to 4. */
  getParallelDownloads(): Promise<number>;
  setParallelDownloads(count: number): Promise<void>;
  /** Opens the Storage Access Framework folder picker; returns the picked folder's display name, or null if cancelled. */
  pickDownloadsFolder(): Promise<string | null>;
  /** The currently picked folder's display name, or null when using the default public Downloads folder. */
  getDownloadsFolderName(): Promise<string | null>;
  /** Resets saveToDownloads() back to the default public Downloads folder. */
  resetDownloadsFolder(): Promise<void>;
  /** Stores a Netscape-format cookies.txt, read by every yt-dlp invocation once present. Logins for sites it does not name stay. */
  importCookies(cookiesText: string): Promise<void>;
  /** What there is a login for, such as "youtube.com". */
  getCookieSites(): Promise<string[]>;
  /** Removes the login for one site, or all of them with null. */
  clearCookies(site: string | null): Promise<void>;
  /** The id of the icon the launcher shows, see app/appIcons. */
  getAppIcon(): Promise<string>;
  setAppIcon(id: string): Promise<void>;
}

export default requireNativeModule<NativeYtdlp>("Ytdlp");
