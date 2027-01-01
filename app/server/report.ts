import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getServerKey } from "./auth.js";
import { COOKIES_FILE } from "./cookies.js";
import { LOGS_DIR } from "./downloadLog.js";

/** Shorter values, such as "1" or "en", are no secret and would tear holes into every line. */
const MIN_SECRET_LENGTH = 8;
const COOKIE_VALUE_COLUMN = 6;

function storedCookieValues(): string[] {
  if (!fs.existsSync(COOKIES_FILE)) return [];
  const values = fs.readFileSync(COOKIES_FILE, "utf-8").split(/\r?\n/).map((line) => line.split("\t")[COOKIE_VALUE_COLUMN] ?? "");
  return values.filter((value) => value.length >= MIN_SECRET_LENGTH);
}

/** Takes out what must not leave this computer: the login, the server's key and the name of the user's folder. */
function redact(text: string): string {
  const secrets = [...storedCookieValues(), getServerKey()].filter(Boolean);
  const withoutSecrets = secrets.reduce((current, secret) => current.replaceAll(secret, "[…]"), text);
  return withoutSecrets.replaceAll(os.homedir(), "~");
}

/** The log of a download for passing on, or null once it is gone; only the latest ones are kept. */
export function readReport(jobId: string): string | null {
  const file = path.join(LOGS_DIR, `${jobId}.log`);
  return fs.existsSync(file) ? redact(fs.readFileSync(file, "utf-8")) : null;
}
