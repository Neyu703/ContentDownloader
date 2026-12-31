import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Image,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  Platform,
  useWindowDimensions,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { useShareIntent } from "expo-share-intent";
import * as Sharing from "expo-sharing";
import { useIsFocused } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { loadFormatPreference, saveFormatPreference } from "../downloader/formatPreference";
import {
  type JobState,
  type MediaFormat,
  type PreviewPatch,
  type SetupState,
} from "../downloader/types";
import { Dropdown } from "../components/Dropdown";
import { Icon } from "../components/Icon";
import { JobCard } from "../components/JobCard";
import { PlaylistPickerModal } from "../components/PlaylistPickerModal";
import { ServerNotice } from "../components/ServerNotice";
import { ThumbnailSaveButton } from "../components/ThumbnailSaveButton";
import { UndoBar } from "../components/UndoBar";
import { useDebugLog } from "../hooks/useDebugLog";
import { usePreview } from "../hooks/usePreview";
import { usePlaylistPicker, type SubmitFn } from "../hooks/usePlaylistPicker";
import { useWebLinkIntake } from "../hooks/useWebLinkIntake";
import { detectPlatformId, type PlatformId } from "../lib/platformDetection";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import {
  formatDuration,
  hasPositiveDuration,
  isFinishedPhase,
  isSetupMessagePhase,
  mimeTypeForExt,
  parseUrlLines,
  PLAYLIST_URL_PATTERN,
  sanitizeFilename,
  toFileUri,
} from "../lib/format";
import { displayTitle } from "../lib/title";
import { useStyles } from "../styles/useStyles";
import { withFeedback } from "../styles/interactive";
import { useTheme } from "../theme/ThemeContext";

// Above this window width (tablet landscape / desktop), form and job list switch from stacked to side-by-side.
const WIDE_LAYOUT_BREAKPOINT = 700;
// Web only: below this window height the form and the job list no longer both fit into the card.
const LOW_WINDOW_HEIGHT = 600;

interface QualityOption {
  value: string;
  label: string;
}

interface UrlValidation {
  platformId: PlatformId | null;
  isPlaylist: boolean;
}

/**
 * Live feedback for the URL field, evaluated on every keystroke/paste — null while the field is
 * empty or holds multiple lines (batch paste keeps its own per-line reporting via handleBatchConvert).
 */
function classifySingleLineUrl(lines: string[]): UrlValidation | null {
  if (lines.length !== 1) return null;
  const targetUrl = lines[0];
  return { platformId: detectPlatformId(targetUrl), isPlaylist: PLAYLIST_URL_PATTERN.test(targetUrl) };
}

/**
 * Web only: plain Enter in the URL field starts the download (chat-style), Shift+Enter still
 * inserts a newline for typing a batch by hand. Native soft keyboards keep their newline Enter.
 */
function isSubmitKeyPress(event: NativeSyntheticEvent<TextInputKeyPressEventData & { shiftKey?: boolean }>): boolean {
  return Platform.OS === "web" && event.nativeEvent.key === "Enter" && !event.nativeEvent.shiftKey;
}

const DEFAULT_QUALITY: Record<MediaFormat, string> = {
  audio: "320",
  video: "best",
};

/**
 * Tallies each playlist group's done/total counts in one pass, so consecutive jobs sharing a
 * groupId get one summary header above their cards instead of each card repeating the playlist title.
 */
function computeGroupStats(jobs: JobState[]): Map<string, { total: number; done: number }> {
  const groupStats = new Map<string, { total: number; done: number }>();
  for (const job of jobs) {
    if (!job.groupId) continue;
    const stats = groupStats.get(job.groupId) ?? { total: 0, done: 0 };
    stats.total += 1;
    if (job.phase === "done") stats.done += 1;
    groupStats.set(job.groupId, stats);
  }
  return groupStats;
}

