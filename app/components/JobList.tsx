import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, Fold, UndoBar } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { JobState } from "../downloader/types";
import type { JobListState } from "../hooks/useJobList";
import { useNow } from "../hooks/useNow";
import { isActivePhase, isFinishedPhase } from "../lib/format";
import { displayTitle } from "../lib/title";
import { useStyles } from "../styles/useStyles";
import { JobRow, type JobRowActions } from "./JobRow";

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

/** All downloads, playlists under a common heading. */
export function JobList({
  list,
  sharingId,
  actions,
  onRetryAll,
}: {
  list: JobListState;
  sharingId: string | null;
  /** Has to stay the same object between renders. */
  actions: JobRowActions;
  onRetryAll: (failedJobs: JobState[]) => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const visibleJobs = list.jobs.filter((job) => !list.dismissedIds.has(job.id));
  const hasFinishedJob = visibleJobs.some((job) => isFinishedPhase(job.phase));
  const unfinishedCount = visibleJobs.filter((job) => !isFinishedPhase(job.phase)).length;
  const failedJobs = visibleJobs.filter((job) => job.phase === "error");
  const nextInLineId = visibleJobs.find((job) => job.phase === "queued")?.id;
  const now = useNow(visibleJobs.some((job) => isActivePhase(job.phase)));
  const groupStats = computeGroupStats(visibleJobs);

  const renderedJobs: ReactNode[] = [];
  const seenGroupIds = new Set<string>();
  // Cleared jobs stay in the list folded up, so that clearing and undoing both move smoothly.
  for (const job of list.jobs) {
    const isDismissed = list.dismissedIds.has(job.id);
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
        canMoveToFront={job.phase === "queued" && job.id !== nextInLineId}
        isDismissed={isDismissed}
        startsOpen={list.wasThereAtStart(job.id)}
        isSharing={sharingId === job.id}
        isPreparing={list.setup.phase !== "ready"}
        canSave={Boolean(downloader.saveToDownloads)}
        actions={actions}
      />
    );
  }

  return (
    <View style={styles.panel}>
      <View style={styles.downloadsHeader}>
        <Text style={styles.downloadsTitle} accessibilityRole="header">
          {translate("home.downloadsTitle")}
        </Text>
        {hasFinishedJob && (
          <Button variant="plain" onClick={list.clearFinished}>
            {translate("home.clearFinished")}
          </Button>
        )}
      </View>
      <Fold isOpen={unfinishedCount > 1 || failedJobs.length > 1} startsOpen>
        <View style={styles.downloadsActions}>
          {unfinishedCount > 1 && (
            <Button variant="plain" icon="close" onClick={list.cancelAll}>
              {translate("home.cancelAll")}
            </Button>
          )}
          {failedJobs.length > 1 && (
            <Button variant="plain" icon="refresh" onClick={() => onRetryAll(failedJobs)}>
              {translate("home.retryFailed")}
            </Button>
          )}
        </View>
      </Fold>
      <View testID="job-list">{renderedJobs}</View>
      <Fold isOpen={visibleJobs.length === 0} startsOpen>
        <EmptyState icon="cloud-download-outline" title={translate("home.empty")}>
          {translate("home.emptyHint")}
        </EmptyState>
      </Fold>
      <Fold isOpen={list.cancelledCount > 0}>
        <View style={styles.downloadsFooter}>
          <UndoBar onUndo={list.undoCancelAll}>{translate("home.cancelledAll", { count: list.cancelledCount })}</UndoBar>
        </View>
      </Fold>
      <Fold isOpen={list.clearedCount > 0}>
        <View style={styles.downloadsFooter}>
          <UndoBar onUndo={list.undoClear}>{translate("history.removed", { count: list.clearedCount })}</UndoBar>
        </View>
      </Fold>
    </View>
  );
}
