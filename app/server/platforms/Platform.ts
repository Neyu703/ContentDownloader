import type { Track } from "../mediaFile.js";
import type { ProgressUpdate } from "../progress.js";

export type MediaFormat = "audio" | "video";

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
  language_preference?: number | null;
}

/** In seconds from the start. */
export interface ClipRange {
  start: number;
  end: number;
}

/** Wishes that go beyond format and quality. */
export interface DownloadOptions {
  /** H.264 and AAC, converted only if the source has neither. */
  playsEverywhere: boolean;
  /** SponsorBlock's names of the kinds of segments to cut out, only heeded by YouTube. */
  skipSegments: string[];
  /** Written into the tags of an audio file, for an entry of a playlist. */
  trackNumber?: number;
  /** Language tag of the sound; without it, or if there is none in it, yt-dlp takes the original. */
  audioLanguage?: string;
  /** Makes one file per chapter. */
  splitChapters?: boolean;
  /** Only this part, in seconds. */
  clip?: ClipRange;
  /** Language tag of the subtitles to put into a video. */
  subtitleLanguage?: string;
  /** Brings an audio file to the same loudness as all others. */
  evenLoudness?: boolean;
  /** Turns the finished video into a GIF. */
  asGif?: boolean;
}

export const STANDARD_OPTIONS: DownloadOptions = { playsEverywhere: false, skipSegments: [] };

export interface VideoInfo {
  title: string;
  duration: number;
  thumbnail: string | null;
  uploader: string | null;
  /** yt-dlp's upload_date (YYYYMMDD), kept for the download log's INFO section. */
  uploadDate: string | null;
  /** What the source offers, worst first; left out where it names nothing. Reduced by the app, see lib/mediaPlan.ts. */
  formats?: SourceFormat[];
  chapterCount?: number;
  /** Is being broadcast right now, so it has no length and is recorded until someone stops it. */
  isLive?: boolean;
  /** Language tags of the subtitles someone has written. */
  subtitles?: string[];
  /** The same for generated ones, translations included. */
  automaticCaptions?: string[];
  /** What is spoken, as far as the source says so. */
  language?: string | null;
  /** yt-dlp's own video id, kept for the download log's INFO section and as a last-resort title fallback. */
  videoId: string | null;
}

export interface ConvertResult {
  id: string;
  title: string;
  ext: "mp3" | "m4a" | "opus" | "flac" | "mp4" | "gif";
  uploader: string | null;
  uploadDate: string | null;
  /** The shorter side of the finished video. */
  resolution: number | null;
  /** Set if the download was split; they take the place of the one file. */
  tracks?: Track[];
}

export interface PlaylistEntry {
  id: string;
  url: string;
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader: string | null;
  /** Announced, running or only for paying members, so there is nothing to download yet. */
  isPending?: true;
}

export interface PlaylistInfo {
  title: string;
  entries: PlaylistEntry[];
  /** Total number of videos in the playlist, so the UI knows whether more pages remain. */
  totalCount: number | null;
  /** The link leads to one video, not to a list. */
  isSingle?: true;
}

export interface UserFacingError {
  key: string;
  params?: Record<string, string | number>;
}

/**
 * One supported content source (YouTube, TikTok, ...). Every method here mirrors a function that
 * used to live in youtube.ts/validate.ts/utils.ts as a free function taking a URL — moved onto an
 * instance so each platform can override only what actually differs (see BasePlatform).
 */
export interface Platform {
  readonly id: string;
  /** Throws if this URL isn't actually usable by this platform. */
  checkAvailability(): void;
  fetchInfo(): Promise<VideoInfo>;
  /** Like fetchInfo(), but shares and remembers the result per URL for a while. */
  lookUpInfo(): Promise<VideoInfo>;
  buildFormatArgs(format: MediaFormat, quality: string, options?: DownloadOptions): string[];
  /**
   * Aborting `signal` stops the download and removes its files, except with a DownloadPausedError: then they
   * stay, and a call with the same `id` goes on from there.
   */
  download(
    format: MediaFormat,
    quality: string,
    onProgress: (update: ProgressUpdate) => void,
    signal?: AbortSignal,
    id?: string,
    options?: DownloadOptions
  ): Promise<ConvertResult>;
  /** The subtitles in this language as the text of an SRT file, or null if there are none. */
  fetchSubtitles(language: string): Promise<string | null>;
  /** Whether a failed download attempt is worth retrying, or is a known-permanent failure. */
  isRetryableError(err: unknown): boolean;
  describeError(err: unknown): UserFacingError;
}

/** A platform that can also list a playlist's entries — not every platform has this concept. */
export interface PlaylistCapablePlatform extends Platform {
  fetchPlaylistInfo(start?: number, count?: number): Promise<PlaylistInfo>;
  /** Thumbnail to use for a playlist entry that yt-dlp didn't return one for, or null if there is none. */
  defaultThumbnail(entryId: string): string | null;
  /** Title of a playlist entry that yt-dlp didn't return one for, such as a private video. */
  defaultTitle(entryId: string, entryUrl: string): string;
}

export function isPlaylistCapable(platform: Platform): platform is PlaylistCapablePlatform {
  return "fetchPlaylistInfo" in platform;
}
