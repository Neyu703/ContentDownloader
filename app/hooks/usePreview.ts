import { useEffect, useRef, useState } from "react";
import { downloader } from "../downloader";
import type { VideoInfo } from "../downloader/types";
import i18n from "../i18n";
import { isPlaylistOnly } from "../lib/links";

// Waits for typing to pause before asking the server for a preview, so every keystroke doesn't fire a request.
const PREVIEW_DEBOUNCE_MS = 600;

/**
 * Debounces the one link in the field into a video preview fetch (title/duration/thumbnail), skipping
 * playlist links, which are resolved through the playlist picker instead.
 */
export function usePreview(link: string | null) {
  const [preview, setPreview] = useState<{ url: string; info: VideoInfo } | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [hasPreviewError, setHasPreviewError] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  // Tracks the in-flight/last preview fetch so a download that starts before the debounce timer
  // fires can still patch title/duration/thumbnail onto the job once it resolves. `claimed` is set
  // by getPendingInfo() when a caller intends to reuse this fetch, so the cleanup below doesn't
  // abort a request someone is still waiting on.
  const previewRequestRef = useRef<{ url: string; promise: Promise<VideoInfo | null>; claimed: boolean } | null>(
    null
  );

  useEffect(() => {
    setHasPreviewError(false);
    if (!downloader.getVideoInfo) return;
    if (!link || isPlaylistOnly(link)) {
      setPreview(null);
      setIsPreviewLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setIsPreviewLoading(true);
    const timer = setTimeout(() => {
      const promise = downloader.getVideoInfo!(link, controller.signal).catch((err: unknown) => {
        setIsOffline(String(err).includes(i18n.t("errors.noConnection")));
        return null;
      });
      previewRequestRef.current = { url: link, promise, claimed: false };
      promise.then((info) => {
        if (cancelled) return;
        // A failed fetch must clear the preview of the link before, which would otherwise keep showing.
        setPreview(info ? { url: link, info } : null);
        setHasPreviewError(!info);
      }).finally(() => {
        if (!cancelled) setIsPreviewLoading(false);
      });
    }, PREVIEW_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      // Don't abort a fetch that getPendingInfo() has handed out for reuse elsewhere (e.g. a
      // download starting immediately after typing stops) — aborting it would make that caller's
      // await resolve to null right when it's about to use the result.
      if (!previewRequestRef.current?.claimed) controller.abort();
    };
  }, [link]);

  /** Returns the in-flight/last preview fetch for `targetUrl`, or starts a fresh one if none matches. */
  function getPendingInfo(targetUrl: string): Promise<VideoInfo | null> {
    const pending = previewRequestRef.current;
    if (pending?.url !== targetUrl) return downloader.getVideoInfo!(targetUrl).catch(() => null);
    pending.claimed = true;
    return pending.promise;
  }

  return { preview, isPreviewLoading, hasPreviewError, isOffline, getPendingInfo };
}
