import { useEffect, useMemo, useRef, useState } from "react";
import type { TextInput } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { useDownloadOptions } from "../downloader/downloadOptions";
import { DEFAULT_FORMAT_PREFERENCE, loadFormatPreference, saveFormatPreference, type FormatPreference } from "../downloader/formatPreference";
import { savePresets, usePresets, type Preset } from "../downloader/presets";
import type { JobState, MediaFormat, SearchSite, StorageStatus, VideoInfo } from "../downloader/types";
import { inAudioLanguage, listAudioLanguages } from "../lib/audioLanguages";
import { clipTitle, GIF_SOURCE_QUALITY } from "../lib/clip";
import { addLink, checkLink, findLinks, isPlaylistOnly, parseLinkField, removeLink, videoOfPlaylistLink } from "../lib/links";
import { nearestQuality, offeredVideoQualities, planMedia } from "../lib/mediaPlan";
import { isTrack, wholeOf } from "../lib/tracks";
import { nextStartAt } from "../lib/startTime";
import { detectPlatformId, siteOfLink } from "../lib/platformDetection";
import { reusableUploader } from "../lib/redownload";
import { useStoredSetting } from "../lib/restoredSettings";
import { useMediaExtras } from "./useMediaExtras";
import { useMediaSearch } from "./useMediaSearch";
import { usePlaylistPicker, type SubmitFn } from "./usePlaylistPicker";
import { useKnownMedia } from "./useKnownMedia";
import { usePreview } from "./usePreview";

