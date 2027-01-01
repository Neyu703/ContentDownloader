import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Resolves after `ms` milliseconds — used to space out retries. Aborting `signal` rejects with its reason. */
export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Spawns `command` with `args`, resolving with stdout (or what `answer` names) on exit code 0, rejecting with an Error
 * (stderr, or a generic exit-code message when stderr is empty) otherwise. */
export function spawnForOutput(command: string, args: string[], answer: "stdout" | "stderr" = "stdout"): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) resolve(answer === "stdout" ? stdout : stderr);
      else reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
    });
  });
}

/** Whether `url` uses a scheme yt-dlp/the app actually supports (as opposed to e.g. ftp:, file:). */
export function isHttpOrHttps(url: URL): boolean {
  return url.protocol === "https:" || url.protocol === "http:";
}

/** A text as the name of a file or folder. */
export function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, "").trim() || "audio";
}
