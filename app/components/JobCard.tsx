import { useRef, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Fold, IconButton, ListRow, Notice, ProgressBar, withFeedback } from "@neyu703/react-lib/native";
import type { JobPhase, JobState } from "../downloader/types";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import { useJobSave } from "../hooks/useJobSave";
import {
  estimateAudioSizeMB,
  formatDuration,
  formatElapsed,
  formatMB,
  formatSecondsShort,
  hasPositiveDuration,
  isActivePhase,
  isFinishedPhase,
} from "../lib/format";
import { describeStart } from "../lib/startTime";
import { displayTitle } from "../lib/title";
import { wholeOf } from "../lib/tracks";
import { Pop } from "../motion/Pop";
import { Turn } from "../motion/Turn";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon, type IconName } from "./Icon";
import { JobError } from "./JobError";
import { MediaActionsSheet } from "./MediaActionsSheet";
import { ScheduleSheet } from "./ScheduleSheet";
import { TagSheet } from "./TagSheet";
import { ThumbnailSaveButton } from "./ThumbnailSaveButton";

// No fresh line from yt-dlp for this long: the job is still alive, YouTube is just slow to answer.
const STALL_HINT_MS = 20_000;
// These have nothing to report, however long they take.
const SILENT_PHASES: readonly JobPhase[] = ["queued", "waiting"];
const PAUSABLE_PHASES: readonly JobPhase[] = ["fetching_info", "waiting", "downloading"];