/** While it is put together and saved, a download takes up its size about twice. */
const SPACE_FACTOR = 2;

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [startTime, setStartTime] = useState("");
  const isStartTimeMissing = isScheduling && nextStartAt(startTime) === null;
  const retryingIds = useRef(new Set<string>());
  // Playlists that wait for the picker, after a start with several links.
  const waitingPlaylists = useRef<string[]>([]);
  // A link to a video inside a playlist, while the user is asked which of the two is meant.
  const [ambiguousLink, setAmbiguousLink] = useState<string | null>(null);
  const urlLines = useMemo(() => parseLinkField(url), [url]);
  const singleLink = urlLines.length === 1 ? (videoOfPlaylistLink(urlLines[0]) ?? urlLines[0]) : null;
  // Sites outside the tested ones that the user wants to try all the same.
  const [acceptedSites, setAcceptedSites] = useState<ReadonlySet<string>>(new Set());
  const isSupported = (link: string) => detectPlatformId(link) !== null || acceptedSites.has(siteOfLink(link) ?? "");
  const { preview, isPreviewLoading, hasPreviewError, isOffline, getPendingInfo } = usePreview(singleLink && isSupported(singleLink) ? singleLink : null);
  const search = useMediaSearch();
  const { playsEverywhere } = useDownloadOptions();
  const presets = usePresets();
  const activePreset = presets.list.find(({ id }) => id === presets.activeId);
  // Belongs to one link, the next one starts with its original again.
  const [chosenLanguage, setChosenLanguage] = useState<{ url: string; language: string } | null>(null);
  const audioLanguages = useMemo(() => listAudioLanguages(preview?.info.formats), [preview]);
  const audioLanguage = chosenLanguage && chosenLanguage.url === preview?.url ? chosenLanguage.language : (audioLanguages[0] ?? null);
  const extras = useMediaExtras(preview, format);
  const offeredVideo = useMemo(() => offeredVideoQualities(preview?.info.formats), [preview]);
  /** The quality chosen for a format, or what it comes to for the previewed video. */
  const qualityOf = (id: MediaFormat) => (id === "video" ? nearestQuality(qualities.video, offeredVideo.qualities) : qualities.audio);
  const quality = qualityOf(format);
  const { clip, isGif } = extras;
  const plan = useMemo(() => {
    // How large a GIF gets depends on how much moves in it.
    if (!preview || isGif) return null;
    const whole = planMedia({ ...preview.info, formats: inAudioLanguage(preview.info.formats, audioLanguage) }, format, quality, playsEverywhere);
    const share = clip ? (clip.end - clip.start) / preview.info.duration : 1;
    return { ...whole, sizeMB: whole.sizeMB && whole.sizeMB * share };
  }, [preview, audioLanguage, format, quality, playsEverywhere, clip, isGif]);
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const neededMB = plan?.sizeMB ? plan.sizeMB * SPACE_FACTOR : 0;

  useEffect(() => {
    // Only a warning hangs on it, so without an answer there is none.
    if (preview) downloader.getStorage().then(setStorage, () => setStorage(null));
  }, [preview]);

  const knownEntry = useKnownMedia(singleLink);
  /** null while the field is empty or holds several lines, which are checked when they start. */
  const linkCheck = useMemo(() => (urlLines.length === 1 ? checkLink(urlLines[0]) : null), [urlLines]);
  const isUrlInvalid = linkCheck !== null && !isSupported(urlLines[0]);

  const playlist = usePlaylistPicker({
    format,
    // Not the one lowered to the previewed video: the others of the playlist may go higher.
    quality: qualities[format],
    submit,
    setSubmitError: setError,
    onUrlConsumed: (playlistUrl) => setUrl((current) => removeLink(current, playlistUrl)),
    onClosed: () => void openNextPlaylist(),
    translate,
  });

  const isBusy = isSubmitting || playlist.isPlaylistLoading;
  // Greyed out until there's something valid to download, instead of a live button that silently no-ops.
  const isDownloadDisabled = isBusy || isUrlInvalid || extras.isClipInvalid || extras.isGifTooLong || isStartTimeMissing || urlLines.length === 0;

  // Starts the form with whatever format/quality the user picked last time, instead of always
  // resetting to the hardcoded "Audio/320" default on every launch.
  useStoredSetting(loadFormatPreference, setFormatPreference);

  /** `presetId` is the preset the choice comes from, if it does. */
  function changeFormatPreference(next: FormatPreference, presetId: string | null = null) {
    if (presets.activeId !== presetId) void savePresets({ ...presets, activeId: presetId });
    setFormatPreference(next);
    saveFormatPreference(next);
  }

  /** null lets go of the one in use, and with it of its folder. */
  const pickPreset = (preset: Preset | null) =>
    changeFormatPreference(preset ? { format: preset.format, qualities: { ...qualities, [preset.format]: preset.quality } } : formatPreference, preset?.id);
  const changeFormat = (next: MediaFormat) => changeFormatPreference({ format: next, qualities });
  const changeQuality = (next: string) => changeFormatPreference({ format, qualities: { ...qualities, [format]: next } });

  function clearUrl() {
    setUrl("");
    inputRef.current?.focus();
  }

  async function pasteUrl() {
    const links = findLinks(await Clipboard.getStringAsync());
    setError(links.length === 0 ? translate("home.noLinkFound") : null);
    if (links.length > 0) setUrl(links.join("\n"));
  }

  /** `startAt` is what the form says, unless given. Not a second function around this one: the preview would be aborted first. */
  async function submit(
    targetUrl: Parameters<SubmitFn>[0],
    targetFormat: Parameters<SubmitFn>[1],
    targetQuality: Parameters<SubmitFn>[2],
    info: Parameters<SubmitFn>[3],
    startAt: number | null = isScheduling ? nextStartAt(startTime) : null
  ): Promise<string | null> {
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
        uploadDate: info?.uploadDate,
        groupId: info?.groupId,
        groupTitle: info?.groupTitle,
        playlistPosition: info?.playlistPosition,
        audioLanguage: info?.audioLanguage,
        isPrivate: info?.isPrivate,
        splitChapters: info?.splitChapters,
        clip: info?.clip,
        subtitleLanguage: info?.subtitleLanguage,
        asGif: info?.asGif,
        isLive: info?.isLive,
        startAt,
        // A repeated download goes where it went before.
        subfolder: info?.subfolder !== undefined ? info.subfolder : activePreset?.folder,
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
  async function start(targetFormat = format) {
    // Cleared once per run, so a failure inside a batch stays visible.
    setError(null);
    if (urlLines.length > 1) await startBatch(urlLines, targetFormat);
    else if (videoOfPlaylistLink(urlLines[0])) setAmbiguousLink(urlLines[0]);
    else if (isPlaylistOnly(urlLines[0])) await playlist.startPlaylistFetch(urlLines[0]);
    else await startSingle(urlLines[0], targetFormat);
  }

  async function resolveAmbiguousLink(choice: "video" | "playlist") {
    // Only reachable from the question, which is asked about a link.
    const link = ambiguousLink!;
    setAmbiguousLink(null);
    if (choice === "playlist") await playlist.startPlaylistFetch(link);
    else await startSingle(videoOfPlaylistLink(link)!, format);
  }

  /** One picker after the other; a playlist that cannot be loaded says so and stays in the field. */
  async function openNextPlaylist() {
    const next = waitingPlaylists.current.shift();
    if (next && !(await playlist.startPlaylistFetch(next))) await openNextPlaylist();
  }

  const chosenExtras = (info: VideoInfo) => ({
    splitChapters: extras.isSplitting,
    subtitleLanguage: extras.subtitleLanguage,
    clip,
    asGif: isGif,
    title: clipTitle(info.title, clip),
    duration: clip ? clip.end - clip.start : info.duration,
  });

  async function startSingle(targetUrl: string, targetFormat: MediaFormat) {
    setUrl("");

    // Starts the job right away with whatever preview info is already resolved; title/duration/
    // thumbnail are patched in afterwards if they weren't ready yet, so a slow yt-dlp lookup never
    // delays the actual download start.
    // The original is what comes unasked.
    const wantedLanguage = audioLanguage === audioLanguages[0] ? null : audioLanguage;
    const immediateInfo = preview?.url === targetUrl ? { ...preview.info, audioLanguage: wantedLanguage, ...chosenExtras(preview.info) } : null;
    const jobId = await submit(targetUrl, targetFormat, immediateInfo?.asGif ? GIF_SOURCE_QUALITY : immediateInfo ? qualityOf(targetFormat) : qualities[targetFormat], immediateInfo);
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
   * Several links at once — one job per link to a video, no per-job preview lookup, then the picker for
   * one playlist after the other. Whatever didn't start goes back into the field.
   */
  async function startBatch(lines: string[], targetFormat: MediaFormat) {
    const isUnsupported = (line: string) => !isSupported(line);
    const isPlaylist = (line: string) => !isUnsupported(line) && isPlaylistOnly(line);
    const unsupportedCount = lines.filter(isUnsupported).length;
    const playlists = lines.filter(isPlaylist);

    let hadSubmitError = false;
    // With nothing to start the field is left exactly as it is.
    if (unsupportedCount + playlists.length < lines.length) {
      setUrl("");
      const notStarted: string[] = [];
      // Sequential, not Promise.all: keeps job cards appearing in input order (same reasoning as
      // confirmPlaylistDownload()).
      for (const line of lines) {
        if (isUnsupported(line) || isPlaylist(line)) {
          notStarted.push(line);
        } else if (!(await submit(videoOfPlaylistLink(line) ?? line, targetFormat, qualities[targetFormat], null))) {
          hadSubmitError = true;
          notStarted.push(line);
        }
      }
      // Unless the user has typed something new in the meantime.
      setUrl((current) => current || notStarted.join("\n"));
    }

    // A real submit failure has already left its own message — that's the more important one.
    if (!hadSubmitError && unsupportedCount > 0) setError(translate("home.unsupportedLinksKept", { count: unsupportedCount }));
    waitingPlaylists.current = playlists;
    await openNextPlaylist();
  }

  /** The Enter key: starts a link, or looks for anything that is none. */
  function submitField() {
    if (!isDownloadDisabled) void start();
    else if (linkCheck && !linkCheck.platformId && !linkCheck.site) void search.search(search.site, urlLines[0]);
  }

  function pickSearchResult(link: string) {
    search.close();
    setUrl(link);
  }

  /** Starts what is in the field in a format chosen elsewhere, which then becomes the chosen one here too. */
  async function startWithFormat(targetFormat: MediaFormat) {
    changeFormat(targetFormat);
    await start(targetFormat);
  }

  /** Returns whether it was accepted. A track brings back all of them, as they come from one link. */
  async function retry(job: JobState): Promise<boolean> {
    // The old card stays until the new job is accepted, so it can be pressed again meanwhile.
    if (retryingIds.current.has(job.id)) return false;
    retryingIds.current.add(job.id);
    setError(null);
    const source = wholeOf(job);
    const info = { ...source, uploader: reusableUploader(source), isLive: undefined };
    // Right away, whatever the form says about later.
    const isAccepted = (await submit(job.url, job.format, job.quality, info, null)) !== null;
    if (isAccepted) downloader.removeJob(job.id);
    retryingIds.current.delete(job.id);
    return isAccepted;
  }

  /** Starts each of them once more, one after the other so that they keep their order. */
  async function retryAll(failedJobs: JobState[]) {
    const restartedGroups = new Set<string>();
    for (const job of failedJobs) {
      if (isTrack(job) && restartedGroups.has(job.groupId!)) downloader.removeJob(job.id);
      else if ((await retry(job)) && isTrack(job)) restartedGroups.add(job.groupId!);
    }
  }

  return {
    url,
    setUrl,
    linkCount: urlLines.length,
    addLink: (link: string) => setUrl((current) => addLink(current, link)),
    clearUrl,
    pasteUrl,
    inputRef,
    linkCheck,
    isUrlInvalid,
    // Only reachable from the question about the site in the field.
    acceptSite: () => setAcceptedSites((sites) => new Set([...sites, linkCheck!.site!])),
    search,
    searchFor: (site: SearchSite) => void search.search(site, urlLines[0]),
    pickSearchResult,
    submitField,
    knownEntry,
    ambiguousLink,
    resolveAmbiguousLink,
    dismissAmbiguousLink: () => setAmbiguousLink(null),
    preview,
    /** What downloading the previewed video with the current choices loads. */
    plan,
    /** The languages of the previewed video, the original first; empty if there is no choice. */
    audioLanguages,
    audioLanguage,
    // Only reachable from the choice that a preview offers.
    changeAudioLanguage: (language: string) => setChosenLanguage({ url: preview!.url, language }),
    extras,
    /** Set if the download will probably not fit. */
    missingSpace: storage && neededMB > storage.freeMB ? { neededMB, freeMB: storage.freeMB } : null,
    isPreviewLoading,
    hasPreviewError: hasPreviewError && !isUrlInvalid,
    isOffline,
    format,
    qualities,
    /** What is chosen for the current format, as far as the previewed video has it. */
    quality,
    offeredVideo,
    changeFormat,
    changeQuality,
    presets,
    pickPreset,
    playlist,
    isSubmitting,
    isBusy,
    isDownloadDisabled,
    isScheduling,
    setIsScheduling,
    startTime,
    setStartTime,
    start,
    startWithFormat,
    retry,
    retryAll,
  };
}

export type DownloadFormState = ReturnType<typeof useDownloadForm>;
