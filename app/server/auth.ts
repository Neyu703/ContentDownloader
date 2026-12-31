import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

export const SERVER_KEY_HEADER = "x-api-key";

/** The key every API request has to carry, or "" while the server is open (the default). */
export function getServerKey(): string {
  return process.env.SERVER_KEY?.trim() ?? "";
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Clients percent-encode the key, because an HTTP header can't carry every character. */
function decodeHeader(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function hasValidKey(req: IncomingMessage): boolean {
  const key = getServerKey();
  if (!key) return true;
  const sent = req.headers[SERVER_KEY_HEADER];
  // Hashed first, so that the comparison takes the same time whatever the length of the guess.
  return typeof sent === "string" && timingSafeEqual(digest(decodeHeader(sent)), digest(key));
}
