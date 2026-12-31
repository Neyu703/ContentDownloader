import type { MediaFormat, SourceFormat } from "../downloader/types";
import { estimateAudioSizeMB, hasPositiveDuration } from "./format";

const BYTES_PER_MB = 1024 * 1024;

export interface MediaPlan {
  /** Expected size; null if the source names none. */
  sizeMB: number | null;
  /** The shorter side of the video that will be loaded. */
  resolution: number | null;
  /** There is no stream that plays everywhere, so the video is converted. */
  isConverted: boolean;
  /** Only a smaller video plays everywhere. */
  isReduced: boolean;
}

// yt-dlp says "none" for a stream that has no such track and nothing at all if it does not know.
const hasVideo = ({ vcodec, height }: SourceFormat) => vcodec !== "none" && (Boolean(vcodec) || Boolean(height));
const hasAudio = ({ acodec }: SourceFormat) => acodec !== "none";
const isAudioOnly = (stream: SourceFormat) => stream.vcodec === "none" && Boolean(stream.acodec) && hasAudio(stream);
const isH264 = ({ vcodec }: SourceFormat) => !vcodec || /^(avc|h264)/.test(vcodec);
const isAac = ({ acodec }: SourceFormat) => !acodec || /^(mp4a|aac)/.test(acodec);

const resolutionOf = ({ width, height }: SourceFormat): number | null => (width && height ? Math.min(width, height) : (height ?? null));

function sizeOf({ filesize, filesize_approx, tbr }: SourceFormat, duration: number): number | null {
  const bytes = filesize ?? filesize_approx ?? (tbr && hasPositiveDuration(duration) ? (tbr * 1000 * duration) / 8 : null);
  return bytes === null ? null : bytes / BYTES_PER_MB;
}

/** The stream yt-dlp takes for `quality`: the largest up to it, or the smallest if all are larger. They come worst first. */
function pickVideo(streams: SourceFormat[], quality: string): SourceFormat | undefined {
  const limit = quality === "best" ? Infinity : Number(quality);
  const resolution = (stream: SourceFormat) => resolutionOf(stream) ?? 0;
  const fitting = streams.filter((stream) => resolution(stream) <= limit);
  const wanted = fitting.length > 0 ? Math.max(...fitting.map(resolution)) : Math.min(...streams.map(resolution));
  return streams.filter((stream) => resolution(stream) === wanted).at(-1);
}

function planAudio(streams: SourceFormat[], duration: number, quality: string): MediaPlan {
  const kept = { m4a: isAac, opus: ({ acodec }: SourceFormat) => acodec === "opus" }[quality];
  const source = kept && streams.filter(isAudioOnly).filter(kept).at(-1);
  const isMp3 = Number.isFinite(Number(quality));
  const sizeMB = isMp3 ? (hasPositiveDuration(duration) ? estimateAudioSizeMB(duration, Number(quality)) : null) : source ? sizeOf(source, duration) : null;
  return { sizeMB, resolution: null, isConverted: false, isReduced: false };
}

/** What a download with these choices will load, as far as the source has named its streams. */
export function planMedia(
  { formats = [], duration }: { formats?: SourceFormat[]; duration: number },
  format: MediaFormat,
  quality: string,
  playsEverywhere: boolean
): MediaPlan {
  if (format === "audio") return planAudio(formats, duration, quality);

  const videos = formats.filter(hasVideo);
  const best = pickVideo(videos, quality);
  const sounds = formats.filter(isAudioOnly);
  const hasAacSound = sounds.length === 0 || sounds.some(isAac);
  const playable = pickVideo(videos.filter((stream) => isH264(stream) && (hasAudio(stream) ? isAac(stream) : hasAacSound)), quality);
  const chosen = (playsEverywhere && playable) || best;
  if (!chosen) return { sizeMB: null, resolution: null, isConverted: false, isReduced: false };

  const isConverted = playsEverywhere && !playable;
  const sound = hasAudio(chosen) ? undefined : sounds.filter((stream) => !playsEverywhere || isConverted || isAac(stream)).at(-1);
  const videoMB = sizeOf(chosen, duration);
  const soundMB = sound ? sizeOf(sound, duration) : 0;
  return {
    // Converting changes the size in a way nobody can tell beforehand.
    sizeMB: isConverted || videoMB === null || soundMB === null ? null : videoMB + soundMB,
    resolution: resolutionOf(chosen),
    isConverted,
    isReduced: (resolutionOf(chosen) ?? 0) < (resolutionOf(best!) ?? 0),
  };
}
