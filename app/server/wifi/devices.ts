import fs from "node:fs";
import { randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { dataFile, writeDataFile } from "../dataFiles.js";
import { sha256 } from "../utils.js";

const STATE_FILE = dataFile("paired-devices.json");
const COOKIE_NAME = "reaper_device";
const COOKIE_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
// Without characters that look alike: 31 of them in 8 places make about 850 billion codes.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
const MAX_WRONG_CODES = 5;
const WRONG_CODES_WINDOW_MS = 60_000;
const LAST_SEEN_PRECISION_MS = 60 * 60 * 1000;

interface StoredDevice {
  id: string;
  name: string;
  /** Only the hash is kept, so that nobody who reads the file gets in with it. */
  tokenHash: string;
  pairedAt: string;
  lastSeenAt: string;
}

export type PairedDevice = Omit<StoredDevice, "tokenHash">;

interface State {
  isOn: boolean;
  devices: StoredDevice[];
}

export type PairingResult = { cookie: string } | { errorKey: "errors.wrongCode" | "errors.tooManyCodes" };

let state: State | null = null;
let code = newCode();
let wrongCodeTimes: number[] = [];

function newCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

function read(): State {
  try {
    const { isOn, devices } = JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) as State;
    return { isOn: isOn === true, devices: Array.isArray(devices) ? devices : [] };
  } catch {
    // Not there yet, or damaged: closed is the safe start.
    return { isOn: false, devices: [] };
  }
}

/** A pairing lasts as long as the browser's cookie; one without a date has ended. */
const isCurrent = (device: StoredDevice | null): boolean => Date.now() - Date.parse(device?.pairedAt ?? "") < COOKIE_MAX_AGE_SECONDS * 1000;

/** The state without the devices whose pairing has ended since. */
function load(): State {
  state ??= read();
  const devices = state.devices.filter(isCurrent);
  if (devices.length < state.devices.length) save({ ...state, devices });
  return state;
}

function save(next: State): void {
  state = next;
  writeDataFile(STATE_FILE, JSON.stringify(next, null, 2), { encoding: "utf-8", mode: 0o600 });
}

export function isWifiAccessOn(): boolean {
  return load().isOn;
}

export function saveWifiAccess(isOn: boolean): void {
  save({ ...load(), isOn });
}

export function pairedDevices(): PairedDevice[] {
  return load().devices.map(({ tokenHash, ...device }) => device);
}

/** The device has to be paired again afterwards. Returns false if it is unknown. */
export function removeDevice(id: string): boolean {
  const { isOn, devices } = load();
  const rest = devices.filter((device) => device.id !== id);
  if (rest.length === devices.length) return false;
  save({ isOn, devices: rest });
  return true;
}

/** What the next device has to enter. Every pairing uses it up. */
export function pairingCode(): string {
  return code;
}

const BROWSERS: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/Firefox|FxiOS/, "Firefox"],
  [/OPR/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS/, "Mac"],
  [/Linux/, "Linux"],
];

function deviceName(userAgent = ""): string {
  const find = (names: [RegExp, string][]) => names.find(([pattern]) => pattern.test(userAgent))?.[1];
  return [find(SYSTEMS), find(BROWSERS)].filter(Boolean).join(" · ") || "?";
}

/** Trades the code for a token of the device's own, sent as a cookie that no script can read. */
export function pairDevice(entered: string, userAgent?: string): PairingResult {
  const now = Date.now();
  wrongCodeTimes = wrongCodeTimes.filter((time) => now - time < WRONG_CODES_WINDOW_MS);
  if (wrongCodeTimes.length >= MAX_WRONG_CODES) return { errorKey: "errors.tooManyCodes" };
  if (!timingSafeEqual(sha256(entered.toUpperCase().replace(/[^A-Z0-9]/g, "")), sha256(code))) {
    wrongCodeTimes.push(now);
    return { errorKey: "errors.wrongCode" };
  }

  code = newCode();
  const token = randomBytes(32).toString("base64url");
  const pairedAt = new Date(now).toISOString();
  const device = { id: randomUUID(), name: deviceName(userAgent), tokenHash: sha256(token).toString("hex"), pairedAt, lastSeenAt: pairedAt };
  save({ ...load(), devices: [...load().devices, device] });
  // Not "Secure": the home network has no certificate, and the browser would drop the cookie.
  return { cookie: `${COOKIE_NAME}=${token}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; HttpOnly; SameSite=Strict` };
}

function sentToken(req: IncomingMessage): string | null {
  const cookies = (req.headers.cookie ?? "").split(";").map((cookie) => cookie.trim());
  return cookies.find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1) ?? null;
}

/** Whether the request comes from a paired device. */
export function isPaired(req: IncomingMessage): boolean {
  const token = sentToken(req);
  if (!token) return false;
  const tokenHash = sha256(token).toString("hex");
  const current = load();
  const device = current.devices.find((candidate) => candidate.tokenHash === tokenHash);
  if (!device) return false;
  if (Date.now() - Date.parse(device.lastSeenAt) > LAST_SEEN_PRECISION_MS) {
    const seen = { ...device, lastSeenAt: new Date().toISOString() };
    save({ ...current, devices: current.devices.map((other) => (other === device ? seen : other)) });
  }
  return true;
}
