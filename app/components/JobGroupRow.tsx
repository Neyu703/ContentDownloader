import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Fold, IconButton, ProgressBar, useReducedMotion } from "@neyu703/react-lib/native";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import { downloader } from "../downloader";
import type { JobState } from "../downloader/types";
import { isFinishedPhase } from "../lib/format";
import { displayTitle } from "../lib/title";
import { SwipeAway } from "../motion/SwipeAway";
import { EASE_OUT, NATIVE_DRIVER, OPEN_MS } from "../motion/tokens";
import { withFeedback } from "../styles/interactive";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";

/** How far the playlist is as a whole, in percent. What has ended counts as loaded, well or not. */
function overallProgress(jobs: JobState[]): number {
  const sum = jobs.reduce((total, job) => total + (isFinishedPhase(job.phase) ? 100 : (job.progress ?? 0)), 0);
  return sum / jobs.length;
}

/** A playlist, or a download that was split into tracks, as one entry of the list that opens to show the single ones. */
export function JobGroupRow({
  jobs,
  isFirst,
  isDismissed,
  startsOpen,
  isOpen,
  onToggle,
  isSaving,
  onSaveAll,
  onSaveZip,
  onRetryFailed,
  onCancel,
  onDismiss,
  children,
}: {
  /** The ones on the list; what it showed last while it is dismissed. Never empty. */
  jobs: JobState[];
  isFirst: boolean;
  isDismissed: boolean;
  /** Was already there when the screen opened, so it does not fold in. */
  startsOpen: boolean;
  isOpen: boolean;
  onToggle: () => void;
  isSaving: boolean;
  onSaveAll: (finished: JobState[]) => void;
  onSaveZip: (finished: JobState[], title: string) => void;
  onRetryFailed: (failed: JobState[]) => void;
  onCancel: (running: JobState[]) => void;
  onDismiss: (jobs: JobState[]) => void;
  /** The single downloads. */
  children: ReactNode;
}) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const { preferences } = useDisplayPreferences();
  const scale = SIZE_SCALE_FACTORS[preferences.jobCardSize];
  const isReduced = useReducedMotion();
  const turn = useRef(new Animated.Value(isOpen ? 1 : 0)).current;

  const title = displayTitle(jobs[0].groupTitle) ?? translate("home.defaultPlaylistTitle");
  const running = jobs.filter((job) => !isFinishedPhase(job.phase));
  const done = jobs.filter((job) => job.phase === "done");
  const failed = jobs.filter((job) => job.phase === "error");
  const unsaved = done.filter((job) => !job.savedTo);
  const unsavedFailures = unsaved.filter((job) => job.saveErrorKey).length;
  const hasEnded = running.length === 0;
  // A browser downloads the files from the server, Android already has them and saves them.
  const saveLabel = translate(downloader.saveToDownloads ? "jobGroup.saveAll" : "jobGroup.downloadAll", { count: unsaved.length });
  const actionLabel = (action: string) => translate("jobCard.actionAccessibilityLabel", { action, title });
  const summary = [
    translate("jobGroup.done", { done: done.length, total: jobs.length }),
    failed.length > 0 && translate("jobGroup.failed", { count: failed.length }),
    unsavedFailures > 0 && translate("jobGroup.notSaved", { count: unsavedFailures }),
    hasEnded && done.length > 0 && unsaved.length === 0 && translate("jobGroup.allSaved"),
  ].filter(Boolean);

  useEffect(() => {
    Animated.timing(turn, { toValue: isOpen ? 1 : 0, duration: isReduced ? 0 : OPEN_MS, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER }).start();
  }, [isOpen, isReduced, turn]);

  return (
    <Fold isOpen={!isDismissed} startsOpen={startsOpen}>
      {!isFirst && <View style={styles.settingsSeparator} />}
      <SwipeAway isEnabled={hasEnded && !isOpen} isAway={isDismissed} onAway={() => onDismiss(jobs)}>
        <View style={styles.jobCard}>
          <View style={styles.jobHeader}>
            <Pressable
              style={withFeedback(styles, [styles.jobHeader, styles.jobGroupToggle])}
              onPress={onToggle}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${summary.join(", ")}`}
              accessibilityHint={translate(isOpen ? "jobGroup.close" : "jobGroup.open")}
              aria-expanded={isOpen}
            >
              <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] }}>
                <Icon name="chevron-forward" size={20 * scale} color={colors.textSecondary} />
              </Animated.View>
              <View style={styles.jobHeaderInfo}>
                <Text style={styles.jobTitle} numberOfLines={lines(2)}>
                  {title}
                </Text>
                <Text style={styles.statusFigures}>{summary.join(" · ")}</Text>
              </View>
            </Pressable>
            <View style={styles.jobHeaderAction}>
              <IconButton
                icon="close"
                label={actionLabel(translate(hasEnded ? "jobCard.dismiss" : "jobCard.cancel"))}
                onClick={() => (hasEnded ? onDismiss(jobs) : onCancel(running))}
              />
            </View>
          </View>
          <Fold isOpen={!hasEnded} startsOpen>
            <ProgressBar value={overallProgress(jobs)} label={title} scale={scale} />
          </Fold>
          <Fold isOpen={unsaved.length > 0 || failed.length > 0} startsOpen>
            <View style={styles.jobActions}>
              {unsaved.length > 0 && (
                <Button
                  variant="primary"
                  icon="download-outline"
                  aria-label={actionLabel(saveLabel)}
                  onClick={() => onSaveAll(unsaved)}
                  loading={isSaving}
                  scale={scale}
                >
                  {saveLabel}
                </Button>
              )}
              {downloader.saveAsZip && unsaved.length > 1 && (
                <Button icon="archive-outline" aria-label={actionLabel(translate("jobGroup.saveZip"))} onClick={() => onSaveZip(unsaved, title)} scale={scale}>
                  {translate("jobGroup.saveZip")}
                </Button>
              )}
              {failed.length > 0 && (
                <Button
                  icon="refresh"
                  aria-label={actionLabel(translate("jobGroup.retryFailed", { count: failed.length }))}
                  onClick={() => onRetryFailed(failed)}
                  scale={scale}
                >
                  {translate("jobGroup.retryFailed", { count: failed.length })}
                </Button>
              )}
            </View>
          </Fold>
        </View>
      </SwipeAway>
      <Fold isOpen={isOpen} startsOpen={isOpen}>
        <View style={styles.jobGroupEntries}>{children}</View>
      </Fold>
    </Fold>
  );
}
