import { useCallback, useEffect, useState } from "react";
import { downloader } from "../downloader";
import type { SubscriptionList } from "../downloader/types";
import { errorText } from "../lib/errorText";

/** The followed lists, and one change of them at a time. */
export function useSubscriptions() {
  const [list, setList] = useState<SubscriptionList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /** Names what is going on, so that its button shows it. */
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoadError(null);
    downloader.getSubscriptions().then(setList, (err: unknown) => setLoadError(errorText(err)));
  }, []);

  useEffect(reload, [reload]);

  /** Returns whether it worked. */
  async function run(name: string, change: () => Promise<SubscriptionList>): Promise<boolean> {
    setBusy(name);
    setActionError(null);
    try {
      setList(await change());
      return true;
    } catch (err) {
      setActionError(errorText(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return { list, loadError, actionError, busy, reload, run };
}
