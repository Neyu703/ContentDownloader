import { useEffect } from "react";
import { Platform } from "react-native";
import { findLinks } from "../lib/links";
import { useStableActions } from "./useStableActions";

/**
 * Web only: takes the link that the page was opened with, from the bookmark behind the `#` (see lib/bookmarklet.ts), which
 * never gets to a server, or from the share menu of the system in the query (see public/manifest.webmanifest).
 */
export function useIncomingLink(onLinks: (links: string) => void): void {
  const actions = useStableActions({ onLinks });

  useEffect(() => {
    if (Platform.OS !== "web") return;
    function take() {
      const { hash, search, pathname } = window.location;
      const handedOver = [hash.slice(1), search].flatMap((part) => {
        const params = new URLSearchParams(part);
        return ["link", "text"].map((name) => params.get(name) ?? "");
      });
      const links = findLinks(handedOver.join("\n")).join("\n");
      if (!links) return;
      // Or a reload would bring it back.
      window.history.replaceState(null, "", pathname);
      actions.onLinks(links);
    }
    take();
    // The bookmark uses a tab again that it has opened before.
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, [actions]);
}
