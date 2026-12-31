import { useEffect, useRef, useState } from "react";
import { downloader } from "../downloader";
import type { JobState, SetupState } from "../downloader/types";
import { isFinishedPhase } from "../lib/format";

/** The downloads as the downloader reports them, and which of them the user has cleared away. */
export function useJobList() {
  const [jobs, setJobs] = useState<JobState[]>([]);
  const [setup, setSetup] = useState<SetupState>({ phase: "ready", message: "" });
  // Cleared jobs are only hidden, so that this can be undone; they are removed with the next download.
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(new Set());
  // Downloads that were already there when this screen opened are just shown, later ones fold in.
  const initialJobIds = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    return downloader.subscribe((nextJobs, nextSetup) => {
      initialJobIds.current ??= new Set(nextJobs.map((job) => job.id));
      setJobs(nextJobs);
      setSetup(nextSetup);
    });
  }, []);

  return {
    jobs,
    setup,
    dismissedIds,
    wasThereAtStart: (id: string) => Boolean(initialJobIds.current?.has(id)),
    clearFinished: () => setDismissedIds(new Set(jobs.filter((job) => isFinishedPhase(job.phase)).map((job) => job.id))),
    undoClear: () => setDismissedIds(new Set()),
    removeDismissed: () => {
      dismissedIds.forEach((id) => downloader.removeJob(id));
      setDismissedIds(new Set());
    },
  };
}

export type JobListState = ReturnType<typeof useJobList>;
