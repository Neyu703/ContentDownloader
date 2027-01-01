import { useEffect, useState } from "react";
import { Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useShareIntent } from "expo-share-intent";
import { useIsFocused, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import { QUALITY_OPTIONS } from "../downloader/mediaOptions";
import type { MediaFormat } from "../downloader/types";
import { DownloadForm } from "../components/DownloadForm";
import { JobList } from "../components/JobList";
import type { JobRowActions } from "../components/JobRow";
import { PlaylistPickerModal } from "../components/PlaylistPickerModal";
import { PairingSheet } from "../components/PairingSheet";
import { PlaylistQuestion } from "../components/PlaylistQuestion";
import { ReportButton } from "../components/ReportButton";
import { ShareSheet, type SharedLink } from "../components/ShareSheet";
import { UpdateNotice } from "../components/UpdateNotice";
import { countColumns, useDesktop } from "../hooks/useDesktop";
import { useDownloadForm } from "../hooks/useDownloadForm";
import { useHomeScroll } from "../hooks/useHomeScroll";
import { useIncomingLink } from "../hooks/useIncomingLink";
import { useJobList } from "../hooks/useJobList";
import { useJobShare } from "../hooks/useJobShare";
import { useStableActions } from "../hooks/useStableActions";
import { useWebLinkIntake } from "../hooks/useWebLinkIntake";
import { useWidgetLink } from "../hooks/useWidgetLink";
import { isSetupMessagePhase } from "../lib/format";
import { findLinks } from "../lib/links";
import { detectPlatformId } from "../lib/platformDetection";
import { displayTitle } from "../lib/title";
import type { RootTabParamList } from "../navigation/types";
import { useTopInset } from "../styles/useInsets";
import { useStyles } from "../styles/useStyles";

/** A scroll view that is switched off swallows every swipe in a browser, where one without overflow is in nobody's way. */
const canScroll = (isItsTurn: boolean) => isItsTurn || Platform.OS === "web";

/** From this width on the form and the downloads stand side by side. */
const WIDE_LAYOUT_BREAKPOINT = 840;
/** From here on two downloads fit next to each other beside the form. */
const TWO_COLUMNS_BREAKPOINT = 1240;
/** On a desktop the form keeps its width and the downloads get the rest, minus both paddings. */
const DESKTOP_FORM_SPACE = 468;
const DESKTOP_COLUMN_WIDTH = 360;
const DESKTOP_MAX_COLUMNS = 4;

export function HomeScreen() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [sharedLink, setSharedLink] = useState<SharedLink | null>(null);
  const list = useJobList();
  const form = useDownloadForm({ setError, onStarted: list.removeDismissed });
  const { sharingId, shareJob } = useJobShare(setError);
  // Decided by the width alone: if it depended on the downloads too, the form would jump with the first one.
  const { width, fontScale } = useWindowDimensions();
  const isWide = width >= WIDE_LAYOUT_BREAKPOINT;
  // Large text needs the whole width for one download.
  const { isDesktop, contentWidth } = useDesktop();
  const columns = isDesktop
    ? countColumns(contentWidth - DESKTOP_FORM_SPACE, DESKTOP_COLUMN_WIDTH, fontScale, DESKTOP_MAX_COLUMNS)
    : width / fontScale >= TWO_COLUMNS_BREAKPOINT ? 2 : 1;
  const hasTwoColumns = !isDesktop && columns === 2;
  const scroll = useHomeScroll(isWide);
  const topInset = useTopInset();

  const { shareIntent, resetShareIntent } = useShareIntent();
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();

  // Links shared in from another app (Android only; the hook no-ops on web): the sheet offers to
  // start them, but nothing starts without a tap — the activity is exported, so any installed app can
  // fire this intent.
  useEffect(() => {
    // Not `webUrl`, which is only the first link of the shared text.
    if (offerLinks(shareIntent.text ?? "", shareIntent.meta?.title ?? null)) resetShareIntent();
  }, [shareIntent]);

  // The widget asks for the copied link in the same way.
  useWidgetLink((text) => {
    navigation.navigate("Home");
    setError(offerLinks(text, null) ? null : translate("home.noLinkFound"));
  });

  /** Puts the links of a text into the field and offers to start them. Returns false if there are none. */
  function offerLinks(text: string, title: string | null): boolean {
    const links = findLinks(text);
    if (links.length === 0) return false;
    links.forEach(form.addLink);
    navigation.navigate("Home");
    const supported = links.find((link) => detectPlatformId(link) !== null);
    if (supported) setSharedLink({ url: supported, title });
    return true;
  }

  async function handleShareChoice(format: MediaFormat) {
    setSharedLink(null);
    await form.startWithFormat(format);
  }

  // What the bookmark or another app hands to the web app.
  useIncomingLink((links) => {
    form.setUrl(links);
    navigation.navigate("Home");
  });

  const isFocused = useIsFocused();
  const isDraggingLink = useWebLinkIntake(isFocused, (links) => {
    form.setUrl(links);
    // So that Enter starts the download right away.
    form.inputRef.current?.focus();
  });

  /** Says above the list what went wrong, such as a server that is gone or a file that no app can open. */
  function changeJob(change: Promise<void>) {
    setError(null);
    change.catch((err: Error) => setError(err.message));
  }

  const jobActions = useStableActions<JobRowActions>({
    onCancel: (job) => downloader.cancel(job.id),
    onPause: (job) => changeJob(downloader.pause(job.id)),
    onResume: (job) => changeJob(downloader.resume(job.id)),
    onMoveToFront: (job) => changeJob(downloader.moveToFront(job.id)),
    // Only Android lets downloads wait for Wi-Fi.
    onAllowMobileData: (job) => changeJob(downloader.allowMobileData!(job.id)),
    onRetry: form.retry,
    onSchedule: (job, startAt) => changeJob(downloader.schedule(job.id, startAt)),
    onShare: shareJob,
    onOpen: (job) => changeJob(downloader.openFile(job)),
    onDismiss: (job) => list.dismiss([job]),
    // Only offered where the downloader can save, see `canSave`.
    onSave: (job, filenameOverride) => downloader.saveToDownloads!(job, filenameOverride),
  });

  const hasSetupFailed = list.setup.phase === "failed";
  const setupMessage = isSetupMessagePhase(list.setup.phase) && (
    <View>
      <Notice tone={hasSetupFailed ? "error" : "info"}>{translate(list.setup.message, list.setup.messageParams)}</Notice>
      {hasSetupFailed && downloader.retrySetup && (
        <View style={styles.jobErrorActions}>
          <Button variant="plain" icon="refresh" onClick={() => void downloader.retrySetup!()}>
            {translate("jobCard.tryAgain")}
          </Button>
          <ReportButton />
        </View>
      )}
    </View>
  );
  const labelOf = (format: MediaFormat) =>
    translate(QUALITY_OPTIONS[format].find((option) => option.value === form.qualities[format])!.labelKey);
  const contentStyle = [styles.homeContent, { paddingTop: 16 + topInset }];

  return (
    <View style={styles.home}>
      {/* The same elements in both layouts, so that turning a tablet loses nothing that is open or typed in. */}
      <ScrollView
        {...scroll.page}
        style={styles.homePage}
        contentContainerStyle={isWide ? styles.homeWide : contentStyle}
        scrollEnabled={canScroll(!isWide)}
        keyboardShouldPersistTaps="handled"
      >
        <ScrollView
          {...scroll.form}
          style={isWide ? styles.homeWideForm : styles.homeSection}
          contentContainerStyle={isWide ? contentStyle : styles.homeSectionContent}
          scrollEnabled={canScroll(isWide)}
          keyboardShouldPersistTaps="handled"
        >
          {setupMessage}
          <DownloadForm form={form} error={error} />
          <UpdateNotice />
        </ScrollView>
        <ScrollView
          {...scroll.downloads}
          style={isWide ? [styles.homeWideDownloads, hasTwoColumns && styles.homeTwoColumns, isDesktop && styles.homeDesktopDownloads] : styles.homeSection}
          contentContainerStyle={
            isWide
              ? [contentStyle, hasTwoColumns && styles.homeTwoColumns, isDesktop && styles.homeDesktopContent]
              : styles.homeSectionContent
          }
          scrollEnabled={canScroll(isWide)}
          keyboardShouldPersistTaps="handled"
        >
          <JobList
            list={list}
            sharingId={sharingId}
            actions={jobActions}
            onRetryAll={form.retryAll}
            onSaveZip={(jobs, title) => changeJob(downloader.saveAsZip!(jobs, title))}
            columns={columns}
            fillsHeight={isDesktop}
          />
        </ScrollView>
      </ScrollView>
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
        onFollow={form.playlist.followPlaylist}
        onCancel={form.playlist.closePlaylistPicker}
      />
    </View>
  );
}
