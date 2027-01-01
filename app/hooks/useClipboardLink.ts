import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { downloader } from "../downloader";

/** What was copied longer ago is hardly meant for this app any more. */
const MAX_AGE_MS = 60 * 60 * 1000;

/** Kept for the run of the app: one copied link is offered once, however often the screen opens. */
let settledCopy: number | null = null;

/**
 * Native only: whether a link waits in the clipboard that has not been offered yet. Looked up whenever the app
 * comes to the front, without reading the text itself. A link that got into the field in any way settles it.
 */
export function useClipboardLink(isFieldEmpty: boolean): { isOffered: boolean; dismiss: () => void } {
  const [copiedAt, setCopiedAt] = useState<number | null>(null);

  useEffect(() => {
    const { getLinkCopiedAt } = downloader;
    if (!getLinkCopiedAt) return;
    const look = () =>
      void getLinkCopiedAt().then(
        (time) => setCopiedAt(time !== null && time !== settledCopy && Date.now() - time < MAX_AGE_MS ? time : null),
        () => setCopiedAt(null)
      );
    look();
    // Android only answers the app that has the focus, which comes after "active".
    const subscription = AppState.addEventListener("focus", look);
    return () => subscription.remove();
  }, []);

  function dismiss() {
    settledCopy = copiedAt;
    setCopiedAt(null);
  }

  useEffect(() => {
    if (copiedAt !== null && !isFieldEmpty) dismiss();
  }, [copiedAt, isFieldEmpty]);

  return { isOffered: copiedAt !== null && isFieldEmpty, dismiss };
}
