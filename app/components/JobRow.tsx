import { memo } from "react";
import { View } from "react-native";
import type { JobState } from "../downloader/types";
import { isFinishedPhase } from "../lib/format";
import { Reveal } from "../motion/Reveal";
import { useStyles } from "../styles/useStyles";
import { JobCard } from "./JobCard";

export type JobRowActions = {
  onCancel: (job: JobState) => void;
  onRetry: (job: JobState) => void;
  onShare: (job: JobState, filenameOverride?: string) => void;
  onSave: (job: JobState, filenameOverride?: string) => Promise<void>;
};

interface JobRowProps {
  job: JobState;
  now: number;
  isFirst: boolean;
  isDismissed: boolean;
  /** Was already there when the screen opened, so it does not fold in. */
  startsOpen: boolean;
  isSharing: boolean;
  /** Native only: the file can be saved to the downloads folder. */
  canSave: boolean;
  /** Has to stay the same object between renders. */
  actions: JobRowActions;
}

function JobRowContent({ job, now, isFirst, isDismissed, startsOpen, isSharing, canSave, actions }: JobRowProps) {
  const styles = useStyles();
  return (
    <Reveal isOpen={!isDismissed} startsOpen={startsOpen}>
      {!isFirst && <View style={styles.settingsSeparator} />}
      <JobCard
        job={job}
        now={now}
        onCancel={() => actions.onCancel(job)}
        onRetry={() => actions.onRetry(job)}
        onShare={(filenameOverride) => actions.onShare(job, filenameOverride)}
        isSharing={isSharing}
        onSave={canSave ? (filenameOverride) => actions.onSave(job, filenameOverride) : undefined}
      />
    </Reveal>
  );
}

/**
 * One download in the list on Home. Memoised: the list is rendered again with every report of any
 * download, and the clock only concerns those that are still running.
 */
export const JobRow = memo(JobRowContent, (before, after) => {
  const { now: beforeNow, ...beforeRest } = before;
  const { now: afterNow, ...afterRest } = after;
  if (beforeNow !== afterNow && !isFinishedPhase(after.job.phase)) return false;
  return (Object.keys(afterRest) as (keyof typeof afterRest)[]).every((key) => beforeRest[key] === afterRest[key]);
});
