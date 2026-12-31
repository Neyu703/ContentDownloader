import net from "node:net";
import { delay } from "./utils.js";

const HTTPS_PORT = 443;
const CONNECTION_TIMEOUT_MS = 5000;
const CHECK_INTERVAL_MS = 5000;

/** Whether the site behind `url` can be reached. */
export function canReach(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: new URL(url).hostname, port: HTTPS_PORT, timeout: CONNECTION_TIMEOUT_MS });
    const finish = (isReachable: boolean) => {
      socket.destroy();
      resolve(isReachable);
    };
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

/**
 * Runs `attempt`. If it fails while the site can't be reached, it calls `onWaiting`, waits until that is
 * over and tries again, however long that takes. Mirrors whenOnline() in DownloadQueue.kt.
 */
export async function whenOnline<T>(url: string, attempt: () => Promise<T>, onWaiting: () => void, signal?: AbortSignal): Promise<T> {
  while (true) {
    try {
      return await attempt();
    } catch (err) {
      if (signal?.aborted || (await canReach(url))) throw err;
    }
    onWaiting();
    do await delay(CHECK_INTERVAL_MS, signal);
    while (!(await canReach(url)));
  }
}
