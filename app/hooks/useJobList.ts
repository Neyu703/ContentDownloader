import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { downloader } from "../downloader";
import type { JobState, SetupState } from "../downloader/types";
import { isFinishedPhase } from "../lib/format";

/** How long "cancel all" can be taken back. */
export const UNDO_CANCEL_MS = 8000;

const NONE: ReadonlySet<string> = new Set();

/** The downloads as the downloader reports them, and which of them the user has cleared away. */
export function useJobList() {
  const [jobs, setJobs] = useState<JobState[]>([]);
  const [setup, setSetup] = useState<SetupState>({ phase: "ready", message: "" });
  // Cleared jobs are only hidden, so that this can be undone; they are removed with the next download or on leaving the app.
  const [clearedIds, setClearedIds] = useState(NONE);
  // Hidden as well, but really cancelled only when the time to undo it is over.
  const [cancelling, setCancelling] = useState({ ids: NONE, canUndo: false });
  const latestJobs = useRef(jobs);
  // Downloads that were already there when this screen opened are just shown, later ones fold in.
  const initialJobIds = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    return downloader.subscribe((nextJobs, nextSetup) => {
      initialJobIds.current ??= new Set(nextJobs.map((job) => job.id));
      latestJobs.current = nextJobs;
      setJobs(nextJobs);
      setSetup(nextSetup);
    });
  }, []);

  // One that has finished in the meantime is worth keeping.
  const isCancelling = (job: JobState): boolean => cancelling.ids.has(job.id) && !isFinishedPhase(job.phase);

  useEffect(() => {
    if (!cancelling.canUndo) return;
    const cancelNow = () => {
      latestJobs.current.filter(isCancelling).forEach((job) => downloader.cancel(job.id));
      // The ids stay, or the cards would show up again until the downloader has reported them gone.
      setCancelling({ ids: cancelling.ids, canUndo: false });
    };
    const timer = setTimeout(cancelNow, UNDO_CANCEL_MS);
    // In the background the timer may come late or never.
    const appState = AppState.addEventListener("change", (next) => {
      if (next !== "active") cancelNow();
    });
    return () => {
      clearTimeout(timer);
      appState.remove();
    };
  }, [cancelling]);

  function removeDismissed() {
    clearedIds.forEach((id) => downloader.removeJob(id));
    setClearedIds(NONE);
  }

  // Nobody takes it back after leaving the app, and until then the files still take up space.
  useEffect(() => {
    if (clearedIds.size === 0) return;
    const appState = AppState.addEventListener("change", (next) => {
      if (next !== "active") removeDismissed();
    });
    return () => appState.remove();
  }, [clearedIds]);

  function dismiss(finishedJobs: JobState[]) {
    setClearedIds((ids) => new Set([...ids, ...finishedJobs.map((job) => job.id)]));
  }

  /** What is already waiting to be cancelled stays so, and gets the same time once more. */
  function cancelMany(running: JobState[]) {
    setCancelling(({ ids }) => ({ ids: new Set([...ids, ...running.map((job) => job.id)]), canUndo: true }));
  }

  const cancelledJobs = jobs.filter(isCancelling);

  return {
    jobs,
    setup,
    dismissedIds: new Set([...clearedIds, ...cancelledJobs.map((job) => job.id)]) as ReadonlySet<string>,
    clearedCount: jobs.filter((job) => clearedIds.has(job.id)).length,
    cancelledCount: cancelling.canUndo ? cancelledJobs.length : 0,
    wasThereAtStart: (id: string) => Boolean(initialJobIds.current?.has(id)),
    clearFinished: () => dismiss(jobs.filter((job) => isFinishedPhase(job.phase))),
    /** Clears away single finished ones. Undoing brings back everything cleared since the last download. */
    dismiss,
    undoClear: () => setClearedIds(NONE),
    removeDismissed,
    cancelAll: () => cancelMany(jobs.filter((job) => !isFinishedPhase(job.phase))),
    cancelMany,
    undoCancelAll: () => setCancelling({ ids: NONE, canUndo: false }),
  };
}

export type JobListState = ReturnType<typeof useJobList>;
