import { useEffect, useState } from "react";
import type { HistoryEntry } from "../lib/downloadHistory";
import { loadKnownMedia, mediaKey } from "../lib/mediaKey";
import { siteOfLink } from "../lib/platformDetection";

/** The earlier download of the video a link leads to, if there is one. */
export function useKnownMedia(link: string | null): HistoryEntry | null {
  const [known, setKnown] = useState<{ link: string; entry: HistoryEntry } | null>(null);
  useEffect(() => {
    // Typed search words are no link, so the history need not be read for them.
    if (!link || !siteOfLink(link)) return;
    void loadKnownMedia().then((media) => {
      const entry = media.get(mediaKey(link));
      setKnown(entry ? { link, entry } : null);
    });
  }, [link]);
  // Until the history has been read the entry may still belong to the link before.
  return known?.link === link ? known!.entry : null;
}
