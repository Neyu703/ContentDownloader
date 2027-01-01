import { spawn, type ChildProcess } from "node:child_process";
import { withCookiesCopy } from "./cookies.js";

/**
 * Builds a stream `data` handler that always accumulates the full text (for callers that need the
 * complete stdout/stderr, e.g. to JSON.parse it), and additionally splits it into lines and calls
 * `onLine` per line — buffering the trailing partial line across chunks — when `onLine` is given.
 */
function makeChunkHandler(accumulate: (text: string) => void, onLine?: (line: string) => void, linePrefix = "") {
  let lineBuffer = "";
  const onData = (chunk: Buffer) => {
    const text = chunk.toString();
    accumulate(text);
    if (!onLine) return;
    lineBuffer += text;
    // ffmpeg writes its progress over and over into the same line. A break at the very end may be half of a "\r\n".
    const lines = lineBuffer.split(/\r?\n|\r(?!$)/);
    // split() on a string always yields at least one element, so pop() can never be undefined here.
    lineBuffer = lines.pop()!;
    for (const line of lines) onLine(linePrefix + line);
  };
  // Flushes a trailing, not-yet-newline-terminated line once the stream closes — otherwise a final
  // line with no trailing "\n" (e.g. the process was killed mid-line) is silently dropped.
  const flush = () => {
    if (onLine && lineBuffer) onLine(linePrefix + lineBuffer);
    lineBuffer = "";
  };
  return { onData, flush };
}

/** Upper limit for a lookup that only reads metadata. Downloads have none: they may run for hours. */
export const QUERY_TIMEOUT_MS = 60_000;
/** How long an interrupted yt-dlp gets to exit on its own before it is killed. */
const KILL_GRACE_MS = 5_000;

export class YtDlpTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`yt-dlp did not answer within ${timeoutMs / 1000} s`);
    this.name = "YtDlpTimeoutError";
  }
}

/**
 * Ends the recording of a live stream. On an interrupt yt-dlp finishes the file as if the stream had ended. Windows
 * has none, so there the unfinished file stays behind.
 */
function endRecording(child: ChildProcess): void {
  if (process.platform === "win32") stopProcess(child);
  else child.kill("SIGINT");
}

/** Stops a running yt-dlp together with whatever it started (ffmpeg). */
function stopProcess(child: ChildProcess): void {
  if (process.platform !== "win32") {
    // yt-dlp shuts down its ffmpeg child itself on an interrupt.
    child.kill("SIGINT");
    // A hung process may ignore the interrupt.
    const killTimer = setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS);
    child.once("close", () => clearTimeout(killTimer));
    return;
  }
  // pip's yt-dlp.exe is only a launcher for the real process, so the whole tree has to go.
  spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }).on("error", () => child.kill());
}

/**
 * Runs yt-dlp with the given CLI args, resolving with stdout on exit code 0, rejecting with stderr otherwise.
 * Aborting `signal` stops the process; the promise then rejects once it has exited, so its files are free.
 * Aborting `recordingEnd` keeps what was recorded of a live stream; the promise then resolves.
 */
export function runYtDlp(args: string[], onLine?: (line: string) => void, signal?: AbortSignal, recordingEnd?: AbortSignal): Promise<string> {
  return withCookiesCopy(args, (ownArgs) => spawnYtDlp(ownArgs, onLine, signal, recordingEnd));
}

/** Every yt-dlp at work, so that none goes on without the server. */
const running = new Set<ChildProcess>();

/** For when the server itself stops. What is loaded so far stays. */
export function stopAllProcesses(): void {
  running.forEach(stopProcess);
}

function spawnYtDlp(args: string[], onLine?: (line: string) => void, signal?: AbortSignal, recordingEnd?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const child = spawn("yt-dlp", onLine ? [...args, "--newline", "--no-color"] : args, { windowsHide: true });
    running.add(child);

    let stdout = "";
    let stderr = "";
    const stdoutHandler = makeChunkHandler((text) => (stdout += text), onLine);
    const stderrHandler = makeChunkHandler((text) => (stderr += text), onLine, "[stderr] ");
    child.stdout.on("data", stdoutHandler.onData);
    child.stderr.on("data", stderrHandler.onData);

    const onAbort = () => stopProcess(child);
    signal?.addEventListener("abort", onAbort, { once: true });
    const onRecordingEnd = () => endRecording(child);
    recordingEnd?.addEventListener("abort", onRecordingEnd, { once: true });

    child.on("error", (err) => {
      running.delete(child);
      reject(err);
    });
    child.on("close", (code) => {
      running.delete(child);
      stdoutHandler.flush();
      stderrHandler.flush();
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) reject(signal.reason);
      else if (code === 0 || recordingEnd?.aborted) resolve(stdout);
      else reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
    });
  });
}

/**
 * Runs a metadata-only yt-dlp call with an overall time limit. It rejects with a YtDlpTimeoutError
 * as soon as the limit is reached, without waiting for the process: a helper it started could keep
 * the pipes open, and with them the request.
 */
export async function runYtDlpQuery(args: string[], timeoutMs: number = QUERY_TIMEOUT_MS): Promise<string> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const error = new YtDlpTimeoutError(timeoutMs);
      reject(error);
      controller.abort(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([runYtDlp(args, undefined, controller.signal), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