export function JobCard({
  job,
  now,
  onCancel,
  onPause,
  onResume,
  onMoveToFront,
  onAllowMobileData,
  onRetry,
  onSchedule,
  onShare,
  isSharing,
  isPreparing,
  onOpen,
  onDismiss,
  onSave,
}: {
  job: JobState;
  now: number;
  onCancel: () => void;
  onPause: () => void;
  onResume: () => void;
  /** Only set for a download that waits behind another one. */
  onMoveToFront?: () => void;
  /** Offered while it waits for Wi-Fi. */
  onAllowMobileData?: () => void;
  onRetry: () => void;
  /** Moves the start of a scheduled one, or starts it now with null. */
  onSchedule: (startAt: number | null) => void;
  /** `filenameOverride` is set once the user edits the title field below, before it's finished (see `customName`). */
  onShare: (filenameOverride?: string) => void;
  isSharing: boolean;
  /** yt-dlp is not ready yet, so a queued download waits for that. */
  isPreparing?: boolean;
  onOpen: () => void;
  /** Takes a finished one off the list. */
  onDismiss: () => void;
  /** Native only — omitted entirely on web, where the single button already saves via the browser. */
  onSave?: (filenameOverride?: string) => Promise<void>;
}) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { t: translate, i18n } = useTranslation();
  const { colors } = useTheme();
  const { preferences } = useDisplayPreferences();
  const debugFields = preferences.debugFields;
  const jobScale = SIZE_SCALE_FACTORS[preferences.jobCardSize];
  // User-edited filename for a finished job, overriding the auto-picked title — null until touched.
  const [customName, setCustomName] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const { saveState, saveError, handleSavePress } = useJobSave(onSave, customName, job.savedTo !== undefined);
  // Collapsed by default — the always-visible core line below (speed/ETA, or the phase label as a
  // fallback) already gives a glance-worthy summary without the full metadata box.
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isTagsOpen, setIsTagsOpen] = useState(false);
  const [isChangingStart, setIsChangingStart] = useState(false);
  // Only a download that finishes while it is on screen celebrates; the first state is just shown.
  const startPhase = useRef(job.phase).current;
  const isFinished = isFinishedPhase(job.phase);
  // An end brings it to a good file, so there is nothing to pause.
  const recordingSince = job.phase === "downloading" ? job.recordingSince : null;
  const isStalled = recordingSince == null && isActivePhase(job.phase) && !SILENT_PHASES.includes(job.phase) && now - job.updatedAt > STALL_HINT_MS;
  const estimatedFinalMB =
    job.format === "audio" && Number.isFinite(Number(job.quality)) && hasPositiveDuration(job.duration)
      ? estimateAudioSizeMB(job.duration, parseInt(job.quality, 10))
      : null;
  const etaLabel = job.etaSeconds != null && job.etaSeconds > 0 ? formatSecondsShort(job.etaSeconds) : null;
  const extLabel = (job.ext ?? "").toUpperCase();
  const statusText = job.lastLineKey ? translate(job.lastLineKey, job.lastLineParams) : job.lastLine;
  // One entry per debug field that is switched on and has something to say, so that the toggle and the box agree.
  const debugLines = [
    debugFields.progress && job.progress != null && { id: "progress", text: translate("jobCard.progressLabel", { percent: job.progress.toFixed(1) }) },
    debugFields.downloaded &&
      job.totalMB != null && {
        id: "downloaded",
        text: translate("jobCard.downloadedLabel", {
          downloaded: job.downloadedMB != null ? formatMB(job.downloadedMB) : translate("jobCard.downloadedUnknown"),
          total: formatMB(job.totalMB),
        }),
      },
    debugFields.estimatedSize &&
      estimatedFinalMB != null && { id: "estimatedSize", text: translate("jobCard.estimatedSizeLabel", { size: formatMB(estimatedFinalMB) }) },
    debugFields.speed && job.speedMBs != null && { id: "speed", text: translate("jobCard.speedLabel", { speed: job.speedMBs.toFixed(2) }) },
    debugFields.eta && etaLabel != null && { id: "eta", text: translate("jobCard.etaLabel", { eta: etaLabel }) },
    debugFields.runningSince && { id: "runningSince", text: translate("jobCard.runningSinceLabel", { elapsed: formatElapsed(now - job.createdAt) }) },
    debugFields.rawStatus && statusText !== "" && { id: "rawStatus", text: statusText, numberOfLines: 1 },
  ].filter((line) => line !== false);
  // "Running since" alone is not informative enough to justify showing the toggle.
  const hasDebugInfo = debugLines.some((line) => line.id !== "runningSince");
  // Speed and ETA under the bar, whichever the user still has visible.
  const coreLineText = [
    debugFields.speed && job.speedMBs != null && translate("jobCard.coreLineSpeedOnly", { speed: job.speedMBs.toFixed(2) }),
    debugFields.eta && etaLabel != null && translate("jobCard.coreLineEtaOnly", { eta: etaLabel }),
  ]
    .filter(Boolean)
    .join(" · ");
  // Several cards have the same buttons, so each one also says which download it belongs to.
  const actionLabel = (action: string): string =>
    translate("jobCard.actionAccessibilityLabel", { action, title: displayTitle(job.title) ?? job.url });
  const isScheduled = job.phase === "scheduled";
  const startLabel = job.startAt ? describeStart(job.startAt, i18n.language, translate, now) : "";
  const phaseLabel =
    isPreparing && job.phase === "queued"
      ? translate("jobCard.waitingForSetup")
      : recordingSince != null
        ? translate("jobCard.recording", { time: formatDuration(Math.max(0, now - recordingSince) / 1000) })
        : isScheduled
          ? translate("schedule.starts", { when: startLabel })
          : translate(`phase.${job.phase}`);
  const isPaused = job.phase === "paused";
  const isWaitingForWifi = job.phase === "waiting_for_wifi";
  // The one thing to do with it besides cancelling; nothing while it is being converted.
  const progressAction: { icon: IconName; label: string; onPress: () => void } | null = isPaused
    ? { icon: "play", label: translate("jobCard.resume"), onPress: onResume }
    : recordingSince != null
      ? { icon: "stop", label: translate("jobCard.endRecording"), onPress: onPause }
      : PAUSABLE_PHASES.includes(job.phase)
      ? { icon: "pause", label: translate("jobCard.pause"), onPress: onPause }
      : onMoveToFront
        ? { icon: "arrow-up", label: translate("jobCard.moveToFront"), onPress: onMoveToFront }
        : null;
  // Says where the file went when it was saved without a tap. A browser does not tell the folder.
  const savedLabel = job.savedTo
    ? onSave
      ? translate("jobCard.savedToFolder", { folder: job.savedTo.folder ?? translate("jobCard.defaultFolder") })
      : translate("jobCard.savedByBrowser")
    : null;
  const statusLine = (
    <>
      <Text style={styles.statusText} numberOfLines={lines(2)}>
        {phaseLabel}
        {isStalled ? translate("jobCard.stalledSuffix") : ""}
      </Text>
      {job.progress !== null && <Text style={styles.statusPercent}>{Math.round(job.progress)} %</Text>}
    </>
  );

  return (
    <View style={styles.jobCard}>
      <View style={styles.jobHeader}>
        {job.thumbnail && <Image testID="job-thumbnail" source={{ uri: job.thumbnail }} style={styles.jobThumbnail} />}
        <View style={styles.jobHeaderInfo}>
          {job.phase === "done" ? (
            <TextInput
              style={[styles.jobTitle, styles.jobTitleInputExtra]}
              value={customName ?? displayTitle(job.title) ?? job.url}
              onChangeText={setCustomName}
              // Android would show the end of a long title otherwise.
              selection={isRenaming ? undefined : { start: 0, end: 0 }}
              onFocus={() => setIsRenaming(true)}
              onBlur={() => setIsRenaming(false)}
              accessibilityLabel={translate("jobCard.renameAccessibilityLabel")}
            />
          ) : (
            <Text style={styles.jobTitle} numberOfLines={lines(2)}>
              {displayTitle(job.title) ?? job.url}
            </Text>
          )}
          {hasPositiveDuration(job.duration) && <Text style={styles.jobMeta}>{formatDuration(job.duration)}</Text>}
        </View>
        <View style={styles.jobHeaderAction}>
          {isFinished ? (
            <IconButton icon="ellipsis-horizontal" label={actionLabel(translate("jobCard.more"))} onClick={() => setIsMoreOpen(true)} />
          ) : (
            <IconButton icon="close" label={actionLabel(translate("jobCard.cancel"))} onClick={onCancel} />
          )}
        </View>
      </View>

      {/* Both halves fold, so that the cards below glide along when a download ends. */}
      <View>
        <Fold isOpen={!isFinished} startsOpen>
          <View style={styles.jobProgress}>
            {hasDebugInfo ? (
              <Pressable
                style={withFeedback(styles.statusRow)}
                onPress={() => setIsDetailsExpanded((expanded) => !expanded)}
                accessibilityLabel={translate(isDetailsExpanded ? "jobCard.detailsCollapse" : "jobCard.detailsExpand")}
                accessibilityRole="button"
                aria-expanded={isDetailsExpanded}
                hitSlop={10}
              >
                {statusLine}
                <Turn isTurned={isDetailsExpanded} angle="180deg">
                  <Icon name="chevron-down" size={16} color={colors.textMuted} />
                </Turn>
              </Pressable>
            ) : (
              <View style={styles.statusRow}>{statusLine}</View>
            )}
            {job.isLate && <Text style={styles.statusFigures}>{translate("schedule.late", { when: startLabel })}</Text>}
            <Fold isOpen={isScheduled} startsOpen={isScheduled}>
              <View style={styles.jobActions}>
                <Button icon="play" aria-label={actionLabel(translate("schedule.startNow"))} onClick={() => onSchedule(null)} scale={jobScale}>
                  {translate("schedule.startNow")}
                </Button>
                <Button icon="time-outline" aria-label={actionLabel(translate("schedule.change"))} onClick={() => setIsChangingStart(true)} scale={jobScale}>
                  {translate("schedule.change")}
                </Button>
              </View>
            </Fold>
            {/* A bar would stand for work, and there is none yet. */}
            {!isScheduled && <View style={styles.jobProgressRow}>
              <View style={styles.jobProgressBar}>
                {/* The moving piece stands for work, so a paused or waiting one gets an empty bar. */}
                {job.progress === null && (isPaused || isWaitingForWifi || job.phase === "queued") ? (
                  <View testID="empty-bar" style={styles.progressTrack} />
                ) : (
                  <ProgressBar value={job.progress ?? undefined} label={phaseLabel} scale={jobScale} />
                )}
                {/* Always there, so that the first figures do not push anything down. */}
                <Text style={styles.statusFigures} numberOfLines={lines(1)}>
                  {(!isPaused && !isWaitingForWifi && coreLineText) || " "}
                </Text>
              </View>
              {progressAction && (
                <View style={styles.jobProgressAction}>
                  <IconButton icon={progressAction.icon} label={actionLabel(progressAction.label)} onClick={progressAction.onPress} />
                </View>
              )}
            </View>}
            <Fold isOpen={isWaitingForWifi} startsOpen={isWaitingForWifi}>
              <Button icon="cellular-outline" aria-label={actionLabel(translate("jobCard.useMobileData"))} onClick={onAllowMobileData} scale={jobScale}>
                {translate("jobCard.useMobileData")}
              </Button>
            </Fold>
            {job.hasStartedOver && <Text style={styles.statusFigures}>{translate("jobCard.startedOver")}</Text>}
            <Fold isOpen={hasDebugInfo && isDetailsExpanded}>
              <View testID="job-debug-box" style={styles.debugBox}>
                {debugLines.map((line) => (
                  <Text key={line.id} style={styles.debugLine} numberOfLines={"numberOfLines" in line ? line.numberOfLines : undefined}>
                    {line.text}
                  </Text>
                ))}
              </View>
            </Fold>
          </View>
        </Fold>

        <Fold isOpen={isFinished} startsOpen={isFinishedPhase(startPhase)}>
          <View style={styles.jobResult}>
            {job.phase === "error" ? (
              <JobError job={job} />
            ) : (
              <Pop isActive={job.phase === "done"} startsStill={startPhase === "done"}>
                <Notice tone={job.phase === "done" ? "ok" : "info"}>{savedLabel ?? phaseLabel}</Notice>
              </Pop>
            )}
            <View style={styles.jobActions}>
              {job.phase === "error" && (
                <Button icon="refresh" aria-label={actionLabel(translate("jobCard.tryAgain"))} onClick={onRetry} scale={jobScale}>
                  {translate("jobCard.tryAgain")}
                </Button>
              )}
              {job.phase === "done" && onSave && (
                <>
                  <Button
                    variant="primary"
                    icon={saveState === "saved" ? "checkmark" : "download-outline"}
                    onClick={handleSavePress}
                    loading={saveState === "saving"}
                    scale={jobScale}
                  >
                    {saveState === "saving"
                      ? translate("jobCard.saving")
                      : saveState === "saved"
                        ? translate("jobCard.savedCheck")
                        : translate("jobCard.save", { ext: extLabel })}
                  </Button>
                  <Button
                    icon="share-social-outline"
                    aria-label={actionLabel(translate("jobCard.share"))}
                    onClick={() => onShare(customName ?? undefined)}
                    disabled={isSharing}
                    scale={jobScale}
                  >
                    {translate(isSharing ? "jobCard.sharingEllipsis" : "jobCard.share")}
                  </Button>
                </>
              )}
              {job.phase === "done" && !onSave && (
                <Button
                  variant="primary"
                  icon="download-outline"
                  onClick={() => onShare(customName ?? undefined)}
                  loading={isSharing}
                  scale={jobScale}
                >
                  {isSharing ? translate("jobCard.downloadingEllipsis") : translate("jobCard.downloadExt", { ext: extLabel })}
                </Button>
              )}
              {job.thumbnail && job.phase !== "error" && (
                <ThumbnailSaveButton video={{ url: job.url, thumbnail: job.thumbnail, title: job.title }} />
              )}
            </View>
            {job.saveErrorKey && saveState === "idle" && (
              <Notice tone="error">{translate("jobCard.autoSaveFailed", { reason: translate(job.saveErrorKey, job.saveErrorParams) })}</Notice>
            )}
            {saveState === "error" && <Notice tone="error">{translate("jobCard.saveFailed", { reason: saveError })}</Notice>}
          </View>
        </Fold>
      </View>
      <MediaActionsSheet
        item={isMoreOpen ? wholeOf(job) : null}
        title={job.title}
        onClose={() => setIsMoreOpen(false)}
        onOpenFile={job.phase === "done" ? onOpen : undefined}
      >
        {job.phase === "done" && job.format === "audio" && (
          <ListRow
            label={translate("tags.edit")}
            icon="musical-notes-outline"
            iconColor="#b4369a"
            onClick={() => {
              setIsMoreOpen(false);
              setIsTagsOpen(true);
            }}
          />
        )}
        <ListRow
          label={translate("jobCard.dismiss")}
          icon="trash-outline"
          iconColor="#b3372f"
          onClick={() => {
            setIsMoreOpen(false);
            onDismiss();
          }}
        />
      </MediaActionsSheet>
      {isChangingStart && isScheduled && <ScheduleSheet startAt={job.startAt!} onSave={onSchedule} onClose={() => setIsChangingStart(false)} />}
      <TagSheet job={job} isOpen={isTagsOpen} isSaved={saveState === "saved"} onClose={() => setIsTagsOpen(false)} />
    </View>
  );
}
