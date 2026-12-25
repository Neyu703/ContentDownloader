import { spawn, type ChildProcess } from "node:child_process";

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
    const lines = lineBuffer.split("\n");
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

/** Stops a running yt-dlp together with whatever it started (ffmpeg). */
function stopProcess(child: ChildProcess): void {
  if (process.platform !== "win32") {
    // yt-dlp shuts down its ffmpeg child itself on an interrupt.
    child.kill("SIGINT");
    return;
  }
  // pip's yt-dlp.exe is only a launcher for the real process, so the whole tree has to go.
  spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }).on("error", () => child.kill());
}

/**
 * Runs yt-dlp with the given CLI args, resolving with stdout on exit code 0, rejecting with stderr otherwise.
 * Aborting `signal` stops the process; the promise then rejects once it has exited, so its files are free.
 */
export function runYtDlp(args: string[], onLine?: (line: string) => void, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const child = spawn("yt-dlp", onLine ? [...args, "--newline", "--no-color"] : args, { windowsHide: true });

    let stdout = "";
    let stderr = "";
    const stdoutHandler = makeChunkHandler((text) => (stdout += text), onLine);
    const stderrHandler = makeChunkHandler((text) => (stderr += text), onLine, "[stderr] ");
    child.stdout.on("data", stdoutHandler.onData);
    child.stderr.on("data", stderrHandler.onData);

    const onAbort = () => stopProcess(child);
    signal?.addEventListener("abort", onAbort, { once: true });

    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      stdoutHandler.flush();
      stderrHandler.flush();
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) reject(signal.reason);
      else if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
    });
  });
}
