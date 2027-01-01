import { memo } from "react";
import { View } from "react-native";
import { Fold } from "@neyu703/react-lib/native";
import type { JobState } from "../downloader/types";
import { isActivePhase, isFinishedPhase } from "../lib/format";
import { SwipeAway } from "../motion/SwipeAway";
import { useStyles } from "../styles/useStyles";
import { JobCard } from "./JobCard";

export type JobRowActions = {
  onCancel: (job: JobState) => void;
  onPause: (job: JobState) => void;
  onResume: (job: JobState) => void;
  onMoveToFront: (job: JobState) => void;
  onAllowMobileData: (job: JobState) => void;
  onRetry: (job: JobState) => void;
  /** null starts it now. */
  onSchedule: (job: JobState, startAt: number | null) => void;
  onShare: (job: JobState, filenameOverride?: string) => void;
  onOpen: (job: JobState) => void;
  onDismiss: (job: JobState) => void;
  onSave: (job: JobState, filenameOverride?: string) => Promise<void>;
};

interface JobRowProps {
  job: JobState;
  now: number;
  isFirst: boolean;
  /** Waits behind another one. */
  canMoveToFront: boolean;
  isDismissed: boolean;
  /** Was already there when the screen opened, so it does not fold in. */
  startsOpen: boolean;
  isSharing: boolean;
  /** yt-dlp is not ready yet, so nothing starts. */
  isPreparing: boolean;
  /** Native only: the file can be saved to the downloads folder. */
  canSave: boolean;
  /** Has to stay the same object between renders. */
  actions: JobRowActions;
}

function JobRowContent({ job, now, isFirst, canMoveToFront, isDismissed, startsOpen, isSharing, isPreparing, canSave, actions }: JobRowProps) {
  const styles = useStyles();
  return (
    <Fold isOpen={!isDismissed} startsOpen={startsOpen}>
      {!isFirst && <View style={styles.settingsSeparator} />}
      <SwipeAway isEnabled={isFinishedPhase(job.phase)} isAway={isDismissed} onAway={() => actions.onDismiss(job)}>
        <JobCard
          job={job}
          now={now}
          onCancel={() => actions.onCancel(job)}
          onPause={() => actions.onPause(job)}
          onResume={() => actions.onResume(job)}
          onMoveToFront={canMoveToFront ? () => actions.onMoveToFront(job) : undefined}
          onAllowMobileData={() => actions.onAllowMobileData(job)}
          onRetry={() => actions.onRetry(job)}
          onSchedule={(startAt) => actions.onSchedule(job, startAt)}
          onShare={(filenameOverride) => actions.onShare(job, filenameOverride)}
          isSharing={isSharing}
          isPreparing={isPreparing}
          onOpen={() => actions.onOpen(job)}
          onDismiss={() => actions.onDismiss(job)}
          onSave={canSave ? (filenameOverride) => actions.onSave(job, filenameOverride) : undefined}
        />
      </SwipeAway>
    </Fold>
  );
}

/**
 * One download in the list on Home. Memoised: the list is rendered again with every report of any
 * download, and the clock only concerns those that are still running.
 */
export const JobRow = memo(JobRowContent, (before, after) => {
  const { now: beforeNow, ...beforeRest } = before;
  const { now: afterNow, ...afterRest } = after;
  if (beforeNow !== afterNow && isActivePhase(after.job.phase)) return false;
  return (Object.keys(afterRest) as (keyof typeof afterRest)[]).every((key) => beforeRest[key] === afterRest[key]);
});
