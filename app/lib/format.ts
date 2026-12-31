import type { TFunction } from "i18next";
import type { JobPhase, MediaExt, MediaFormat, PlaylistInfo, SetupPhase } from "../downloader/types";
import { detectPlatformId } from "./platformDetection";

// A playlist link always carries a "list=" query param, whether it's a standalone playlist URL or
// a single video that happens to be playing within one.
export const PLAYLIST_URL_PATTERN = /[?&]list=/;

// The numbers are MP3 bitrates in kbps, the names are codecs that are kept at their best quality.
export const AUDIO_QUALITIES = ["128", "192", "320", "m4a", "opus", "flac"] as const;
export const VIDEO_QUALITIES = ["360", "480", "720", "1080", "best"] as const;

/** The translation key of every quality, in the order in which they are offered. */
export const QUALITY_LABEL_KEYS: Record<MediaFormat, Record<string, string>> = {
  audio: {
    "128": "home.audioQuality128",
    "192": "home.audioQuality192",
    "320": "home.audioQuality320",
    m4a: "home.audioQualityM4a",
    opus: "home.audioQualityOpus",
    flac: "home.audioQualityFlac",
  },
  video: {
    "360": "home.videoQuality360",
    "480": "home.videoQuality480",
    "720": "home.videoQuality720",
    "1080": "home.videoQuality1080",
    best: "home.videoQualityBest",
  },
};

/** Splits multi-line pasted input (batch-queue) into individual trimmed, non-empty URL candidates. */
export function parseUrlLines(input: string): string[] {
  return input
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * The links in pasted or dropped text, one per line, or "" if there is none. Lines starting with
 * "#" are comments of the `text/uri-list` format.
 */
export function extractLinks(text: string): string {
  return parseUrlLines(text)
    .filter((line) => !line.startsWith("#") && (/^https?:\/\//i.test(line) || detectPlatformId(line) !== null))
    .join("\n");
}

export function formatMB(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

// CBR MP3 at a fixed bitrate has a near-exact size, unlike video (VBR streams, size only known once downloaded).
export function estimateAudioSizeMB(durationSeconds: number, bitrateKbps: number): number {
  return (durationSeconds * bitrateKbps * 1000) / 8 / (1024 * 1024);
}

export function formatSecondsShort(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")} min`;
}

export function formatDuration(seconds: number): string {
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatElapsed(ms: number): string {
  return formatSecondsShort(Math.floor(ms / 1000));
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, "").trim() || "download";
}

export function isFinishedPhase(phase: JobPhase): boolean {
  return phase === "done" || phase === "error" || phase === "cancelled";
}

/** Setup phases worth showing a status line for (idle/ready render nothing). */
export function isSetupMessagePhase(phase: SetupPhase): boolean {
  return phase === "preparing" || phase === "updating" || phase === "failed";
}

export function hasPositiveDuration(duration: number | null | undefined): duration is number {
  return duration != null && duration > 0;
}

const MIME_TYPES_BY_EXT: Record<MediaExt, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  opus: "audio/ogg",
  flac: "audio/flac",
  mp4: "video/mp4",
};

export function isMediaExt(value: unknown): value is MediaExt {
  return typeof value === "string" && Object.hasOwn(MIME_TYPES_BY_EXT, value);
}

export function mimeTypeForExt(ext: MediaExt | null | undefined): string {
  return MIME_TYPES_BY_EXT[ext ?? "mp3"];
}

export function imageExtension(mimeType: string): "jpg" | "png" | "webp" {
  if (mimeType.startsWith("image/png")) return "png";
  return mimeType.startsWith("image/webp") ? "webp" : "jpg";
}

export function toFileUri(path: string): string {
  return path.startsWith("file://") ? path : `file://${path}`;
}

/** Label for the playlist picker's confirm button — adapts to format, count, and singular/plural. */
export function playlistConfirmLabel(translate: TFunction, format: MediaFormat, count: number): string {
  if (count === 0) return translate("playlist.confirmNone");
  return translate(format === "audio" ? "playlist.confirmAudio" : "playlist.confirmVideo", { count });
}

/** Opaque client-side grouping key — never sent anywhere, just used to cluster job cards in the UI. */
export function generateGroupId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// A video can legitimately appear more than once in the same YouTube playlist (re-added), so
// entry ids aren't guaranteed unique — selection is keyed by entry index instead, otherwise a
// duplicate id would collapse two distinct entries onto one Set entry.
export function isAllPlaylistEntriesSelected(picker: PlaylistSelection): boolean {
  const isRestCovered = picker.isRestSelected || countUnloadedEntries(picker) === 0;
  return isRestCovered && picker.info.entries.every((_, index) => picker.selected.has(index));
}

interface PlaylistSelection {
  info: PlaylistInfo;
  selected: Set<number>;
  isRestSelected: boolean;
  noMorePages: boolean;
}

/** How many entries are known to follow the loaded ones; 0 without a total, as in YouTube's endless mixes. */
export function countUnloadedEntries({ info, noMorePages }: Pick<PlaylistSelection, "info" | "noMorePages">): number {
  return noMorePages ? 0 : Math.max(0, (info.totalCount ?? 0) - info.entries.length);
}

/** How many downloads confirming the picker starts. */
export function countSelectedEntries(picker: PlaylistSelection): number {
  return picker.selected.size + (picker.isRestSelected ? countUnloadedEntries(picker) : 0);
}
