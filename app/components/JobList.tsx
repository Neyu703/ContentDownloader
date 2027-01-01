import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, Fold, UndoBar, useNow } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { JobState } from "../downloader/types";
import type { JobListState } from "../hooks/useJobList";
import { useColumns } from "../hooks/useColumns";
import { useIsFirstStart } from "../hooks/useIsFirstStart";
import { isActivePhase, isFinishedPhase } from "../lib/format";
import { Enter } from "../motion/Enter";
import { useStyles } from "../styles/useStyles";
import { FirstSteps } from "./FirstSteps";
import { JobGroupRow } from "./JobGroupRow";
import { JobRow, type JobRowActions } from "./JobRow";

/** The downloads in the order of the list; those of one playlist are kept together where its first one stands. */
function groupJobs(jobs: JobState[]): { id: string; jobs: JobState[] }[] {
  const groups = new Map<string, JobState[]>();
  for (const job of jobs) {
    const id = job.groupId ?? job.id;
    groups.set(id, [...(groups.get(id) ?? []), job]);
  }
  return Array.from(groups, ([id, members]) => ({ id, jobs: members }));
}

/** All downloads; a playlist is one entry that opens. */
export function JobList({
  list,
  sharingId,
  actions,
  onRetryAll,
  onSaveZip,
  columns,
  fillsHeight,
}: {
  list: JobListState;
  sharingId: string | null;
  /** Has to stay the same object between renders. */
  actions: JobRowActions;
  onRetryAll: (failedJobs: JobState[]) => void;
  /** Web only, see `saveAsZip`. */
  onSaveZip: (finished: JobState[], title: string) => void;
  columns: number;
  /** Desktop: the panel reaches down to the end of the window, and an empty one offers a place to drop a link. */
  fillsHeight?: boolean;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const isFirstStart = useIsFirstStart();
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const [savingGroup, setSavingGroup] = useState<string | null>(null);
  const visibleJobs = list.jobs.filter((job) => !list.dismissedIds.has(job.id));
  const hasFinishedJob = visibleJobs.some((job) => isFinishedPhase(job.phase));
  const unfinishedCount = visibleJobs.filter((job) => !isFinishedPhase(job.phase)).length;
  const failedJobs = visibleJobs.filter((job) => job.phase === "error");
  const nextInLineId = visibleJobs.find((job) => job.phase === "queued")?.id;
  const now = useNow(visibleJobs.some((job) => isActivePhase(job.phase)) ? 1000 : null);
  const stacks = useColumns(
    groupJobs(list.jobs).map((entry) => ({ ...entry, isVisible: entry.jobs.some((job) => !list.dismissedIds.has(job.id)) })),
    columns
  );

  function toggleGroup(id: string) {
    setOpenGroups((open) => {
      const next = new Set(open);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function saveAll(groupId: string, finishedJobs: JobState[]) {
    setSavingGroup(groupId);
    await downloader.saveAll(finishedJobs);
    setSavingGroup(null);
  }

  const renderJob = (job: JobState, isFirst: boolean) => (
    <JobRow
      key={job.id}
      job={job}
      now={now}
      isFirst={isFirst}
      canMoveToFront={job.phase === "queued" && job.id !== nextInLineId}
      isDismissed={list.dismissedIds.has(job.id)}
      startsOpen={list.wasThereAtStart(job.id)}
      isSharing={sharingId === job.id}
      isPreparing={list.setup.phase !== "ready"}
      canSave={Boolean(downloader.saveToDownloads)}
      actions={actions}
    />
  );

  // Cleared jobs stay in the list folded up, so that clearing and undoing both move smoothly.
  const renderEntry = ({ id, jobs }: { id: string; jobs: JobState[] }, isFirst: boolean) => {
    if (!jobs[0].groupId) return renderJob(jobs[0], isFirst);
    const shown = jobs.filter((job) => !list.dismissedIds.has(job.id));
    return (
      <JobGroupRow
        key={id}
        jobs={shown.length > 0 ? shown : jobs}
        isFirst={isFirst}
        isDismissed={shown.length === 0}
        startsOpen={list.wasThereAtStart(jobs[0].id)}
        isOpen={openGroups.has(id)}
        onToggle={() => toggleGroup(id)}
        isSaving={savingGroup === id}
        onSaveAll={(finished) => void saveAll(id, finished)}
        onSaveZip={onSaveZip}
        onRetryFailed={onRetryAll}
        onCancel={list.cancelMany}
        onDismiss={list.dismiss}
      >
        {jobs.map((job) => renderJob(job, false))}
      </JobGroupRow>
    );
  };

  const emptyState = (
    <EmptyState icon="cloud-download-outline" title={translate("home.empty")}>
      {isFirstStart ? <FirstSteps /> : translate(fillsHeight ? "home.emptyHintDesktop" : "home.emptyHint")}
    </EmptyState>
  );

  return (
    <View style={[styles.panel, fillsHeight && styles.downloadsFill]}>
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
      <View testID="job-list" style={styles.jobColumns}>
        {stacks.map((entries, column) => (
          <View key={column} style={styles.jobColumn}>
            {entries.map((entry) => renderEntry(entry, entry === entries.find(({ isVisible }) => isVisible)))}
          </View>
        ))}
      </View>
      {fillsHeight && visibleJobs.length === 0 ? (
        <Enter fromY={12} style={styles.downloadsDropZone}>
          {emptyState}
        </Enter>
      ) : (
        <Fold isOpen={visibleJobs.length === 0} startsOpen>
          {emptyState}
        </Fold>
      )}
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
