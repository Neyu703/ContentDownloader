import { useEffect } from "react";
import { AppState, Platform, Vibration } from "react-native";
import { useTranslation } from "react-i18next";
import { announce, prepareAnnouncements } from "../lib/announce";
import { findJobEvents, type JobEvent } from "../lib/jobEvents";
import { displayTitle } from "../lib/title";
import { loadDownloadOptions } from "./downloadOptions";
import { downloader } from "./index";

/** One short buzz, and two for a failure, so that the two feel different (pause and length in turn, in ms). */
const VIBRATIONS = { done: [0, 40], failed: [0, 60, 90, 60] };

async function vibrate(kind: keyof typeof VIBRATIONS): Promise<void> {
  // In the background the notification does this.
  if (Platform.OS !== "android" || AppState.currentState !== "active") return;
  if ((await loadDownloadOptions()).isVibrating) Vibration.vibrate(VIBRATIONS[kind]);
}

/** Renders nothing: lets a screen reader and the hand know when a download starts and ends, whichever tab is open. */
export function JobAnnouncer() {
  const { t: translate } = useTranslation();

  useEffect(() => {
    const describe = ({ kind, job, isPlaylist, done, failed }: JobEvent) => {
      const title = displayTitle(isPlaylist ? job.groupTitle : job.title) ?? translate(isPlaylist ? "home.defaultPlaylistTitle" : "announce.untitled");
      // Only a playlist can end partly.
      return translate(kind === "failed" && isPlaylist && done > 0 ? "announce.partlyFailed" : `announce.${kind}`, { title, done, failed });
    };
    prepareAnnouncements();
    let known: ReturnType<typeof findJobEvents>["progress"] | null = null;
    return downloader.subscribe((jobs) => {
      const { progress, events } = findJobEvents(known, jobs);
      known = progress;
      for (const event of events) announce(describe(event));
      const ended = events.filter(({ kind }) => kind !== "started");
      if (ended.length > 0) void vibrate(ended.some(({ kind }) => kind === "failed") ? "failed" : "done");
    });
  }, [translate]);

  return null;
}
