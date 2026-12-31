import { useMemo, useRef, useState } from "react";
import type { TextInput } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { DEFAULT_FORMAT_PREFERENCE, loadFormatPreference, saveFormatPreference, type FormatPreference } from "../downloader/formatPreference";
import type { JobState, MediaFormat } from "../downloader/types";
import { parseUrlLines, PLAYLIST_URL_PATTERN } from "../lib/format";
import { detectPlatformId, type PlatformId } from "../lib/platformDetection";
import { useStoredSetting } from "../lib/restoredSettings";
import { usePlaylistPicker, type SubmitFn } from "./usePlaylistPicker";
import { usePreview } from "./usePreview";

interface UrlValidation {
  platformId: PlatformId | null;
  isPlaylist: boolean;
}

/**
 * Live feedback for the URL field, evaluated on every keystroke/paste — null while the field is
 * empty or holds multiple lines (batch paste keeps its own per-line reporting via startBatch).
 */
function classifySingleLineUrl(lines: string[]): UrlValidation | null {
  if (lines.length !== 1) return null;
  const targetUrl = lines[0];
  return { platformId: detectPlatformId(targetUrl), isPlaylist: PLAYLIST_URL_PATTERN.test(targetUrl) };
}

/** The link field with its preview, the chosen format, and everything that starts a download from them. */
export function useDownloadForm({
  setError,
  onStarted,
}: {
  setError: (message: string | null) => void;
  /** Called with every download the downloader has accepted. */
  onStarted: () => void;
}) {
  const { t: translate } = useTranslation();
  const [url, setUrl] = useState("");
  const inputRef = useRef<TextInput>(null);
  const [formatPreference, setFormatPreference] = useState(DEFAULT_FORMAT_PREFERENCE);
  const { format, qualities } = formatPreference;
  const quality = qualities[format];
  const [isSubmitting, setIsSubmitting] = useState(false);
  const retryingIds = useRef(new Set<string>());
  const { preview, isPreviewLoading, getPendingInfo } = usePreview(url);
  const urlLines = useMemo(() => parseUrlLines(url), [url]);
  const urlValidation = useMemo(() => classifySingleLineUrl(urlLines), [urlLines]);
  const isUrlInvalid = urlValidation !== null && urlValidation.platformId === null;

  const playlist = usePlaylistPicker({
    format,
    quality,
    submit,
    setSubmitError: setError,
    onUrlConsumed: () => setUrl(""),
    translate,
  });

  const isBusy = isSubmitting || playlist.isPlaylistLoading;

  // Starts the form with whatever format/quality the user picked last time, instead of always
  // resetting to the hardcoded "Audio/320" default on every launch.
  useStoredSetting(loadFormatPreference, setFormatPreference);

  function changeFormatPreference(next: FormatPreference) {
    setFormatPreference(next);
    saveFormatPreference(next);
  }

  const changeFormat = (next: MediaFormat) => changeFormatPreference({ format: next, qualities });
  const changeQuality = (next: string) => changeFormatPreference({ format, qualities: { ...qualities, [format]: next } });

  function clearUrl() {
    setUrl("");
    inputRef.current?.focus();
  }

  async function pasteUrl() {
    const text = await Clipboard.getStringAsync();
    if (text) setUrl(text.trim());
  }

  async function submit(...[targetUrl, targetFormat, targetQuality, info]: Parameters<SubmitFn>): Promise<string | null> {
    setIsSubmitting(true);
    try {
      const jobId = await downloader.enqueue({
        url: targetUrl,
        format: targetFormat,
        quality: targetQuality,
        title: info?.title,
        durationSeconds: info?.duration,
        thumbnail: info?.thumbnail,
        uploader: info?.uploader,
        groupId: info?.groupId,
        groupTitle: info?.groupTitle,
      });
      onStarted();
      return jobId;
    } catch (err) {
      setError(err instanceof Error ? err.message : translate("home.downloadFailed"));
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }

  // Only reachable while isDownloadDisabled is false (button + Enter handler both gate on it).
  async function start() {
    // Cleared once per run, so a failure inside a batch stays visible.
    setError(null);
    if (urlLines.length === 1) {
      await startSingle(urlLines[0]);
      return;
    }
    await startBatch(urlLines);
  }

  async function startSingle(targetUrl: string, targetFormat = format) {
    if (PLAYLIST_URL_PATTERN.test(targetUrl)) {
      await playlist.startPlaylistFetch(targetUrl);
      return;
    }

    setUrl("");

    // Starts the job right away with whatever preview info is already resolved; title/duration/
    // thumbnail are patched in afterwards if they weren't ready yet, so a slow yt-dlp lookup never
    // delays the actual download start.
    const immediateInfo = preview?.url === targetUrl ? preview.info : null;
    const jobId = await submit(targetUrl, targetFormat, qualities[targetFormat], immediateInfo);
    if (!jobId) {
      // Give the link back, unless the user has typed something new in the meantime.
      setUrl((current) => current || targetUrl);
      return;
    }

    if (!immediateInfo && downloader.getVideoInfo && downloader.updateJobPreview) {
      getPendingInfo(targetUrl).then((info) => {
        if (info) downloader.updateJobPreview!(jobId, info);
      });
    }
  }

  /**
   * Multiple lines pasted at once — one job per supported non-playlist line, no per-job preview
   * lookup. Whatever didn't start goes back into the field.
   */
  async function startBatch(lines: string[]) {
    const isUnsupported = (line: string) => detectPlatformId(line) === null;
    const isPlaylist = (line: string) => !isUnsupported(line) && PLAYLIST_URL_PATTERN.test(line);
    const unsupportedCount = lines.filter(isUnsupported).length;
    const playlistCount = lines.filter(isPlaylist).length;

    let hadSubmitError = false;
    // With nothing to start the field is left exactly as it is.
    if (unsupportedCount + playlistCount < lines.length) {
      setUrl("");
      const notStarted: string[] = [];
      // Sequential, not Promise.all: keeps job cards appearing in input order (same reasoning as
      // confirmPlaylistDownload()).
      for (const line of lines) {
        if (isUnsupported(line) || isPlaylist(line)) {
          notStarted.push(line);
        } else if (!(await submit(line, format, quality, null))) {
          hadSubmitError = true;
          notStarted.push(line);
        }
      }
      // Unless the user has typed something new in the meantime.
      setUrl((current) => current || notStarted.join("\n"));
    }

    // A real submit failure has already left its own message — that's the more important one.
    if (hadSubmitError) return;
    if (unsupportedCount > 0) {
      setError(translate("home.unsupportedLinksKept", { count: unsupportedCount }));
    } else if (playlistCount > 0) {
      setError(translate("home.playlistLinksSkipped", { count: playlistCount }));
    }
  }

  /** Starts `targetUrl` in a format chosen elsewhere, which then becomes the chosen one here too. */
  async function startWithFormat(targetUrl: string, targetFormat: MediaFormat) {
    setError(null);
    changeFormat(targetFormat);
    await startSingle(targetUrl, targetFormat);
  }

  async function retry(job: JobState) {
    // The old card stays until the new job is accepted, so it can be pressed again meanwhile.
    if (retryingIds.current.has(job.id)) return;
    retryingIds.current.add(job.id);
    setError(null);
    if (await submit(job.url, job.format, job.quality, job)) downloader.removeJob(job.id);
    retryingIds.current.delete(job.id);
  }

  return {
    url,
    setUrl,
    clearUrl,
    pasteUrl,
    inputRef,
    urlValidation,
    isUrlInvalid,
    preview,
    isPreviewLoading,
    format,
    qualities,
    changeFormat,
    changeQuality,
    playlist,
    isSubmitting,
    isBusy,
    // Greyed out until there's something valid to download, instead of a live button that silently no-ops.
    isDownloadDisabled: isBusy || isUrlInvalid || urlLines.length === 0,
    start,
    startWithFormat,
    retry,
  };
}

export type DownloadFormState = ReturnType<typeof useDownloadForm>;
