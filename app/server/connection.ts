import net from "node:net";
import { delay } from "./utils.js";

const HTTP_PORT = 80;
const HTTPS_PORT = 443;
/** Asked for updates of yt-dlp anyway, so it tells whether the server is online at all. */
const REFERENCE_HOST = "github.com";
const CONNECTION_TIMEOUT_MS = 5000;
const CHECK_INTERVAL_MS = 5000;

/** Whether a connection to this port can be opened. */
function connects(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: CONNECTION_TIMEOUT_MS });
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
 * Whether the site behind `url` can be reached or the server is online at all.
 * A site that does not answer while others do is no reason to wait. Mirrors canReach() in DownloadQueue.kt.
 */
export async function canReach(url: string): Promise<boolean> {
  const { hostname, port, protocol } = new URL(url);
  const isSiteThere = await connects(hostname, Number(port) || (protocol === "http:" ? HTTP_PORT : HTTPS_PORT));
  return isSiteThere || connects(REFERENCE_HOST, HTTPS_PORT);
}

/**
 * Runs `attempt`. If it fails while the server is offline, it calls `onWaiting`, waits until that is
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
