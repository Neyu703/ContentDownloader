import { createJsonSetting } from "../lib/persistedSetting";
import { createSharedSetting } from "../lib/sharedSetting";

/** SponsorBlock's names; mirrored by SEGMENT_KINDS in server/environment.ts. */
export const SEGMENT_KINDS = ["sponsor", "selfpromo", "interaction", "intro", "outro", "preview", "music_offtopic"] as const;
export type SegmentKind = (typeof SEGMENT_KINDS)[number];

export const NAME_PARTS = ["title", "channel", "date", "quality"] as const;
export type NamePart = (typeof NAME_PARTS)[number];

/** What applies to every download, next to the format and quality chosen for it. */
export interface DownloadOptions {
  /** H.264 and AAC, converted only if the source has neither. */
  playsEverywhere: boolean;
  isSkippingSegments: boolean;
  /** Kept while skipping is off. */
  segmentKinds: SegmentKind[];
  /** What a file is named after, in this order; never empty. */
  nameParts: NamePart[];
  /** Puts an entry's place in its playlist in front of the name, and into the track number of an audio file. */
  isNumberingPlaylists: boolean;
  /** Native only: saves a playlist into a folder of its own. */
  hasPlaylistFolders: boolean;
  /** Keeps downloads out of the history and their names out of notifications. */
  isPrivate: boolean;
  /** Native only: a short vibration when a download ends while the app is open. */
  isVibrating: boolean;
  /** Brings every audio file to the same loudness. */
  isLoudnessEven: boolean;
}

export const DEFAULT_DOWNLOAD_OPTIONS: DownloadOptions = {
  playsEverywhere: false,
  isSkippingSegments: false,
  segmentKinds: ["sponsor", "intro", "outro"],
  nameParts: ["title"],
  isNumberingPlaylists: false,
  hasPlaylistFolders: false,
  isPrivate: false,
  isVibrating: true,
  isLoudnessEven: false,
};

/** The known values of a stored list, each once, or `fallback` if it is none. */
function knownValues<T extends string>(value: unknown, known: readonly T[], fallback: T[]): T[] {
  if (!Array.isArray(value)) return fallback;
  return [...new Set(value)].filter((item): item is T => known.includes(item));
}

function parseOptions(value: unknown): DownloadOptions | null {
  const stored = value as Partial<Record<keyof DownloadOptions, unknown>> | null;
  if (typeof stored !== "object" || stored === null) return null;
  const nameParts = knownValues(stored.nameParts, NAME_PARTS, []);
  return {
    playsEverywhere: stored.playsEverywhere === true,
    isSkippingSegments: stored.isSkippingSegments === true,
    segmentKinds: knownValues(stored.segmentKinds, SEGMENT_KINDS, DEFAULT_DOWNLOAD_OPTIONS.segmentKinds),
    nameParts: nameParts.length > 0 ? nameParts : DEFAULT_DOWNLOAD_OPTIONS.nameParts,
    isNumberingPlaylists: stored.isNumberingPlaylists === true,
    hasPlaylistFolders: stored.hasPlaylistFolders === true,
    isPrivate: stored.isPrivate === true,
    isVibrating: stored.isVibrating !== false,
    isLoudnessEven: stored.isLoudnessEven === true,
  };
}

const optionsSetting = createJsonSetting<DownloadOptions>("contentdownloader.downloadOptions", {
  fallback: DEFAULT_DOWNLOAD_OPTIONS,
  parse: parseOptions,
});

const sharedOptions = createSharedSetting(optionsSetting, DEFAULT_DOWNLOAD_OPTIONS);

export const loadDownloadOptions = optionsSetting.load;

/** Stores the options and shows them wherever they are used. */
export const saveDownloadOptions = sharedOptions.save;

/** The kinds to cut out of the next download, none while that is off. */
export function segmentsToSkip({ isSkippingSegments, segmentKinds }: DownloadOptions): SegmentKind[] {
  return isSkippingSegments ? segmentKinds : [];
}

export const useDownloadOptions = sharedOptions.useValue;
