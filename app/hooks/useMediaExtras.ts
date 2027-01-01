import { useMemo, useState } from "react";
import type { MediaFormat, VideoInfo } from "../downloader/types";
import { MAX_GIF_SECONDS, parseClip } from "../lib/clip";
import { formatDuration, hasPositiveDuration } from "../lib/format";
import { listSubtitles } from "../lib/subtitles";

/**
 * What can be done with the previewed video beyond format and quality. Every choice belongs to one link, the next one
 * starts without.
 */
export function useMediaExtras(preview: { url: string; info: VideoInfo } | null, format: MediaFormat) {
  const [splitUrl, setSplitUrl] = useState<string | null>(null);
  const [clipTimes, setClipTimes] = useState<{ url: string; from: string; to: string; isGif: boolean } | null>(null);
  const [chosenSubtitle, setChosenSubtitle] = useState<{ url: string; tag: string } | null>(null);

  const info = preview?.info;
  const duration = info?.duration ?? 0;
  // Servers before 1.25 know neither parts nor subtitles, and would load the whole video.
  const canClip = info?.subtitles !== undefined && hasPositiveDuration(duration);
  const times = canClip && clipTimes?.url === preview?.url ? clipTimes : null;
  const clip = useMemo(() => times && parseClip(times.from, times.to, duration), [times, duration]);

  const canBeGif = format === "video" && times !== null;
  const isGif = canBeGif && times.isGif;

  const foundChapters = info?.chapterCount ?? 0;
  const chapterCount = !times && foundChapters > 1 ? foundChapters : 0;
  const isSplitting = chapterCount > 0 && splitUrl === preview?.url;

  const allSubtitles = useMemo(() => listSubtitles(info ?? {}), [info]);
  // Those of a part would appear at the times of the whole video.
  const subtitles = format === "video" && !times ? allSubtitles : [];
  const subtitleLanguage = subtitles.length > 0 && chosenSubtitle && chosenSubtitle.url === preview?.url ? chosenSubtitle.tag : null;

  return {
    /** How many files splitting would make; 0 if there is nothing to split. */
    chapterCount,
    isSplitting,
    // Like the other changes only reachable from a choice that a preview offers.
    changeSplitting: (isOn: boolean) => setSplitUrl(isOn ? preview!.url : null),
    canClip,
    duration,
    /** As typed; null while the whole video is wanted. */
    clipTimes: times,
    /** null for the whole video, and while the times make no sense. */
    clip,
    isClipInvalid: times !== null && clip === null,
    canBeGif,
    isGif,
    isGifTooLong: isGif && clip !== null && clip.end - clip.start > MAX_GIF_SECONDS,
    changeClipping: (isOn: boolean) => setClipTimes(isOn ? { url: preview!.url, from: "0:00", to: formatDuration(duration), isGif: false } : null),
    changeClipTimes: (change: { from?: string; to?: string; isGif?: boolean }) => setClipTimes((current) => current && { ...current, ...change }),
    subtitles,
    subtitleLanguage,
    changeSubtitleLanguage: (tag: string | null) => setChosenSubtitle(tag === null ? null : { url: preview!.url, tag }),
  };
}

export type MediaExtras = ReturnType<typeof useMediaExtras>;
