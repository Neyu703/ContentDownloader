/**
 * Types shared between the app's platform-agnostic Downloader layer (downloader/types.ts) and the
 * native ytdlp module's JS surface (modules/ytdlp/index.ts). Pure type declarations only, no
 * runtime imports — modules/ytdlp/index.ts calls requireNativeModule() at import time, which
 * throws on web, so nothing that pulls that file in transitively may live here.
 */

/** One-time setup before the first download can start. Native only unpacks/updates yt-dlp once. */
export type SetupPhase = "idle" | "preparing" | "updating" | "ready" | "failed";

/**
 * Every phase a download can be in, on both platforms. Web produces "queued" until the server has
 * started the job (it may be waiting for a download slot) and never produces "merging" (it only
 * reports "converting"), but the union is shared so the UI has one set of labels to maintain.
 * "waiting" is a started download without a connection. Only Android produces "waiting_for_wifi".
 * "scheduled" waits for its start time.
 */
export type JobPhase =
  | "queued"
  | "fetching_info"
  | "waiting"
  | "waiting_for_wifi"
  | "scheduled"
  | "paused"
  | "downloading"
  | "converting"
  | "merging"
  | "done"
  | "error"
  | "cancelled";

/** A part of a video, in seconds from its start. */
export interface ClipRange {
  start: number;
  end: number;
}

export interface PlaylistEntry {
  id: string;
  url: string;
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader?: string | null;
}

export interface PlaylistInfo {
  title: string;
  entries: PlaylistEntry[];
  /** Total number of videos in the playlist, so the UI knows whether more pages remain. */
  totalCount: number | null;
}

/** A channel or playlist whose new videos are downloaded on their own. */
export interface Subscription {
  id: string;
  url: string;
  title: string;
  format: "audio" | "video";
  quality: string;
  isPaused: boolean;
  /** When it was last looked at (ms epoch). */
  checkedAt: number | null;
  /** How many downloads that has started. */
  foundCount: number;
  /** Why it failed. */
  errorKey?: string;
  errorParams?: Record<string, string | number>;
}

export type SubscriptionChange = Partial<Pick<Subscription, "isPaused" | "format" | "quality">>;
