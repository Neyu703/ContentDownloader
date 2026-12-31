import { useEffect, useRef, useState } from "react";
import { Animated, Image, Pressable, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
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
import { displayTitle } from "../lib/title";
import { useReducedMotion } from "../motion/reducedMotion";
import { Pop } from "../motion/Pop";
import { Reveal } from "../motion/Reveal";
import { EASE_OUT, NATIVE_DRIVER, OPEN_MS } from "../motion/tokens";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Button, IconButton } from "./Button";
import { Icon, type IconName } from "./Icon";
import { JobError } from "./JobError";
import { MediaActionsSheet } from "./MediaActionsSheet";
import { Notice } from "./Notice";
import { ProgressBar } from "./ProgressBar";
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
  onRetry,
  onShare,
  isSharing,
  onSave,
}: {
  job: JobState;
  now: number;
  onCancel: () => void;
  onPause: () => void;
  onResume: () => void;
  /** Only set for a download that waits behind another one. */
  onMoveToFront?: () => void;
  onRetry: () => void;
  /** `filenameOverride` is set once the user edits the title field below, before it's finished (see `customName`). */
  onShare: (filenameOverride?: string) => void;
  isSharing: boolean;
  /** Native only — omitted entirely on web, where the single button already saves via the browser. */
  onSave?: (filenameOverride?: string) => Promise<void>;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { colors } = useTheme();
  const isReduced = useReducedMotion();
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
  const chevronTurn = useRef(new Animated.Value(0)).current;
  // Only a download that finishes while it is on screen celebrates; the first state is just shown.
  const startPhase = useRef(job.phase).current;
  const isFinished = isFinishedPhase(job.phase);
  const isStalled = isActivePhase(job.phase) && !SILENT_PHASES.includes(job.phase) && now - job.updatedAt > STALL_HINT_MS;
  const estimatedFinalMB =
    job.format === "audio" && Number.isFinite(Number(job.quality)) && hasPositiveDuration(job.duration)
      ? estimateAudioSizeMB(job.duration, parseInt(job.quality, 10))
      : null;
  const etaLabel = job.etaSeconds != null && job.etaSeconds > 0 ? formatSecondsShort(job.etaSeconds) : null;
  const extLabel = (job.ext ?? "").toUpperCase();
  const statusText = job.lastLineKey ? translate(job.lastLineKey, job.lastLineParams) : job.lastLine;
  // One entry per debug field — single source of truth for both "is there anything to show at
  // all" (hasDebugInfo below) and the actual rendered lines, instead of maintaining the same
  // per-field visibility conditions in two separate places.
  const debugLines: { id: string; visible: boolean; text: string; numberOfLines?: number }[] = [
    {
      id: "progress",
      visible: job.progress != null && debugFields.progress,
      text: translate("jobCard.progressLabel", { percent: job.progress?.toFixed(1) ?? "" }),
    },
    {
      id: "downloaded",
      visible: job.totalMB != null && debugFields.downloaded,
      text: translate("jobCard.downloadedLabel", {
        downloaded: job.downloadedMB != null ? formatMB(job.downloadedMB) : translate("jobCard.downloadedUnknown"),
        total: job.totalMB != null ? formatMB(job.totalMB) : "",
      }),
    },
    {
      id: "estimatedSize",
      visible: estimatedFinalMB != null && debugFields.estimatedSize,
      text: translate("jobCard.estimatedSizeLabel", { size: estimatedFinalMB != null ? formatMB(estimatedFinalMB) : "" }),
    },
    {
      id: "speed",
      visible: job.speedMBs != null && debugFields.speed,
      text: translate("jobCard.speedLabel", { speed: job.speedMBs?.toFixed(2) ?? "" }),
    },
    {
      id: "eta",
      visible: etaLabel != null && debugFields.eta,
      text: translate("jobCard.etaLabel", { eta: etaLabel ?? "" }),
    },
    {
      id: "runningSince",
      visible: debugFields.runningSince,
      text: translate("jobCard.runningSinceLabel", { elapsed: formatElapsed(now - job.createdAt) }),
    },
    { id: "rawStatus", visible: statusText !== "" && debugFields.rawStatus, text: statusText, numberOfLines: 1 },
  ];
  // "Running since" alone still isn't informative enough to justify showing the toggle (same
  // reasoning as before display preferences existed) — excluded here even when enabled, but its
  // own line above is still gated by the preference once the box is showing for another reason.
  const hasDebugInfo = debugLines.some((line) => line.id !== "runningSince" && line.visible);
  // Speed and ETA under the bar, whichever the user still has visible.
  const coreSpeedValue = debugFields.speed && job.speedMBs != null ? job.speedMBs.toFixed(2) : null;
  const coreEtaValue = debugFields.eta ? etaLabel : null;
  const coreLineText =
    coreSpeedValue != null && coreEtaValue != null
      ? translate("jobCard.coreLineBoth", { speed: coreSpeedValue, eta: coreEtaValue })
      : coreSpeedValue != null
        ? translate("jobCard.coreLineSpeedOnly", { speed: coreSpeedValue })
        : coreEtaValue != null
          ? translate("jobCard.coreLineEtaOnly", { eta: coreEtaValue })
          : null;
  // Several cards have the same buttons, so each one also says which download it belongs to.
  const actionLabel = (action: string): string =>
    translate("jobCard.actionAccessibilityLabel", { action, title: displayTitle(job.title) ?? job.url });
  const phaseLabel = translate(`phase.${job.phase}`);
  const isPaused = job.phase === "paused";
  // The one thing to do with it besides cancelling; nothing while it is being converted.
  const progressAction: { icon: IconName; label: string; onPress: () => void } | null = isPaused
    ? { icon: "play", label: translate("jobCard.resume"), onPress: onResume }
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
      <Text style={styles.statusText} numberOfLines={2}>
        {phaseLabel}
        {isStalled ? translate("jobCard.stalledSuffix") : ""}
      </Text>
      {job.progress !== null && <Text style={styles.statusPercent}>{Math.round(job.progress)} %</Text>}
    </>
  );

  useEffect(() => {
    Animated.timing(chevronTurn, {
      toValue: isDetailsExpanded ? 1 : 0,
      duration: isReduced ? 0 : OPEN_MS,
      easing: EASE_OUT,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [isDetailsExpanded, isReduced, chevronTurn]);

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
            <Text style={styles.jobTitle} numberOfLines={2}>
              {displayTitle(job.title) ?? job.url}
            </Text>
          )}
          {hasPositiveDuration(job.duration) && <Text style={styles.jobMeta}>{formatDuration(job.duration)}</Text>}
        </View>
        <View style={styles.jobHeaderAction}>
          {isFinished ? (
            <IconButton icon="ellipsis-horizontal" label={actionLabel(translate("jobCard.more"))} onPress={() => setIsMoreOpen(true)} />
          ) : (
            <IconButton icon="close" label={actionLabel(translate("jobCard.cancel"))} onPress={onCancel} />
          )}
        </View>
      </View>

      {/* Both halves fold, so that the cards below glide along when a download ends. */}
      <View>
        <Reveal isOpen={!isFinished} startsOpen>
          <View style={styles.jobProgress}>
            {hasDebugInfo ? (
              <Pressable
                style={withFeedback(styles, styles.statusRow)}
                onPress={() => setIsDetailsExpanded((expanded) => !expanded)}
                accessibilityLabel={translate(isDetailsExpanded ? "jobCard.detailsCollapse" : "jobCard.detailsExpand")}
                accessibilityRole="button"
                aria-expanded={isDetailsExpanded}
                hitSlop={10}
              >
                {statusLine}
                <Animated.View
                  style={{ transform: [{ rotate: chevronTurn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) }] }}
                >
                  <Icon name="chevron-down" size={16} color={colors.textMuted} />
                </Animated.View>
              </Pressable>
            ) : (
              <View style={styles.statusRow}>{statusLine}</View>
            )}
            <View style={styles.jobProgressRow}>
              <View style={styles.jobProgressBar}>
                {/* The moving piece stands for work, so a paused or waiting one gets an empty bar. */}
                {job.progress === null && (isPaused || job.phase === "queued") ? (
                  <View testID="empty-bar" style={styles.progressTrack} />
                ) : (
                  <ProgressBar percent={job.progress} label={phaseLabel} />
                )}
                {/* Always there, so that the first figures do not push anything down. */}
                <Text style={styles.statusFigures} numberOfLines={1}>
                  {(!isPaused && coreLineText) || " "}
                </Text>
              </View>
              {progressAction && (
                <View style={styles.jobProgressAction}>
                  <IconButton icon={progressAction.icon} label={actionLabel(progressAction.label)} onPress={progressAction.onPress} />
                </View>
              )}
            </View>
            {job.hasStartedOver && <Text style={styles.statusFigures}>{translate("jobCard.startedOver")}</Text>}
            <Reveal isOpen={hasDebugInfo && isDetailsExpanded}>
              <View testID="job-debug-box" style={styles.debugBox}>
                {debugLines
                  .filter((line) => line.visible)
                  .map((line) => (
                    <Text key={line.id} style={styles.debugLine} numberOfLines={line.numberOfLines}>
                      {line.text}
                    </Text>
                  ))}
              </View>
            </Reveal>
          </View>
        </Reveal>

        <Reveal isOpen={isFinished} startsOpen={isFinishedPhase(startPhase)}>
          <View style={styles.jobResult}>
            {job.phase === "error" ? (
              <JobError job={job} />
            ) : (
              <Pop isActive={job.phase === "done"} startsStill={startPhase === "done"}>
                <Notice kind={job.phase === "done" ? "success" : "info"} text={savedLabel ?? phaseLabel} />
              </Pop>
            )}
            <View style={styles.jobActions}>
              {job.phase === "error" && (
                <Button
                  kind="tinted"
                  icon="refresh"
                  label={translate("jobCard.tryAgain")}
                  accessibilityLabel={actionLabel(translate("jobCard.tryAgain"))}
                  onPress={onRetry}
                  scale={jobScale}
                />
              )}
              {job.phase === "done" && onSave && (
                <>
                  <Button
                    icon={saveState === "saved" ? "checkmark" : "download-outline"}
                    label={
                      saveState === "saving"
                        ? translate("jobCard.saving")
                        : saveState === "saved"
                          ? translate("jobCard.savedCheck")
                          : translate("jobCard.save", { ext: extLabel })
                    }
                    onPress={handleSavePress}
                    isBusy={saveState === "saving"}
                    scale={jobScale}
                  />
                  <Button
                    kind="tinted"
                    icon="share-social-outline"
                    label={translate(isSharing ? "jobCard.sharingEllipsis" : "jobCard.share")}
                    accessibilityLabel={actionLabel(translate("jobCard.share"))}
                    onPress={() => onShare(customName ?? undefined)}
                    disabled={isSharing}
                    scale={jobScale}
                  />
                </>
              )}
              {job.phase === "done" && !onSave && (
                <Button
                  icon="download-outline"
                  label={isSharing ? translate("jobCard.downloadingEllipsis") : translate("jobCard.downloadExt", { ext: extLabel })}
                  onPress={() => onShare(customName ?? undefined)}
                  isBusy={isSharing}
                  scale={jobScale}
                />
              )}
              {job.thumbnail && job.phase !== "error" && (
                <ThumbnailSaveButton video={{ url: job.url, thumbnail: job.thumbnail, title: job.title }} />
              )}
            </View>
            {job.saveErrorKey && saveState === "idle" && (
              <Notice
                kind="error"
                text={translate("jobCard.autoSaveFailed", { reason: translate(job.saveErrorKey, job.saveErrorParams) })}
              />
            )}
            {saveState === "error" && <Notice kind="error" text={translate("jobCard.saveFailed", { reason: saveError })} />}
          </View>
        </Reveal>
      </View>
      <MediaActionsSheet item={isMoreOpen ? job : null} onClose={() => setIsMoreOpen(false)} />
    </View>
  );
}
