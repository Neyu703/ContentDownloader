import type { MediaFormat } from "./platforms/Platform.js";

export interface ProgressUpdate {
  /** "waiting" while the site can't be reached. */
  stage: "fetching_info" | "waiting" | "downloading" | "converting";
  messageKey: string;
  messageParams?: Record<string, string | number>;
  progress: number | null;
  downloadedMB?: number;
  totalMB?: number;
  speedMBs?: number;
  eta?: string;
  /** When the recording of a live stream began (ms epoch), for as long as it runs. */
  recordingSince?: number;
  /** The source could not go on where the download had stopped. */
  hasStartedOver?: boolean;
}

// Matches yt-dlp's --newline progress output, e.g. "[download]  42.3% of ~10.00MiB at 1.20MiB/s ETA 00:07".
const DOWNLOAD_PROGRESS_PATTERN =
  /\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+\w+)(?:\s+at\s+([\d.]+\w+\/s|Unknown speed))?(?:\s+ETA\s+(\S+))?/;

const GIB_TO_MIB = 1024;
const KIB_TO_MIB = 1 / 1024;

export function parseSizeToMB(text: string): number | null {
  const match = text.match(/([\d.]+)\s*(K|M|G)?i?B/i);
  if (!match) return null;
  const value = parseFloat(match[1]);
  const unit = (match[2] ?? "").toUpperCase();
  const multiplier = unit === "G" ? GIB_TO_MIB : unit === "K" ? KIB_TO_MIB : 1;
  return value * multiplier;
}

/** ffmpeg loads the parts of a video, and only says how far it has come in them. */
export function parseClipProgress(line: string, length: number): ProgressUpdate | null {
  const time = /\btime=(\d+):(\d+):([\d.]+)/.exec(line);
  if (!time) return null;
  const pct = Math.min(100, ((Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3])) / length) * 100);
  return { stage: "downloading", messageKey: "job.downloading", messageParams: { percent: pct.toFixed(1) }, progress: pct };
}

/** Interprets one line of yt-dlp's --newline output as a progress update, or null if it's not one. */
export function parseProgressLine(line: string, format: MediaFormat): ProgressUpdate | null {
  const downloadMatch = line.match(DOWNLOAD_PROGRESS_PATTERN);
  if (downloadMatch) {
    const pct = parseFloat(downloadMatch[1]);
    const totalMB = parseSizeToMB(downloadMatch[2]);
    const speedMBs = downloadMatch[3] && downloadMatch[3] !== "Unknown speed" ? parseSizeToMB(downloadMatch[3]) : null;
    const eta = downloadMatch[4] && downloadMatch[4] !== "Unknown" ? downloadMatch[4] : null;
    const downloadedMB = totalMB != null ? (totalMB * pct) / 100 : null;
    return {
      stage: "downloading",
      messageKey: "job.downloading",
      messageParams: { percent: pct.toFixed(1) },
      progress: pct,
      downloadedMB: downloadedMB ?? undefined,
      totalMB: totalMB ?? undefined,
      speedMBs: speedMBs ?? undefined,
      eta: eta ?? undefined,
    };
  }
  if (line.includes("[ModifyChapters] Removing") || line.includes("[ModifyChapters] Re-encoding")) {
    return { stage: "converting", messageKey: "job.removingSegments", progress: null };
  }
  if (line.includes("[ExtractAudio]") || line.includes("[ffmpeg]") || line.includes("[VideoConvertor] Converting")) {
    return {
      stage: "converting",
      messageKey: format === "audio" ? "job.convertingAudio" : "job.convertingVideo",
      progress: null,
    };
  }
  if (line.includes("[Merger]")) {
    return { stage: "converting", messageKey: "job.merging", progress: null };
  }
  return null;
}
