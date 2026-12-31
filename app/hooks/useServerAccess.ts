import { useEffect, useState } from "react";
import { downloader } from "../downloader";
import type { ServerAccess } from "../downloader/types";

/** What this browser may do with the server; null until it has answered, and always in the Android app. */
export function useServerAccess(): ServerAccess | null {
  const [access, setAccess] = useState<ServerAccess | null>(null);
  useEffect(() => {
    downloader.getServerAccess?.().then(setAccess);
  }, []);
  return access;
}
