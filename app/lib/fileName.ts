import type { NamePart } from "../downloader/downloadOptions";
import type { MediaFormat } from "../downloader/types";

export interface NamedMedia {
  title: string;
  uploader?: string | null;
  /** YYYYMMDD, as yt-dlp has it. */
  uploadDate?: string | null;
  format: MediaFormat;
  quality: string;
  /** The shorter side of the finished video. */
  resolution?: number | null;
  /** The place in the playlist, such as "03". */
  position?: string | null;
}

function qualityLabel({ format, quality, resolution }: NamedMedia): string | null {
  if (format === "audio") return Number.isNaN(Number(quality)) ? quality.toUpperCase() : `${quality} kbps`;
  if (resolution) return `${resolution}p`;
  return quality === "best" ? null : `${quality}p`;
}

/** The name of a finished file without its extension; what is not known is left out. Mirrored by FileNaming.compose() in Kotlin. */
export function composeFileName(parts: readonly NamePart[], media: NamedMedia): string {
  const texts: Record<NamePart, string | null | undefined> = {
    title: media.title,
    channel: media.uploader,
    date: media.uploadDate?.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"),
    quality: qualityLabel(media),
  };
  const name = parts.map((part) => texts[part]).filter(Boolean).join(" - ") || media.title;
  return media.position ? `${media.position} - ${name}` : name;
}
