import net from "node:net";
import { delay } from "./utils.js";

const HTTP_PORT = 80;
const HTTPS_PORT = 443;
/** Where yt-dlp's updates come from: as long as it answers, the computer is not offline. */
const REFERENCE_SITE = "https://github.com";
const CONNECTION_TIMEOUT_MS = 5000;
const CHECK_INTERVAL_MS = 5000;

/** Whether the site behind `url` can be reached, on the port of the link. */
export function canReach(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const { hostname, port, protocol } = new URL(url);
    const usedPort = Number(port) || (protocol === "http:" ? HTTP_PORT : HTTPS_PORT);
    const socket = net.connect({ host: hostname, port: usedPort, timeout: CONNECTION_TIMEOUT_MS });
    const finish = (isReachable: boolean) => {
      socket.destroy();
      resolve(isReachable);
    };
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

/** False only if neither the site of the link nor the reference site answers: a site that is down alone is no reason to wait. */
const isOnline = async (url: string): Promise<boolean> => (await canReach(url)) || canReach(REFERENCE_SITE);

/**
 * Runs `attempt`. If it fails while the computer is offline, it calls `onWaiting`, waits until that is
 * over and tries again, however long that takes. Mirrors whenOnline() in DownloadQueue.kt.
 */
export async function whenOnline<T>(url: string, attempt: () => Promise<T>, onWaiting: () => void, signal?: AbortSignal): Promise<T> {
  while (true) {
    try {
      return await attempt();
    } catch (err) {
      if (signal?.aborted || (await isOnline(url))) throw err;
    }
    onWaiting();
    do await delay(CHECK_INTERVAL_MS, signal);
    while (!(await isOnline(url)));
  }
}
