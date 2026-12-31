import { useEffect, useState } from "react";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useShareIntent } from "expo-share-intent";
import { useIsFocused, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { QUALITY_OPTIONS } from "../downloader/mediaOptions";
import type { MediaFormat } from "../downloader/types";
import { Button } from "../components/Button";
import { DownloadForm } from "../components/DownloadForm";
import { JobList } from "../components/JobList";
import type { JobRowActions } from "../components/JobRow";
import { Notice } from "../components/Notice";
import { PlaylistPickerModal } from "../components/PlaylistPickerModal";
import { PairingSheet } from "../components/PairingSheet";
import { PlaylistQuestion } from "../components/PlaylistQuestion";
import { ShareSheet, type SharedLink } from "../components/ShareSheet";
import { UpdateNotice } from "../components/UpdateNotice";
import { useDebugLog } from "../hooks/useDebugLog";
import { useDownloadForm } from "../hooks/useDownloadForm";
import { useJobList } from "../hooks/useJobList";
import { useJobShare } from "../hooks/useJobShare";
import { useStableActions } from "../hooks/useStableActions";
import { useWebLinkIntake } from "../hooks/useWebLinkIntake";
import { isSetupMessagePhase } from "../lib/format";
import { findLinks } from "../lib/links";
import { detectPlatformId } from "../lib/platformDetection";
import { displayTitle } from "../lib/title";
import type { RootTabParamList } from "../navigation/types";
import { useTopInset } from "../styles/useTopInset";
import { useStyles } from "../styles/useStyles";

/** From this width on the form and the downloads stand side by side. */
const WIDE_LAYOUT_BREAKPOINT = 840;

export function HomeScreen() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [sharedLink, setSharedLink] = useState<SharedLink | null>(null);
  const list = useJobList();
  const form = useDownloadForm({ setError, onStarted: list.removeDismissed });
  const { sharingId, shareJob } = useJobShare(setError);
  const { isSendingLog, sendLog } = useDebugLog(setError);
  // Decided by the width alone: if it depended on the downloads too, the form would jump with the first one.
  const isWide = useWindowDimensions().width >= WIDE_LAYOUT_BREAKPOINT;
  const topInset = useTopInset();

  const { shareIntent, resetShareIntent } = useShareIntent();
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();

  // Links shared in from another app (Android only; the hook no-ops on web): the sheet offers to
  // start them, but nothing starts without a tap — the activity is exported, so any installed app can
  // fire this intent.
  useEffect(() => {
    // Not `webUrl`, which is only the first link of the shared text.
    const links = findLinks(shareIntent.text ?? "");
    if (links.length === 0) return;
    links.forEach(form.addLink);
    navigation.navigate("Home");
    const supported = links.find((link) => detectPlatformId(link) !== null);
    if (supported) setSharedLink({ url: supported, title: shareIntent.meta?.title ?? null });
    resetShareIntent();
  }, [shareIntent]);

  async function handleShareChoice(format: MediaFormat) {
    setSharedLink(null);
    await form.startWithFormat(format);
  }

  const isFocused = useIsFocused();
  const isDraggingLink = useWebLinkIntake(isFocused, (links) => {
    form.setUrl(links);
    // So that Enter starts the download right away.
    form.inputRef.current?.focus();
  });

  /** A server that is gone or too old is the only thing that can go wrong here. */
  function changeJob(change: Promise<void>) {
    setError(null);
    change.catch((err: Error) => setError(err.message));
  }

  const jobActions = useStableActions<JobRowActions>({
    onCancel: (job) => downloader.cancel(job.id),
    onPause: (job) => changeJob(downloader.pause(job.id)),
    onResume: (job) => changeJob(downloader.resume(job.id)),
    onMoveToFront: (job) => changeJob(downloader.moveToFront(job.id)),
    onRetry: form.retry,
    onShare: shareJob,
    // Only offered where the downloader can save, see `canSave`.
    onSave: (job, filenameOverride) => downloader.saveToDownloads!(job, filenameOverride),
  });

  const formSection = <DownloadForm form={form} error={error} />;
  const jobsSection = <JobList list={list} sharingId={sharingId} actions={jobActions} onRetryAll={form.retryAll} />;
  const hasSetupFailed = list.setup.phase === "failed";
  const setupMessage = isSetupMessagePhase(list.setup.phase) && (
    <View>
      <Notice kind={hasSetupFailed ? "error" : "info"} text={translate(list.setup.message, list.setup.messageParams)} />
      {hasSetupFailed && downloader.retrySetup && (
        <Button kind="plain" icon="refresh" label={translate("jobCard.tryAgain")} onPress={() => void downloader.retrySetup!()} />
      )}
    </View>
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
  const labelOf = (format: MediaFormat) =>
    translate(QUALITY_OPTIONS[format].find((option) => option.value === form.qualities[format])!.labelKey);
  const contentStyle = [styles.homeContent, { paddingTop: 16 + topInset }];

  return (
    <View style={styles.home}>
      {isWide ? (
        <View style={styles.homeWide}>
          <ScrollView style={styles.homeWideForm} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
            {setupMessage}
            {formSection}
            <UpdateNotice />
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
          <UpdateNotice />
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
        linkCount={form.linkCount}
        lastFormat={form.format}
        qualityLabels={{ audio: labelOf("audio"), video: labelOf("video") }}
        onChoose={handleShareChoice}
        onClose={() => setSharedLink(null)}
      />
      {downloader.pairDevice && <PairingSheet />}
      <PlaylistQuestion
        isOpen={form.ambiguousLink !== null}
        videoTitle={form.preview ? displayTitle(form.preview.info.title) : null}
        onChoose={(choice) => void form.resolveAmbiguousLink(choice)}
        onClose={form.dismissAmbiguousLink}
      />
      <PlaylistPickerModal
        picker={form.playlist.playlistPicker}
        format={form.format}
        onToggleEntry={form.playlist.togglePlaylistEntry}
        onToggleAll={form.playlist.togglePlaylistSelectAll}
        onToggleSkipKnown={form.playlist.toggleSkipKnown}
        onSelectOnly={form.playlist.selectOnlyPlaylistEntries}
        onLoadMore={() => void form.playlist.loadMorePlaylistEntries()}
        onConfirm={() => void form.playlist.confirmPlaylistDownload()}
        onCancel={form.playlist.closePlaylistPicker}
      />
    </View>
  );
}
