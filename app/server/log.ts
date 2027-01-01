import fs from "node:fs";
import path from "node:path";
import { dataFile } from "./dataFiles.js";

export const SERVER_LOG_FILE = dataFile("server.log");
/** Then it becomes server.old.log and a new one begins, so together they never take up more than twice that. */
const MAX_LOG_BYTES = 1024 * 1024;

type Level = "info" | "warn" | "error";
const PRINT: Record<Level, (message: string) => void> = {
  info: (message) => console.log(message),
  warn: (message) => console.warn(`WARNUNG: ${message}`),
  error: (message) => console.error(`FEHLER: ${message}`),
};

/**
 * Notes down what happened to the server itself: readable in the terminal, and as one JSON object per line in a file,
 * as nobody sees the terminal of a server in the background. What a download did is in its own log.
 */
function write(level: Level, event: string, message: string, details?: Record<string, unknown>): void {
  PRINT[level](details?.error ? `${message}: ${String(details.error)}` : message);
  try {
    fs.mkdirSync(path.dirname(SERVER_LOG_FILE), { recursive: true });
    if (fs.existsSync(SERVER_LOG_FILE) && fs.statSync(SERVER_LOG_FILE).size > MAX_LOG_BYTES) {
      fs.renameSync(SERVER_LOG_FILE, SERVER_LOG_FILE.replace(/log$/, "old.log"));
    }
    fs.appendFileSync(SERVER_LOG_FILE, `${JSON.stringify({ time: new Date().toISOString(), level, event, message, ...details })}\n`);
  } catch {
    // A full disk must not take the server down with it.
  }
}

export const log = {
  info: (event: string, message: string, details?: Record<string, unknown>) => write("info", event, message, details),
  warn: (event: string, message: string, details?: Record<string, unknown>) => write("warn", event, message, details),
  error: (event: string, message: string, details?: Record<string, unknown>) => write("error", event, message, details),
};
