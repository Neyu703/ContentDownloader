import type { VideoInfo } from "../downloader/types";

export interface SubtitleChoice {
  /** As the source calls it. */
  tag: string;
  /** For its name: without the mark of a generated original. */
  language: string;
  isAutomatic: boolean;
}

/** YouTube's mark for captions of what is spoken, next to their many translations. */
const ORIGINAL_MARK = "-orig";
/** What the server lets through as part of a command. */
const TAG = /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i;

/** The subtitles worth offering: all written ones, and generated ones only in the spoken language. */
export function listSubtitles({ subtitles = [], automaticCaptions = [], language }: Partial<VideoInfo>): SubtitleChoice[] {
  const written = subtitles.filter((tag) => TAG.test(tag)).map((tag) => ({ tag, language: tag, isAutomatic: false }));
  const spoken = automaticCaptions.find((tag) => tag.endsWith(ORIGINAL_MARK)) ?? automaticCaptions.find((tag) => tag === language);
  if (!spoken) return written;
  const spokenLanguage = spoken.replace(ORIGINAL_MARK, "");
  if (written.some((choice) => choice.language === spokenLanguage)) return written;
  return [...written, { tag: spoken, language: spokenLanguage, isAutomatic: true }];
}
