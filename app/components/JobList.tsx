import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { JobState } from "../downloader/types";
import type { JobListState } from "../hooks/useJobList";
import { useNow } from "../hooks/useNow";
import { isActivePhase, isFinishedPhase } from "../lib/format";
import { displayTitle } from "../lib/title";
import { Reveal } from "../motion/Reveal";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { JobRow, type JobRowActions } from "./JobRow";
import { UndoBar } from "./UndoBar";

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
        {hasFinishedJob && <Button kind="plain" label={translate("home.clearFinished")} onPress={list.clearFinished} />}
      </View>
      <Reveal isOpen={unfinishedCount > 1 || failedJobs.length > 1} startsOpen>
        <View style={styles.downloadsActions}>
          {unfinishedCount > 1 && <Button kind="plain" icon="close" label={translate("home.cancelAll")} onPress={list.cancelAll} />}
          {failedJobs.length > 1 && (
            <Button kind="plain" icon="refresh" label={translate("home.retryFailed")} onPress={() => onRetryAll(failedJobs)} />
          )}
        </View>
      </Reveal>
      <View testID="job-list">{renderedJobs}</View>
      <Reveal isOpen={visibleJobs.length === 0} startsOpen>
        <EmptyState icon="cloud-download-outline" title={translate("home.empty")} hint={translate("home.emptyHint")} />
      </Reveal>
      <Reveal isOpen={list.cancelledCount > 0}>
        <View style={styles.downloadsFooter}>
          <UndoBar text={translate("home.cancelledAll", { count: list.cancelledCount })} onUndo={list.undoCancelAll} />
        </View>
      </Reveal>
      <Reveal isOpen={list.clearedCount > 0}>
        <View style={styles.downloadsFooter}>
          <UndoBar text={translate("history.removed", { count: list.clearedCount })} onUndo={list.undoClear} />
        </View>
      </Reveal>
    </View>
  );
}
