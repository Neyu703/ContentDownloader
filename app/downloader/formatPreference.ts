import { AUDIO_QUALITIES, VIDEO_QUALITIES } from "../lib/format";
import { createPersistedSetting } from "../lib/persistedSetting";
import type { MediaFormat } from "./types";

export interface FormatPreference {
  format: MediaFormat;
  /** The quality last chosen for each format. */
  qualities: Record<MediaFormat, string>;
}

export const DEFAULT_FORMAT_PREFERENCE: FormatPreference = {
  format: "audio",
  qualities: { audio: "320", video: "best" },
};

const VALID_QUALITIES: Record<MediaFormat, readonly string[]> = { audio: AUDIO_QUALITIES, video: VIDEO_QUALITIES };

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function parsePreference(value: unknown): FormatPreference | null {
  const { format, quality, qualities } = asRecord(value);
  if (format !== "audio" && format !== "video") return null;
  // Up to v1.14.14 only one quality was kept, the one of the chosen format.
  const stored = qualities === undefined ? { [format]: quality } : asRecord(qualities);
  const qualityOf = (id: MediaFormat): string => {
    const candidate = stored[id];
    return typeof candidate === "string" && VALID_QUALITIES[id].includes(candidate)
      ? candidate
      : DEFAULT_FORMAT_PREFERENCE.qualities[id];
  };
  return { format, qualities: { audio: qualityOf("audio"), video: qualityOf("video") } };
}

const formatSetting = createPersistedSetting<FormatPreference>("contentdownloader.formatPreference", {
  fallback: DEFAULT_FORMAT_PREFERENCE,
  parse: (raw) => {
    try {
      return parsePreference(JSON.parse(raw));
    } catch {
      return null;
    }
  },
  serialize: (value) => JSON.stringify(value),
});

/** Reads the format and qualities chosen last, the defaults if there are none. */
export const loadFormatPreference = formatSetting.load;

/** Keeps the format and qualities, so that the next start and a shared link begin with them. */
export const saveFormatPreference = formatSetting.save;
