import { useEffect } from "react";
import { downloader } from "./index";

/** How often the page asks for downloads that the server has started on its own. */
const SYNC_INTERVAL_MS = 60_000;

/** Renders nothing; mounted once for the app's lifetime, like HistoryRecorder. */
export function SubscriptionWatcher() {
  useEffect(() => {
    if (!downloader.syncSubscriptions) return;
    // Without a server, or with an older one, there is nothing to take over.
    const sync = () => void downloader.syncSubscriptions!().catch(() => {});
    sync();
    const timer = setInterval(sync, SYNC_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);
  return null;
}
