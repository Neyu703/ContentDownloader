import { useState } from "react";
import { Platform } from "react-native";
import * as Sharing from "expo-sharing";
import { downloader } from "../downloader";
import type { JobState } from "../downloader/types";
import { errorText } from "../lib/errorText";
import { mimeTypeForExt, sanitizeFilename, toFileUri } from "../lib/format";
import { displayTitle } from "../lib/title";

/** Hands a finished file on: to another app on Android, to the browser's downloads on the web. */
export function useJobShare(setError: (message: string | null) => void) {
  const [sharingId, setSharingId] = useState<string | null>(null);

  async function shareJob(job: JobState, filenameOverride?: string) {
    if (!job.result) return;
    setSharingId(job.id);
    setError(null);
    try {
      const [downloadUrl, query] = job.result.split("?");
      // The web's link already holds the name put together as the settings say.
      const ownName = Platform.OS === "web" ? new URLSearchParams(query).get("name") : null;
      const name = sanitizeFilename(filenameOverride ?? ownName ?? displayTitle(job.title) ?? "download");
      if (Platform.OS === "web") {
        // Navigating to a file the server no longer has would replace the whole app with its error.
        if (downloader.checkResult && !(await downloader.checkResult(job))) return;
        window.location.href = `${downloadUrl}?name=${encodeURIComponent(name)}`;
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(toFileUri(job.result), { mimeType: mimeTypeForExt(job.ext), dialogTitle: name });
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSharingId(null);
    }
  }

  return { sharingId, shareJob };
}
