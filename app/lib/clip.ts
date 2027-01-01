import type { ClipRange } from "../downloader/types";
import { formatDuration } from "./format";

/** Longer GIFs would take up hundreds of MB; mirrored by MAX_GIF_SECONDS in server/app.ts. */
export const MAX_GIF_SECONDS = 30;
/** What is loaded for a GIF, which is no larger than this anyway. */
export const GIF_SOURCE_QUALITY = "480";

export function isClipRange(value: unknown): value is ClipRange {
  const { start, end } = (value ?? {}) as Partial<Record<keyof ClipRange, unknown>>;
  return typeof start === "number" && typeof end === "number" && start >= 0 && end > start;
}

/** "65", "1:05", "1:02:03" or "1:05,5" in seconds; null for anything else. */
export function parseTime(text: string): number | null {
  const parts = text.trim().replace(",", ".").split(":");
  const areDigits = parts.every((part, index) => (index === parts.length - 1 ? /^\d+(\.\d+)?$/ : /^\d+$/).test(part));
  return areDigits && parts.length <= 3 ? parts.reduce((seconds, part) => seconds * 60 + Number(part), 0) : null;
}

/** The part between two typed times, or null if there is no such part in a video of this length. */
export function parseClip(from: string, to: string, duration: number): ClipRange | null {
  const start = parseTime(from);
  const end = parseTime(to);
  // The length is often rounded up.
  return start !== null && end !== null && end > start && end <= Math.ceil(duration) ? { start, end } : null;
}

/** A title that tells the parts of one video from each other and from the whole. */
export function clipTitle(title: string, clip: ClipRange | null | undefined): string {
  return clip ? `${title} (${formatDuration(clip.start)}–${formatDuration(clip.end)})` : title;
}
