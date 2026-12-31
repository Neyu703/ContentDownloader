import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Image,
  ScrollView,
  View,
  Text,
  TextInput,
  Platform,
  useWindowDimensions,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { useShareIntent } from "expo-share-intent";
import * as Sharing from "expo-sharing";
import { useIsFocused, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { DEFAULT_FORMAT_PREFERENCE, loadFormatPreference, saveFormatPreference, type FormatPreference } from "../downloader/formatPreference";
import {
  type JobState,
  type MediaFormat,
  type PreviewPatch,
  type SetupState,
} from "../downloader/types";
import { Button, IconButton } from "../components/Button";
import { Dropdown } from "../components/Dropdown";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { JobRow, type JobRowActions } from "../components/JobRow";
import { Notice } from "../components/Notice";
import { PlaylistPickerModal } from "../components/PlaylistPickerModal";
import { ServerNotice } from "../components/ServerNotice";
import { ShareSheet, type SharedLink } from "../components/ShareSheet";
import { ThumbnailSaveButton } from "../components/ThumbnailSaveButton";
import { UndoBar } from "../components/UndoBar";
import { useDebugLog } from "../hooks/useDebugLog";
import { useStableActions } from "../hooks/useStableActions";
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
import { Reveal } from "../motion/Reveal";
import type { RootTabParamList } from "../navigation/types";
import { Segmented } from "../settings/Segmented";
import { useTopInset } from "../styles/useTopInset";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";

/** From this width on the form and the downloads stand side by side. */
const WIDE_LAYOUT_BREAKPOINT = 840;
/** The link field shows this many lines before it scrolls. */
const MAX_LINK_LINES = 5;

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
  const [formatPreference, setFormatPreference] = useState(DEFAULT_FORMAT_PREFERENCE);
  const { format, qualities } = formatPreference;
  const quality = qualities[format];
  const [sharedLink, setSharedLink] = useState<SharedLink | null>(null);
  const [jobs, setJobs] = useState<JobState[]>([]);
  // Cleared jobs are only hidden, so that this can be undone; they are removed with the next download.
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(new Set());
  // Downloads that were already there when this screen opened are just shown, later ones fold in.
  const initialJobIds = useRef<ReadonlySet<string> | null>(null);
  const urlInputRef = useRef<TextInput>(null);
  const [setup, setSetup] = useState<SetupState>({ phase: "ready", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const retryingIds = useRef(new Set<string>());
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
  // Decided by the width alone: if it depended on the downloads too, the form would jump with the first one.
  const isWide = useWindowDimensions().width >= WIDE_LAYOUT_BREAKPOINT;
  const topInset = useTopInset();

  useEffect(() => {
    return downloader.subscribe((nextJobs, nextSetup) => {
      initialJobIds.current ??= new Set(nextJobs.map((job) => job.id));
      setJobs(nextJobs);
      setSetup(nextSetup);
    });
  }, []);

  const { shareIntent, resetShareIntent } = useShareIntent();
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();

  // A link shared in from another app (Android only; the hook no-ops on web): the sheet offers to
  // start it, but nothing starts without a tap — the activity is exported, so any installed app can
  // fire this intent.
  useEffect(() => {
    const { webUrl } = shareIntent;
    if (!webUrl) return;
    setUrl(webUrl);
    navigation.navigate("Home");
    if (detectPlatformId(webUrl) !== null) setSharedLink({ url: webUrl, title: shareIntent.meta?.title ?? null });
    resetShareIntent();
  }, [shareIntent]);

  async function handleShareChoice(url: string, choice: MediaFormat) {
    setSharedLink(null);
    setSubmitError(null);
    handleFormatChange(choice);
    await handleSingleConvert(url, choice);
  }

  // Starts the form with whatever format/quality the user picked last time, instead of always
  // resetting to the hardcoded "Audio/320" default on every launch.
  useEffect(() => {
    loadFormatPreference().then(setFormatPreference);
  }, []);

  function changeFormatPreference(next: FormatPreference) {
    setFormatPreference(next);
    saveFormatPreference(next);
  }

  const handleFormatChange = (next: MediaFormat) => changeFormatPreference({ format: next, qualities });
  const handleQualityChange = (next: string) =>
    changeFormatPreference({ format, qualities: { ...qualities, [format]: next } });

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

  function handleClearUrl() {
    setUrl("");
    urlInputRef.current?.focus();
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

  async function handleSingleConvert(targetUrl: string, targetFormat = format) {
    if (PLAYLIST_URL_PATTERN.test(targetUrl)) {
      await startPlaylistFetch(targetUrl);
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
    <View style={[styles.panel, styles.form]}>
      {downloader.checkServer && <ServerNotice checkServer={downloader.checkServer} />}
      <Field>
        {(focusProps) => (
          <>
            <TextInput
              {...focusProps}
              ref={urlInputRef}
              style={[styles.fieldInput, styles.linkInput]}
              placeholder={translate("home.urlPlaceholder")}
              placeholderTextColor={colors.textFaint}
              value={url}
              onChangeText={setUrl}
              onKeyPress={handleUrlKeyPress}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
              numberOfLines={Platform.OS === "web" ? Math.min(url.split("\n").length, MAX_LINK_LINES) : undefined}
              accessibilityLabel={translate("home.urlAccessibilityLabel")}
            />
            {url === "" ? (
              <IconButton icon="clipboard-outline" label={translate("home.pasteAccessibilityLabel")} onPress={handlePaste} isTinted />
            ) : (
              <IconButton icon="close-circle" label={translate("home.clearUrl")} onPress={handleClearUrl} />
            )}
          </>
        )}
      </Field>

      <Reveal isOpen={urlValidation !== null}>
        {urlValidation && (
          <View style={styles.foldedBelow}>
            <Notice
              kind={urlValidation.platformId ? "success" : "error"}
              text={
                urlValidation.platformId
                  ? translate(urlValidation.isPlaylist ? "home.urlPlaylistDetected" : "home.urlRecognizedPlatform", {
                      platform: translate(`platforms.${urlValidation.platformId}`),
                    })
                  : translate("home.urlNotSupported")
              }
            />
          </View>
        )}
      </Reveal>
      {/* The placeholder has the size of the result, so only the first opening moves anything. */}
      <Reveal isOpen={preview !== null || (isPreviewLoading && !isUrlInvalid)}>
        <View style={[styles.previewCard, styles.foldedBelow]}>
          {preview?.info.thumbnail ? (
            <Image testID="preview-thumbnail" source={{ uri: preview.info.thumbnail }} style={styles.previewThumbnail} />
          ) : (
            <View style={styles.previewThumbnail} />
          )}
          <View style={styles.previewInfo}>
            {preview ? (
              <>
                <Text style={styles.previewTitle} numberOfLines={2}>
                  {displayTitle(preview.info.title)}
                </Text>
                {hasPositiveDuration(preview.info.duration) && (
                  <Text style={styles.previewMeta}>{formatDuration(preview.info.duration)}</Text>
                )}
              </>
            ) : (
              <Text style={styles.previewMeta}>{translate("home.searchingVideo")}</Text>
            )}
          </View>
        </View>
      </Reveal>
      <Reveal isOpen={Boolean(preview?.info.thumbnail)}>
        {preview?.info.thumbnail && (
          <ThumbnailSaveButton
            key={preview.url}
            video={{ url: preview.url, thumbnail: preview.info.thumbnail, title: preview.info.title }}
          />
        )}
      </Reveal>

      <View style={styles.formControls}>
        <Segmented
          label={translate("home.formatLabel")}
          options={formatOptions}
          value={format}
          onChange={handleFormatChange}
          scale={formScale}
        />
        <Dropdown
          label={translate("home.qualityLabel")}
          options={qualityOptions[format]}
          value={quality}
          onChange={handleQualityChange}
          scale={formScale}
        />
        <Button
          icon="download-outline"
          label={translate(
            isPlaylistLoading
              ? "home.downloadButtonPlaylistLoading"
              : isSubmitting
                ? "home.downloadButtonSubmitting"
                : "home.downloadButton"
          )}
          onPress={handleConvert}
          disabled={isDownloadDisabled}
          isBusy={isFormBusy}
          scale={formScale}
          style={{ minHeight: 50 * formScale }}
        />
      </View>
      <Reveal isOpen={submitError !== null}>
        <View style={styles.foldedBelow}>{submitError && <Notice kind="error" text={submitError} />}</View>
      </Reveal>
    </View>
  );

  const jobActions = useStableActions<JobRowActions>({
    onCancel: (job) => downloader.cancel(job.id),
    onRetry: handleRetry,
    onShare: handleShare,
    // Only offered where the downloader can save, see `canSave`.
    onSave: (job, filenameOverride) => downloader.saveToDownloads!(job, filenameOverride),
  });
  const groupStats = computeGroupStats(visibleJobs);

  const renderedJobs: ReactNode[] = [];
  const seenGroupIds = new Set<string>();
  // Cleared jobs stay in the list folded up, so that clearing and undoing both move smoothly.
  for (const job of jobs) {
    const isDismissed = dismissedIds.has(job.id);
    const stats = job.groupId && !isDismissed && !seenGroupIds.has(job.groupId) ? groupStats.get(job.groupId) : undefined;
    if (job.groupId && stats) {
      seenGroupIds.add(job.groupId);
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
      <JobRow
        key={job.id}
        job={job}
        now={now}
        isFirst={job.id === visibleJobs[0]?.id}
        isDismissed={isDismissed}
        startsOpen={Boolean(initialJobIds.current?.has(job.id))}
        isSharing={sharingId === job.id}
        canSave={Boolean(downloader.saveToDownloads)}
        actions={jobActions}
      />
    );
  }

  const jobsSection = (
    <View style={styles.panel}>
      <View style={styles.downloadsHeader}>
        <Text style={styles.downloadsTitle} accessibilityRole="header">
          {translate("home.downloadsTitle")}
        </Text>
        {hasFinishedJob && <Button kind="plain" label={translate("home.clearFinished")} onPress={handleClearFinished} />}
      </View>
      <View testID="job-list">{renderedJobs}</View>
      <Reveal isOpen={visibleJobs.length === 0} startsOpen>
        <EmptyState icon="cloud-download-outline" title={translate("home.empty")} hint={translate("home.emptyHint")} />
      </Reveal>
      <Reveal isOpen={dismissedCount > 0}>
        <View style={styles.downloadsFooter}>
          <UndoBar count={dismissedCount} onUndo={() => setDismissedIds(new Set())} />
        </View>
      </Reveal>
    </View>
  );

  const setupMessage = isSetupMessagePhase(setup.phase) && (
    <Notice kind={setup.phase === "failed" ? "error" : "info"} text={translate(setup.message, setup.messageParams)} />
  );
  const debugLogButton = downloader.getDebugLogFileUri && (
    <Button
      kind="plain"
      icon="bug-outline"
      label={translate(isSendingLog ? "home.debugLogPreparing" : "home.debugLogSend")}
      onPress={sendLog}
      isBusy={isSendingLog}
    />
  );
  const labelOf = (id: MediaFormat) => qualityOptions[id].find((option) => option.value === qualities[id])!.label;
  const contentStyle = [styles.homeContent, { paddingTop: 16 + topInset }];

  return (
    <View style={styles.home}>
      {isWide ? (
        <View style={styles.homeWide}>
          <ScrollView style={styles.homeWideForm} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
            {setupMessage}
            {formSection}
            {debugLogButton}
          </ScrollView>
          <ScrollView style={styles.homeWideDownloads} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
            {jobsSection}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
          {setupMessage}
          {formSection}
          {jobsSection}
          {debugLogButton}
        </ScrollView>
      )}
      {isDraggingLink && (
        <View style={styles.dropOverlay}>
          <Text style={styles.dropOverlayText}>{translate("home.dropLink")}</Text>
        </View>
      )}
      <ShareSheet
        link={sharedLink}
        lastFormat={format}
        qualityLabels={{ audio: labelOf("audio"), video: labelOf("video") }}
        onChoose={handleShareChoice}
        onClose={() => setSharedLink(null)}
      />
      <PlaylistPickerModal
        picker={playlistPicker}
        format={format}
        onToggleEntry={togglePlaylistEntry}
        onToggleAll={togglePlaylistSelectAll}
        onLoadMore={() => void loadMorePlaylistEntries()}
        onConfirm={() => void confirmPlaylistDownload()}
        onCancel={closePlaylistPicker}
      />
    </View>
  );
}