/** Ticks every second while any job is active, purely to keep "vor Xs" / elapsed labels live. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export function HomeScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const { preferences } = useDisplayPreferences();
  const formScale = SIZE_SCALE_FACTORS[preferences.formSize];
  const [url, setUrl] = useState("");
  const [format, setFormat] = useState<MediaFormat>("audio");
  const [quality, setQuality] = useState(DEFAULT_QUALITY.audio);
  const [jobs, setJobs] = useState<JobState[]>([]);
  // Cleared jobs are only hidden, so that this can be undone; they are removed with the next download.
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(new Set());
  const urlInputRef = useRef<TextInput>(null);
  const [setup, setSetup] = useState<SetupState>({ phase: "ready", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const retryingIds = useRef(new Set<string>());
  const [isUrlFocused, setIsUrlFocused] = useState(false);
  const { isSendingLog, sendLog } = useDebugLog(setSubmitError);
  const { preview, isPreviewLoading, getPendingInfo } = usePreview(url);
  const urlLines = useMemo(() => parseUrlLines(url), [url]);
  const urlValidation = useMemo(() => classifySingleLineUrl(urlLines), [urlLines]);
  const isUrlInvalid = urlValidation !== null && urlValidation.platformId === null;

  // Re-render on every keystroke and every 1s progress tick (via useNow below) — memoized so
  // these option lists only rebuild when the language actually changes.
  const formatOptions: { value: MediaFormat; label: string }[] = useMemo(
    () => [
      { value: "audio", label: translate("home.formatAudio") },
      { value: "video", label: translate("home.formatVideo") },
    ],
    [translate]
  );
  const qualityOptions: Record<MediaFormat, QualityOption[]> = useMemo(
    () => ({
      audio: [
        { value: "128", label: translate("home.audioQuality128") },
        { value: "192", label: translate("home.audioQuality192") },
        { value: "320", label: translate("home.audioQuality320") },
        { value: "m4a", label: translate("home.audioQualityM4a") },
        { value: "opus", label: translate("home.audioQualityOpus") },
        { value: "flac", label: translate("home.audioQualityFlac") },
      ],
      video: [
        { value: "360", label: translate("home.videoQuality360") },
        { value: "480", label: translate("home.videoQuality480") },
        { value: "720", label: translate("home.videoQuality720") },
        { value: "1080", label: translate("home.videoQuality1080") },
        { value: "best", label: translate("home.videoQualityBest") },
      ],
    }),
    [translate]
  );

  const {
    playlistPicker,
    isPlaylistLoading,
    startPlaylistFetch,
    togglePlaylistEntry,
    togglePlaylistSelectAll,
    loadMorePlaylistEntries,
    confirmPlaylistDownload,
    closePlaylistPicker,
  } = usePlaylistPicker({
    format,
    quality,
    submit,
    setSubmitError,
    onUrlConsumed: () => setUrl(""),
    translate,
  });

  const visibleJobs = jobs.filter((j) => !dismissedIds.has(j.id));
  const dismissedCount = jobs.length - visibleJobs.length;
  const hasActiveJob = visibleJobs.some((j) => !isFinishedPhase(j.phase));
  const hasFinishedJob = visibleJobs.some((j) => isFinishedPhase(j.phase));
  const now = useNow(hasActiveJob);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isLowWindow = Platform.OS === "web" && windowHeight < LOW_WINDOW_HEIGHT;
  // Two-column layout only pays off once there's actually a job list to put next to the form.
  const useTwoColumnLayout = windowWidth >= WIDE_LAYOUT_BREAKPOINT && jobs.length > 0;

  useEffect(() => {
    return downloader.subscribe((nextJobs, nextSetup) => {
      setJobs(nextJobs);
      setSetup(nextSetup);
    });
  }, []);

  const { shareIntent, resetShareIntent } = useShareIntent();

  // A link shared in from another app (Android only; the hook no-ops on web): prefilled, never
  // auto-started — the activity is exported, so any installed app can fire this intent.
  useEffect(() => {
    if (!shareIntent.webUrl) return;
    setUrl(shareIntent.webUrl);
    resetShareIntent();
  }, [shareIntent]);

  // Starts the form with whatever format/quality the user picked last time, instead of always
  // resetting to the hardcoded "Audio/320" default on every launch.
  useEffect(() => {
    loadFormatPreference().then((preference) => {
      if (!preference) return;
      setFormat(preference.format);
      setQuality(preference.quality);
    });
  }, []);

  function handleFormatChange(next: MediaFormat) {
    const nextQuality = DEFAULT_QUALITY[next];
    setFormat(next);
    setQuality(nextQuality);
    saveFormatPreference({ format: next, quality: nextQuality });
  }

  function handleQualityChange(next: string) {
    setQuality(next);
    saveFormatPreference({ format, quality: next });
  }

  const isFocused = useIsFocused();
  const isDraggingLink = useWebLinkIntake(isFocused, (links) => {
    setUrl(links);
    // So that Enter starts the download right away.
    urlInputRef.current?.focus();
  });

  function handleClearFinished() {
    setDismissedIds(new Set(jobs.filter((j) => isFinishedPhase(j.phase)).map((j) => j.id)));
  }

  function removeDismissedJobs() {
    dismissedIds.forEach((id) => downloader.removeJob(id));
    setDismissedIds(new Set());
  }

  async function handlePaste() {
    const text = await Clipboard.getStringAsync();
    if (text) setUrl(text.trim());
  }

  async function submit(
    targetUrl: string,
    targetFormat: MediaFormat,
    targetQuality: string,
    info: (PreviewPatch & { groupId?: string | null; groupTitle?: string | null }) | null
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
        groupId: info?.groupId,
        groupTitle: info?.groupTitle,
      });
      removeDismissedJobs();
      return jobId;
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : translate("home.downloadFailed"));
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }

  // Only reachable while isDownloadDisabled is false (button + Enter handler both gate on it).
  async function handleConvert() {
    // Cleared once per run, so a failure inside a batch stays visible.
    setSubmitError(null);
    if (urlLines.length === 1) {
      await handleSingleConvert(urlLines[0]);
      return;
    }
    await handleBatchConvert(urlLines);
  }

  async function handleSingleConvert(targetUrl: string) {
    if (PLAYLIST_URL_PATTERN.test(targetUrl)) {
      await startPlaylistFetch(targetUrl);
      return;
    }

    setUrl("");

    // Starts the job right away with whatever preview info is already resolved; title/duration/
    // thumbnail are patched in afterwards if they weren't ready yet, so a slow yt-dlp lookup never
    // delays the actual download start.
    const immediateInfo = preview?.url === targetUrl ? preview.info : null;
    const jobId = await submit(targetUrl, format, quality, immediateInfo);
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
  async function handleBatchConvert(lines: string[]) {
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
      setSubmitError(translate("home.unsupportedLinksKept", { count: unsupportedCount }));
    } else if (playlistCount > 0) {
      setSubmitError(translate("home.playlistLinksSkipped", { count: playlistCount }));
    }
  }

  async function handleRetry(job: JobState) {
    // The old card stays until the new job is accepted, so it can be pressed again meanwhile.
    if (retryingIds.current.has(job.id)) return;
    retryingIds.current.add(job.id);
    setSubmitError(null);
    if (await submit(job.url, job.format, job.quality, job)) downloader.removeJob(job.id);
    retryingIds.current.delete(job.id);
  }

  async function handleShare(job: JobState, filenameOverride?: string) {
    if (!job.result) return;
    setSharingId(job.id);
    try {
      if (Platform.OS === "web") {
        setSubmitError(null);
        try {
          // Navigating to a file the server no longer has would replace the whole app with its error.
          if (downloader.checkResult && !(await downloader.checkResult(job))) return;
          const name = sanitizeFilename(filenameOverride ?? displayTitle(job.title) ?? "download");
          const [downloadUrl] = job.result.split("?");
          window.location.href = `${downloadUrl}?name=${encodeURIComponent(name)}`;
        } catch (err) {
          setSubmitError((err as Error).message);
        }
        return;
      }
      const fileUri = toFileUri(job.result);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: mimeTypeForExt(job.ext),
          dialogTitle: sanitizeFilename(filenameOverride ?? displayTitle(job.title) ?? "download"),
        });
      }
    } finally {
      setSharingId(null);
    }
  }

  const isFormBusy = isSubmitting || isPlaylistLoading;
  // Greyed out until there's something valid to download, instead of a live button that silently no-ops.
  const isDownloadDisabled = isFormBusy || isUrlInvalid || urlLines.length === 0;

  function handleUrlKeyPress(event: NativeSyntheticEvent<TextInputKeyPressEventData>) {
    if (!isSubmitKeyPress(event)) return;
    event.preventDefault();
    if (!isDownloadDisabled) handleConvert();
  }

  const formSection = (
    <>
      {downloader.checkServer && <ServerNotice checkServer={downloader.checkServer} />}
      <View style={styles.urlRow}>
        <TextInput
          ref={urlInputRef}
          style={[styles.urlInput, isUrlFocused && styles.urlInputFocused]}
          placeholder={translate("home.urlPlaceholder")}
          placeholderTextColor={colors.textFaint}
          value={url}
          onChangeText={setUrl}
          onKeyPress={handleUrlKeyPress}
          onFocus={() => setIsUrlFocused(true)}
          onBlur={() => setIsUrlFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
          accessibilityLabel={translate("home.urlAccessibilityLabel")}
        />
        <Pressable
          style={withFeedback(styles, styles.pasteButton)}
          onPress={handlePaste}
          accessibilityLabel={translate("home.pasteAccessibilityLabel")}
          accessibilityRole="button"
        >
          <Icon name="clipboard-outline" size={22} color={colors.onSecondary} />
        </Pressable>
      </View>

      {urlValidation && (
        <Text style={[styles.searchMessage, urlValidation.platformId ? styles.successText : styles.errorText]}>
          {urlValidation.platformId
            ? translate(urlValidation.isPlaylist ? "home.urlPlaylistDetected" : "home.urlRecognizedPlatform", {
                platform: translate(`platforms.${urlValidation.platformId}`),
              })
            : translate("home.urlNotSupported")}
        </Text>
      )}
      {isPlaylistLoading && <Text style={styles.searchMessage}>{translate("home.loadingPlaylist")}</Text>}
      {isPreviewLoading && !preview && !isUrlInvalid && (
        <Text style={styles.searchMessage}>{translate("home.searchingVideo")}</Text>
      )}
      {preview && (
        <View style={styles.previewCard}>
          {preview.info.thumbnail && (
            <Image testID="preview-thumbnail" source={{ uri: preview.info.thumbnail }} style={styles.previewThumbnail} />
          )}
          <View style={styles.previewInfo}>
            <Text style={styles.previewTitle} numberOfLines={2}>
              {displayTitle(preview.info.title)}
            </Text>
            {hasPositiveDuration(preview.info.duration) && (
              <Text style={styles.previewMeta}>{formatDuration(preview.info.duration)}</Text>
            )}
          </View>
        </View>
      )}
      {preview?.info.thumbnail && (
        <ThumbnailSaveButton
          key={preview.url}
          video={{ url: preview.url, thumbnail: preview.info.thumbnail, title: preview.info.title }}
        />
      )}

      <View style={styles.optionsRow}>
        <View style={styles.optionsCol}>
          <Text style={styles.label}>{translate("home.formatLabel")}</Text>
          <Dropdown label={translate("home.formatLabel")} options={formatOptions} value={format} onChange={handleFormatChange} scale={formScale} />
        </View>
        <View style={styles.optionsCol}>
          <Text style={styles.label}>{translate("home.qualityLabel")}</Text>
          <Dropdown label={translate("home.qualityLabel")} options={qualityOptions[format]} value={quality} onChange={handleQualityChange} scale={formScale} />
        </View>
      </View>

      <Pressable
        style={withFeedback(styles, [styles.downloadFormButton, isDownloadDisabled && styles.buttonDisabled])}
        onPress={handleConvert}
        disabled={isDownloadDisabled}
        accessibilityRole="button"
      >
        <Text style={styles.downloadFormButtonText}>
          {isPlaylistLoading
            ? translate("home.downloadButtonPlaylistLoading")
            : isSubmitting
              ? translate("home.downloadButtonSubmitting")
              : translate("home.downloadButton")}
        </Text>
      </Pressable>
      {submitError && (
        <Text style={[styles.errorText, styles.submitError]} accessibilityRole="alert">
          {submitError}
        </Text>
      )}
    </>
  );

  const groupStats = computeGroupStats(visibleJobs);

  const renderedJobs: ReactNode[] = [];
  const seenGroupIds = new Set<string>();
  for (const job of visibleJobs) {
    if (job.groupId && !seenGroupIds.has(job.groupId)) {
      seenGroupIds.add(job.groupId);
      const stats = groupStats.get(job.groupId)!;
      renderedJobs.push(
        <Text key={`group-${job.groupId}`} style={styles.groupHeader}>
          {translate("home.groupProgress", {
            title: displayTitle(job.groupTitle) ?? translate("home.defaultPlaylistTitle"),
            done: stats.done,
            total: stats.total,
          })}
        </Text>
      );
    }
    renderedJobs.push(
      <JobCard
        key={job.id}
        job={job}
        now={now}
        onCancel={() => downloader.cancel(job.id)}
        onRetry={() => handleRetry(job)}
        onShare={(filenameOverride) => handleShare(job, filenameOverride)}
        isSharing={sharingId === job.id}
        onSave={
          downloader.saveToDownloads
            ? (filenameOverride) => downloader.saveToDownloads!(job, filenameOverride)
            : undefined
        }
      />
    );
  }

  const jobsSection = jobs.length > 0 && (
    <>
      {hasFinishedJob && (
        <Pressable
          style={withFeedback(styles, [styles.linkButton, useTwoColumnLayout && styles.linkFlushTop])}
          onPress={handleClearFinished}
          accessibilityRole="button"
        >
          <Text style={styles.linkText}>{translate("home.clearFinished")}</Text>
        </Pressable>
      )}
      <ScrollView
        testID="job-list"
        style={[
          styles.jobList,
          useTwoColumnLayout && !hasFinishedJob && styles.flushTop,
          isLowWindow && styles.contentHeight,
        ]}
      >
        {renderedJobs}
      </ScrollView>
      {dismissedCount > 0 && <UndoBar count={dismissedCount} onUndo={() => setDismissedIds(new Set())} />}
    </>
  );

  return (
    <View style={styles.page}>
      <View
        style={[
          styles.card,
          styles.cardHome,
          useTwoColumnLayout && styles.cardWide,
          isLowWindow && styles.cardLowWindow,
        ]}
      >
        {isSetupMessagePhase(setup.phase) && (
          <Text style={[styles.searchMessage, setup.phase === "failed" && styles.errorText]}>
            {translate(setup.message, setup.messageParams)}
          </Text>
        )}

        {downloader.getDebugLogFileUri && (
          <Pressable
            style={withFeedback(styles, styles.linkButton)}
            onPress={sendLog}
            disabled={isSendingLog}
            accessibilityRole="button"
          >
            <Text style={styles.linkText}>{isSendingLog ? translate("home.debugLogPreparing") : translate("home.debugLogSend")}</Text>
          </Pressable>
        )}

        {useTwoColumnLayout ? (
          <View style={[styles.twoColumnRow, isLowWindow && styles.contentHeight]}>
            <View style={styles.twoColumnLeft}>{formSection}</View>
            <View style={styles.twoColumnRight}>{jobsSection}</View>
          </View>
        ) : (
          <>
            {formSection}
            {jobsSection}
          </>
        )}
      </View>
      {isDraggingLink && (
        <View style={styles.dropOverlay}>
          <Text style={styles.dropOverlayText}>{translate("home.dropLink")}</Text>
        </View>
      )}
      <PlaylistPickerModal
        picker={playlistPicker}
        format={format}
        onToggleEntry={togglePlaylistEntry}
        onToggleAll={togglePlaylistSelectAll}
        onLoadMore={loadMorePlaylistEntries}
        onConfirm={confirmPlaylistDownload}
        onCancel={closePlaylistPicker}
      />
    </View>
  );
}
