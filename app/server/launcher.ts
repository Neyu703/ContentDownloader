// Starts the installed Windows program. Reaper.exe (app/windows) runs it as: start.js [--background | --quit]
import { spawn } from "node:child_process";
import path from "node:path";
import { delay } from "./utils.js";

const ADDRESS = `http://localhost:${process.env.PORT ?? 3001}`;
const PING_TIMEOUT_MS = 2_000;
const POLL_MS = 200;
const MAX_POLLS = 50;

/** Reaper.exe explains this one to the user, see launcher.nsi. */
export const EXIT_PORT_TAKEN = 3;

type PortState = "reaper" | "other" | "free";

async function checkPort(): Promise<PortState> {
  try {
    const response = await fetch(`${ADDRESS}/api/ping`, { signal: AbortSignal.timeout(PING_TIMEOUT_MS) });
    const { service } = (await response.json()) as { service?: unknown };
    return service === "content-downloader-server" ? "reaper" : "other";
  } catch (error) {
    // Only a refused connection fails this way; whatever else goes wrong, somebody answered or kept us waiting.
    return error instanceof TypeError ? "free" : "other";
  }
}

async function waitUntil(wanted: PortState): Promise<boolean> {
  for (let poll = 0; poll < MAX_POLLS; poll++) {
    if ((await checkPort()) === wanted) return true;
    await delay(POLL_MS);
  }
  return false;
}

function openBrowser(): void {
  spawn("rundll32", ["url.dll,FileProtocolHandler", ADDRESS], { windowsHide: true });
}

/** Resolves with the exit code, or with null if the server now runs in this very process. */
export async function launch(args: string[], startServer: () => Promise<unknown>): Promise<number | null> {
  const state = await checkPort();
  if (args.includes("--quit")) {
    if (state !== "reaper") return 0;
    await fetch(`${ADDRESS}/api/quit`, { method: "POST" });
    return (await waitUntil("free")) ? 0 : 1;
  }
  if (state === "other") return EXIT_PORT_TAKEN;

  if (state === "free") {
    // The programs that come along win over whatever else is installed.
    process.env.PATH = [path.join(process.cwd(), "tools"), process.env.PATH].join(path.delimiter);
    process.env.REAPER_PACKAGED = "1";
    await startServer();
    if (!(await waitUntil("reaper"))) return 1;
  }
  if (!args.includes("--background")) openBrowser();
  return state === "free" ? null : 0;
}
