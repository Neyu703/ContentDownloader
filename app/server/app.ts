import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { hasValidKey } from "./auth.js";
import { deleteCookies, deleteSiteCookies, getCookieSites, getCookiesStatus, saveCookies } from "./cookies.js";
import { deleteDownloadFiles, findDownloadFile, getStorage } from "./downloadFiles.js";
import {
  cancelDownload,
  getParallelDownloads,
  moveDownloadToFront,
  pauseDownload,
  resumeDownload,
  setParallelDownloads,
} from "./downloadQueue.js";
import { AUDIO_QUALITIES, DOWNLOADS_DIR, getEngineStatus, isPackaged, SEGMENT_KINDS, updateEngineNow, VIDEO_QUALITIES } from "./environment.js";
import { readTags, writeTags, type AudioTags } from "./mediaFile.js";
import { countJobs, getJob, markPaused, markResumed, removeJob, type JobRequest } from "./jobStore.js";
import { reschedule, startDownload, unschedule } from "./jobs.js";
import { changeSubscription, checkSubscription, follow, getSubscriptions, unfollow } from "./subscriptions.js";
import { log } from "./log.js";
import { detectPlatform } from "./platforms/registry.js";
import { searchOn } from "./platforms/search.js";
import { endRecording } from "./recordings.js";
import { readReport } from "./report.js";
import { errorMessage, isHttpOrHttps, sanitizeFilename } from "./utils.js";
import { getWifiStatus, isWifiAccessAvailable, setWifiAccess } from "./wifi/access.js";
import { isPaired, pairDevice, removeDevice } from "./wifi/devices.js";
import { isZip, prepareZip, sendZip } from "./zip.js";
import { isPlaylistCapable, type ClipRange, type MediaFormat, type Platform } from "./platforms/Platform.js";

fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
// The hosted web app on GitHub Pages; compared as a whole string.
const PAGES_ORIGIN = "https://neyu703.github.io";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const DOWNLOAD_ID_PATTERN = /^[0-9a-f-]{36}$/i;
const LANGUAGE_TAG_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i;
// Every request body is a handful of short fields or a cookies.txt export (at most tens of KB) —
// a generous but bounded limit blocks abuse without risking a legitimate request.
const JSON_BODY_LIMIT = 512 * 1024;
const AUDIO_EXTENSIONS = ["mp3", "m4a", "opus", "flac"];
const MAX_TAG_LENGTH = 500;
const THUMBNAIL_TIMEOUT_MS = 20_000;
/** The exported web app. */
const publicDir = () => path.join(process.cwd(), "public");

/** Of the files that downloads end up as. */
const MEDIA_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".opus": "audio/ogg",
  ".flac": "audio/flac",
  ".mp4": "video/mp4",
  ".gif": "image/gif",
};

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

/** Where a request comes in: on this computer itself, or from the home network (see wifi/access.ts). */
type Listener = "local" | "wifi";

class PayloadTooLargeError extends Error {}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

/**
 * A plain quoted filename can't safely carry non-ASCII bytes over an HTTP header (Node throws on
 * non-Latin1 header values), so titles with e.g. Cyrillic/CJK characters need the RFC 5987
 * `filename*=` form alongside an ASCII-only fallback.
 */
function contentDispositionHeader(filename: string, type: "attachment" | "inline"): string {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, "_");
  return `${type}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let overLimit = false;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > limit) {
        // Reject once, but keep draining the socket instead of destroying it — killing the
        // connection mid-upload surfaces as an ECONNRESET on the client instead of our 413.
        if (!overLimit) reject(new PayloadTooLargeError());
        overLimit = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Reads and parses a JSON request body, or returns undefined for an empty one. */
async function parseJsonBody(req: IncomingMessage): Promise<unknown> {
  const buf = await readBody(req, JSON_BODY_LIMIT);
  if (buf.length === 0) return undefined;
  return JSON.parse(buf.toString("utf-8"));
}

/** Runs `handler` with the parsed JSON body, writing the shared 413/400 response if parsing fails. */
async function withJsonBody(
  req: IncomingMessage,
  res: ServerResponse,
  handler: (body: Record<string, unknown> | undefined) => void | Promise<void>
): Promise<void> {
  let body: unknown;
  try {
    body = await parseJsonBody(req);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendJson(res, 413, { errorKey: "errors.payloadTooLarge" });
    } else {
      sendJson(res, 400, { errorKey: "errors.invalidJson" });
    }
    return;
  }
  await handler(body as Record<string, unknown> | undefined);
}

/** Detects the platform for `url`, writing the shared 400 response if none matches. Returns the platform, or null. */
function requirePlatform(url: unknown, res: ServerResponse): Platform | null {
  const platform = typeof url === "string" ? detectPlatform(url) : null;
  if (platform) return platform;
  sendJson(res, 400, { errorKey: "errors.invalidUrl" });
  return null;
}

/** Runs `answer`, writing the shared 502 response if the platform fails, e.g. in lookUpInfo(). */
async function withPlatformErrors(res: ServerResponse, platform: Platform, answer: () => Promise<void>): Promise<void> {
  try {
    await answer();
  } catch (err) {
    const { key, params } = platform.describeError(err);
    sendJson(res, 502, { errorKey: key, errorParams: params });
  }
}

/**
 * Whether the page was opened under an address of this very server. A foreign site can point its own name at a
 * computer in the home network, and its pages would then pass for ours; only the Host header gives them away.
 */
function hasOwnHost(req: IncomingMessage, listensTo: Listener): boolean {
  const { hostname } = new URL(`http://${req.headers.host}`);
  if (listensTo === "wifi") return hostname === req.socket.localAddress;
  // Behind HOST there may be a proxy or a name of the user's own.
  return Boolean(process.env.HOST) || LOCAL_HOSTS.has(hostname);
}

/** Mirrors the old `cors()` middleware: reflects a localhost or the Pages Origin, 500s for anything else, passes through with none. */
function applyCors(req: IncomingMessage, res: ServerResponse, listensTo: Listener): boolean {
  const { origin } = req.headers;
  if (!origin) return true;
  // The page served from here; nothing else has any business in the home network's access.
  if (listensTo === "wifi") {
    if (origin === `http://${req.headers.host}`) return true;
    sendJson(res, 403, { errorKey: "errors.corsRejected" });
    return false;
  }
  if (LOCAL_ORIGIN.test(origin) || origin === PAGES_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    return true;
  }
  sendJson(res, 500, { errorKey: "errors.corsRejected" });
  return false;
}

function handlePreflight(req: IncomingMessage, res: ServerResponse): void {
  // Private Network Access preflight. applyCors() has already rejected disallowed origins.
  if (req.headers.origin && req.headers["access-control-request-private-network"] === "true") {
    res.setHeader("Access-Control-Allow-Private-Network", "true");
  }
  res.writeHead(204, {
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] ?? "Content-Type",
  });
  res.end();
}

/** `access` tells the page whether it may use the server, and whether it may manage it. */
async function handlePing(req: IncomingMessage, res: ServerResponse, listensTo: Listener): Promise<void> {
  const local = isWifiAccessAvailable() ? "local" : "unmanaged";
  const access = listensTo === "local" ? local : isPaired(req) ? "paired" : "pairingRequired";
  sendJson(res, 200, { ok: true, service: "content-downloader-server", access });
}

async function handlePair(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, (body) => {
    const result = pairDevice(String(body?.code ?? ""), req.headers["user-agent"]);
    if ("errorKey" in result) {
      sendJson(res, result.errorKey === "errors.tooManyCodes" ? 429 : 403, result);
      return;
    }
    res.setHeader("Set-Cookie", result.cookie);
    sendJson(res, 200, { ok: true });
  });
}

async function handleGetWifi(res: ServerResponse): Promise<void> {
  if (isWifiAccessAvailable()) sendJson(res, 200, await getWifiStatus());
  else sendJson(res, 404, { errorKey: "errors.notFound" });
}

async function handlePostWifi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, async (body) => {
    await setWifiAccess(body?.isOn === true);
    await handleGetWifi(res);
  });
}

async function handleDeleteDevice(res: ServerResponse, id: string): Promise<void> {
  removeDevice(id);
  await handleGetWifi(res);
}

async function handleInfo(res: ServerResponse, query: URLSearchParams): Promise<void> {
  const platform = requirePlatform(query.get("url"), res);
  if (!platform) return;

  await withPlatformErrors(res, platform, async () => sendJson(res, 200, await platform.lookUpInfo()));
}

/** The video's preview picture, passed on so that the web page can save it (its host sends no CORS headers). */
async function handleThumbnail(res: ServerResponse, query: URLSearchParams): Promise<void> {
  const platform = requirePlatform(query.get("url"), res);
  if (!platform) return;

  await withPlatformErrors(res, platform, async () => {
    const { thumbnail } = await platform.lookUpInfo();
    const picture = await fetchPicture(thumbnail);
    if (!picture) {
      sendJson(res, 502, { errorKey: "errors.thumbnailFailed" });
      return;
    }
    res.writeHead(200, { "Content-Type": picture.type, "Content-Length": picture.data.length });
    res.end(picture.data);
  });
}

/** The subtitles of a video as an SRT file. */
async function handleSubtitles(res: ServerResponse, query: URLSearchParams): Promise<void> {
  const platform = requirePlatform(query.get("url"), res);
  if (!platform) return;

  const language = parseLanguageTag(query.get("language"));
  await withPlatformErrors(res, platform, async () => {
    const subtitles = language ? await platform.fetchSubtitles(language) : null;
    if (subtitles === null) {
      sendJson(res, 502, { errorKey: "errors.subtitlesFailed" });
      return;
    }
    res.writeHead(200, { "Content-Type": "application/x-subrip; charset=utf-8" });
    res.end(subtitles);
  });
}

/** Null unless `url` answers with a picture. */
async function fetchPicture(url: string | null): Promise<{ type: string; data: Buffer } | null> {
  if (!url || !isHttpOrHttps(new URL(url))) return null;
  const response = await fetch(url, { signal: AbortSignal.timeout(THUMBNAIL_TIMEOUT_MS) });
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.startsWith("image/")) return null;
  return { type, data: Buffer.from(await response.arrayBuffer()) };
}

async function handlePlaylistInfo(res: ServerResponse, query: URLSearchParams): Promise<void> {
  const platform = requirePlatform(query.get("url"), res);
  if (!platform) return;
  if (!isPlaylistCapable(platform)) {
    sendJson(res, 400, { errorKey: "errors.playlistNotSupported" });
    return;
  }
  const start = Number(query.get("start") ?? 1);
  if (!Number.isInteger(start) || start < 1) {
    sendJson(res, 400, { errorKey: "errors.invalidStartIndex" });
    return;
  }

  await withPlatformErrors(res, platform, async () => sendJson(res, 200, await platform.fetchPlaylistInfo(start)));
}

async function handleSearch(res: ServerResponse, query: URLSearchParams): Promise<void> {
  const text = query.get("query")?.trim();
  const platform = text ? searchOn(query.get("site"), text) : null;
  if (!platform) {
    sendJson(res, 400, { errorKey: "errors.unknown" });
    return;
  }
  await withPlatformErrors(res, platform, async () => sendJson(res, 200, { entries: (await platform.fetchPlaylistInfo()).entries }));
}

function parseLanguageTag(value: unknown): string | undefined {
  return typeof value === "string" && LANGUAGE_TAG_PATTERN.test(value) ? value : undefined;
}

/** Longer ones would take up hundreds of MB; mirrored by MAX_GIF_SECONDS in lib/clip.ts. */
const MAX_GIF_SECONDS = 30;

function parseClip(value: unknown): ClipRange | undefined {
  const { start, end } = (value ?? {}) as Partial<Record<keyof ClipRange, unknown>>;
  return typeof start === "number" && typeof end === "number" && start >= 0 && end > start ? { start, end } : undefined;
}

/** Further ahead is more likely a wrong clock than a wish. */
const MAX_SCHEDULE_MS = 31 * 24 * 60 * 60 * 1000;

/** A time to start at (ms epoch): undefined for right away, null for one that makes no sense. */
function parseStartAt(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value - Date.now() > MAX_SCHEDULE_MS) return null;
  // A past one is due, for example because the clocks differ a little.
  return value > Date.now() ? value : undefined;
}

/** The download that a request body asks for, writing the shared 400 response if it makes no sense. */
function requireJobRequest(body: Record<string, unknown> | undefined, res: ServerResponse): { request: JobRequest; platform: Platform } | null {
  const { format, quality } = body ?? {};
  const platform = requirePlatform(body?.url, res);
  if (!platform) return null;
  if (format !== "audio" && format !== "video") {
    sendJson(res, 400, { errorKey: "errors.invalidFormat" });
    return null;
  }
  if (!isQuality(format, quality)) {
    sendJson(res, 400, { errorKey: "errors.invalidQuality" });
    return null;
  }

  const wantedSegments = Array.isArray(body?.skipSegments) ? body.skipSegments : [];
  const clip = parseClip(body?.clip);
  const options = {
    playsEverywhere: body?.playsEverywhere === true,
    // They end up in yt-dlp's command, so only known ones may pass.
    skipSegments: SEGMENT_KINDS.filter((kind) => wantedSegments.includes(kind)),
    // Part of a command too.
    audioLanguage: parseLanguageTag(body?.audioLanguage),
    splitChapters: body?.splitChapters === true,
    clip,
    subtitleLanguage: parseLanguageTag(body?.subtitleLanguage),
    evenLoudness: body?.evenLoudness === true,
    asGif: body?.asGif === true && format === "video" && clip !== undefined && clip.end - clip.start <= MAX_GIF_SECONDS,
    trackNumber: Number.isSafeInteger(body?.trackNumber) ? Number(body?.trackNumber) : undefined,
  };
  return { request: { url: String(body?.url), format, quality, options }, platform };
}

function isQuality(format: MediaFormat, quality: unknown): quality is string {
  const allowed: readonly string[] = format === "audio" ? AUDIO_QUALITIES : VIDEO_QUALITIES;
  return typeof quality === "string" && allowed.includes(quality);
}

async function handleConvert(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, (body) => {
    const wanted = requireJobRequest(body, res);
    if (!wanted) return;

    const startAt = parseStartAt(body?.startAt);
    if (startAt === null) {
      sendJson(res, 400, { errorKey: "errors.invalidStartTime" });
      return;
    }

    const jobId = randomUUID();
    startDownload(jobId, wanted.request, wanted.platform, startAt);
    // Lets the page know that the time was understood; older servers start at once.
    sendJson(res, 200, { jobId, ...(startAt !== undefined && { startAt }) });
  });
}

function handleGetSubscriptions(res: ServerResponse): void {
  sendJson(res, 200, getSubscriptions());
}

/** Follows the list behind a link and answers with all that are followed. */
async function handleFollow(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, async (body) => {
    const wanted = requireJobRequest(body, res);
    if (!wanted) return;
    const { platform, request } = wanted;
    if (!isPlaylistCapable(platform)) {
      sendJson(res, 400, { errorKey: "errors.cannotFollow" });
      return;
    }
    await withPlatformErrors(res, platform, async () => {
      const refusal = await follow(request, platform);
      if (refusal) sendJson(res, 400, { errorKey: refusal });
      else handleGetSubscriptions(res);
    });
  });
}

/** Pauses a subscription or changes what it downloads. */
async function handleChangeSubscription(req: IncomingMessage, res: ServerResponse, id: string): Promise<void> {
  await withJsonBody(req, res, (body) => {
    const { isPaused, format, quality } = body ?? {};
    const isFormatChange = (format === "audio" || format === "video") && isQuality(format, quality);
    const isKnown = changeSubscription(id, {
      ...(typeof isPaused === "boolean" && { isPaused }),
      ...(isFormatChange && { format, quality }),
    });
    if (isKnown) handleGetSubscriptions(res);
    else sendJson(res, 404, { errorKey: "errors.subscriptionNotFound" });
  });
}

async function handleCheckSubscription(res: ServerResponse, id: string): Promise<void> {
  await checkSubscription(id);
  handleGetSubscriptions(res);
}

async function handleUnfollow(res: ServerResponse, id: string): Promise<void> {
  unfollow(id);
  handleGetSubscriptions(res);
}

async function handleGetCookies(res: ServerResponse, listensTo: Listener): Promise<void> {
  // Which sites the user has an account on is nothing for the other devices.
  sendJson(res, 200, { ...getCookiesStatus(), ...(listensTo === "local" && { sites: getCookieSites() }) });
}

async function handlePostCookies(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, (body) => {
    const cookies = body?.cookies;
    if (typeof cookies !== "string" || !cookies.trim()) {
      sendJson(res, 400, { errorKey: "errors.cookiesEmpty" });
      return;
    }
    saveCookies(cookies);
    log.info("cookies.import", `Cookies importiert (${cookies.trim().split("\n").length} Zeilen)`);
    sendJson(res, 200, { ok: true });
  });
}

async function handleDeleteCookies(res: ServerResponse, searchParams: URLSearchParams): Promise<void> {
  const site = searchParams.get("site");
  if (site) deleteSiteCookies(site);
  else deleteCookies();
  log.info("cookies.delete", `Cookies entfernt (${site ?? "alle"})`);
  sendJson(res, 200, { ok: true });
}

/** Everything at a glance, for finding out from afar why something does not work. */
function getStatus() {
  const engine = getEngineStatus();
  return {
    ok: engine.version !== null && engine.hasFfmpeg === true,
    uptimeSeconds: Math.round(process.uptime()),
    engine,
    cookies: getCookiesStatus(),
    storage: getStorage(),
    parallel: getParallelDownloads(),
    jobs: countJobs(),
  };
}

/** The Windows program runs without a window that could be closed. */
function handleQuit(res: ServerResponse): void {
  // Ends the same way as on a signal from outside, see index.ts.
  res.on("finish", () => process.emit("SIGTERM", "SIGTERM"));
  sendJson(res, 200, { ok: true });
}

async function handlePostQueue(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, (body) => {
    if (setParallelDownloads(body?.parallel)) sendJson(res, 200, { parallel: getParallelDownloads() });
    else sendJson(res, 400, { errorKey: "errors.unknown" });
  });
}

async function handleGetJob(res: ServerResponse, jobId: string): Promise<void> {
  const job = getJob(jobId);
  if (!job) {
    sendJson(res, 404, { errorKey: "errors.jobNotFound" });
    return;
  }
  sendJson(res, 200, job);
}

async function handleGetReport(res: ServerResponse, jobId: string): Promise<void> {
  // The id becomes part of a file name.
  const log = DOWNLOAD_ID_PATTERN.test(jobId) ? readReport(jobId) : null;
  if (log === null) sendJson(res, 404, { errorKey: "errors.reportGone" });
  else sendJson(res, 200, { log });
}

/** Cancels a queued or running job, or discards a finished one together with its file. */
async function handleDeleteJob(res: ServerResponse, jobId: string): Promise<void> {
  const job = removeJob(jobId);
  if (!job) {
    sendJson(res, 404, { errorKey: "errors.jobNotFound" });
    return;
  }
  cancelDownload(jobId);
  unschedule(jobId);
  // Its files are named after it. Tracks nobody has heard about yet go with it.
  for (const id of [jobId, ...(job.tracks ?? []).map((track) => track.id)]) deleteDownloadFiles(id);
  sendJson(res, 200, { ok: true });
}

/** The finished audio file of a download, writing the shared 404 response if there is none. It outlives the job when the server restarts. */
function requireAudioFile(res: ServerResponse, id: string): string | null {
  // The id becomes part of a file name.
  const candidates = DOWNLOAD_ID_PATTERN.test(id) ? AUDIO_EXTENSIONS.map((ext) => path.join(DOWNLOADS_DIR, `${id}.${ext}`)) : [];
  const filePath = candidates.find((candidate) => fs.existsSync(candidate));
  if (filePath) return filePath;
  sendJson(res, 404, { errorKey: "errors.fileExpired" });
  return null;
}

async function handleGetTags(res: ServerResponse, jobId: string): Promise<void> {
  const filePath = requireAudioFile(res, jobId);
  if (filePath) sendJson(res, 200, await readTags(filePath));
}

async function handlePostTags(req: IncomingMessage, res: ServerResponse, jobId: string): Promise<void> {
  await withJsonBody(req, res, async (body) => {
    const filePath = requireAudioFile(res, jobId);
    if (!filePath) return;
    const text = (name: keyof AudioTags) => (typeof body?.[name] === "string" ? body[name].trim().slice(0, MAX_TAG_LENGTH) : "");
    await writeTags(filePath, { title: text("title"), artist: text("artist"), album: text("album") });
    sendJson(res, 200, { ok: true });
  });
}

/** What can be done to a job; whatever does not fit its state leaves it as it is. */
const JOB_ACTIONS: Record<string, (jobId: string) => void> = {
  pause: (jobId) => {
    // A live stream goes on without us, so what there is of it becomes the file.
    if (endRecording(jobId)) return;
    if (markPaused(jobId)) pauseDownload(jobId);
  },
  resume: (jobId) => {
    if (markResumed(jobId)) resumeDownload(jobId);
  },
  front: moveDownloadToFront,
};

/** Answers with the job as it is afterwards. */
async function handleJobAction(res: ServerResponse, jobId: string, action: string): Promise<void> {
  JOB_ACTIONS[action](jobId);
  await handleGetJob(res, jobId);
}

/** Moves the start of a scheduled job, or starts it now with `startAt: null`; answers with the job. */
async function handleScheduleJob(req: IncomingMessage, res: ServerResponse, jobId: string): Promise<void> {
  await withJsonBody(req, res, async (body) => {
    const startAt = parseStartAt(body?.startAt);
    if (startAt === null) {
      sendJson(res, 400, { errorKey: "errors.invalidStartTime" });
      return;
    }
    reschedule(jobId, startAt ?? null);
    await handleGetJob(res, jobId);
  });
}

/** Takes finished downloads with the names they are to have, and answers with the id of a ZIP of them and the ids of the files in it. */
async function handlePostZip(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await withJsonBody(req, res, (body) => {
    const wanted = Array.isArray(body?.files) ? (body.files as { id?: unknown; name?: unknown }[]) : [];
    const files = wanted.flatMap(({ id, name }) => {
      const filePath = findFinishedFile(String(id));
      return filePath ? [{ id: String(id), filePath, name: sanitizeFilename(String(name)) + path.extname(filePath) }] : [];
    });
    // The ids tell the page which files are in it; older pages only know the count.
    if (files.length > 0) sendJson(res, 200, { id: prepareZip(files), count: files.length, ids: files.map((file) => file.id) });
    else sendJson(res, 404, { errorKey: "errors.fileExpired" });
  });
}

/** The finished file of a download, named just `<id><extension>`: what is loaded or written on the way there is none. */
function findFinishedFile(id: string): string | null {
  // The id becomes part of a file name.
  if (!DOWNLOAD_ID_PATTERN.test(id)) return null;
  return findDownloadFile(id, (name) => Object.keys(MEDIA_TYPES).some((ext) => name === `${id}${ext}`));
}

/** The part of a file that a player asks for when it jumps; null for the whole file, or if the request makes no sense. */
function requestedRange(header: string | undefined, size: number): { start: number; end: number } | null {
  const [, first, last] = header?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (!first && !last) return null;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

/**
 * Sends a finished file as an attachment, or with `inline` to be played in the browser (headers only for
 * HEAD). The file stays for further downloads; dismissing the job or its expiry removes it.
 */
async function handleDownload(
  req: IncomingMessage,
  res: ServerResponse,
  id: string,
  query: URLSearchParams
): Promise<void> {
  if (!DOWNLOAD_ID_PATTERN.test(id)) {
    sendJson(res, 400, { errorKey: "errors.invalidDownloadId" });
    return;
  }

  if (isZip(id)) {
    res.writeHead(200, { "Content-Type": "application/zip", "Content-Disposition": contentDispositionHeader(`${sanitizeFilename(query.get("name") ?? "download")}.zip`, "attachment") });
    sendZip(res, id);
    return;
  }

  const filePath = findFinishedFile(id);
  if (!filePath) {
    sendJson(res, 404, { errorKey: "errors.fileNotFound" });
    return;
  }
  const ext = path.extname(filePath);
  const { size } = fs.statSync(filePath);

  const downloadName = sanitizeFilename(query.get("name") ?? "download") + ext;
  const isInline = query.has("inline");
  const range = isInline ? requestedRange(req.headers.range, size) : null;
  res.setHeader("Content-Disposition", contentDispositionHeader(downloadName, isInline ? "inline" : "attachment"));
  res.setHeader("Content-Length", range ? range.end - range.start + 1 : size);
  if (isInline) {
    res.setHeader("Content-Type", MEDIA_TYPES[ext]);
    res.setHeader("Accept-Ranges", "bytes");
  }
  if (range) {
    res.statusCode = 206;
    res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
  }
  if (req.method === "HEAD") {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath, range ?? undefined);
  stream.on("error", () => {
    // After the headers only a broken connection tells the browser that the file is incomplete.
    if (res.headersSent) {
      res.destroy();
      return;
    }
    for (const name of ["Content-Length", "Content-Range", "Accept-Ranges", "Content-Disposition"]) res.removeHeader(name);
    sendJson(res, 500, { errorKey: "errors.unknown" });
  });
  // A client that disconnects would otherwise leave the file open.
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

/** Resolves `requestPath` to an on-disk path, or null if it would lie outside `base`. */
function resolveStaticPath(base: string, requestPath: string): string | null {
  const resolved = path.join(base, decodeURIComponent(requestPath));
  return resolved.startsWith(base + path.sep) ? resolved : null;
}

/** Serves the exported web build from publicDir(), falling back to index.html for SPA navigation paths. */
function serveStatic(res: ServerResponse, pathname: string): void {
  // Also for a path without an extension: one that can't be decoded fails either way.
  const requested = resolveStaticPath(publicDir(), pathname);
  const target = path.extname(pathname) === "" ? path.join(publicDir(), "index.html") : requested;

  if (!target || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    sendJson(res, 404, { errorKey: "errors.notFound" });
    return;
  }

  res.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(target)] ?? "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
}

/**
 * Ping stays open so that a client can find the server. A download link is opened by the browser
 * itself, which can't add a header; its random id is only handed out to requests that had the key.
 */
function needsKey(pathname: string): boolean {
  return pathname.startsWith("/api/") && pathname !== "/api/ping" && !pathname.startsWith("/api/download/");
}

/** Writes the refusal and returns false unless the request may go on. */
function isAllowed(req: IncomingMessage, res: ServerResponse, pathname: string, listensTo: Listener): boolean {
  if (listensTo === "local") {
    if (!needsKey(pathname) || hasValidKey(req)) return true;
    sendJson(res, 401, { errorKey: "errors.serverKeyRequired" });
    return false;
  }
  // The page itself holds nothing secret and has to load before a code can be entered in it.
  if (!pathname.startsWith("/api/") || pathname === "/api/ping" || pathname === "/api/pair") return true;
  if (!isPaired(req)) {
    sendJson(res, 401, { errorKey: "errors.pairingRequired" });
    return false;
  }
  if (!isManagement(req.method, pathname)) return true;
  sendJson(res, 403, { errorKey: "errors.localOnly" });
  return false;
}

/** What only this computer may do: open the access to others, change the stored login or the queue, update yt-dlp and end the server. */
function isManagement(method: string | undefined, pathname: string): boolean {
  return pathname.startsWith("/api/wifi") || (pathname.startsWith("/api/subscriptions") && method !== "GET") || (["/api/cookies", "/api/engine", "/api/queue", "/api/quit"].includes(pathname) && method !== "GET");
}

/** The id in the path of a matched route. */
const idIn = (match: RegExpMatchArray): string => decodeURIComponent(match[1]);

const createApp = (listensTo: Listener) => async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
  try {
    if (!hasOwnHost(req, listensTo)) {
      sendJson(res, 403, { errorKey: "errors.corsRejected" });
      return;
    }
    if (!applyCors(req, res, listensTo)) return;
    if (req.method === "OPTIONS") {
      handlePreflight(req, res);
      return;
    }

    // This handler only ever runs for regular HTTP requests (never CONNECT/upgrade), so Node
    // always populates both of these despite their optional IncomingMessage types.
    const { pathname, searchParams } = new URL(req.url!, "http://internal");
    const method = req.method!;

    if (!isAllowed(req, res, pathname, listensTo)) return;

    if (method === "GET" && pathname === "/api/ping") return await handlePing(req, res, listensTo);
    if (method === "POST" && pathname === "/api/pair") return await handlePair(req, res);
    if (method === "GET" && pathname === "/api/wifi") return await handleGetWifi(res);
    if (method === "POST" && pathname === "/api/wifi") return await handlePostWifi(req, res);
    if (method === "GET" && pathname === "/api/info") return await handleInfo(res, searchParams);
    if (method === "GET" && pathname === "/api/thumbnail") return await handleThumbnail(res, searchParams);
    if (method === "GET" && pathname === "/api/subtitles") return await handleSubtitles(res, searchParams);
    if (method === "GET" && pathname === "/api/search") return await handleSearch(res, searchParams);
    if (method === "GET" && pathname === "/api/playlist-info") return await handlePlaylistInfo(res, searchParams);
    if (method === "POST" && pathname === "/api/convert") return await handleConvert(req, res);
    if (method === "GET" && pathname === "/api/subscriptions") return handleGetSubscriptions(res);
    if (method === "POST" && pathname === "/api/subscriptions") return await handleFollow(req, res);
    const subscriptionMatch = pathname.match(/^\/api\/subscriptions\/([^/]+)$/);
    if (subscriptionMatch && method === "POST") return await handleChangeSubscription(req, res, idIn(subscriptionMatch));
    if (subscriptionMatch && method === "DELETE") return await handleUnfollow(res, idIn(subscriptionMatch));
    const checkMatch = method === "POST" ? pathname.match(/^\/api\/subscriptions\/([^/]+)\/check$/) : null;
    if (checkMatch) return await handleCheckSubscription(res, idIn(checkMatch));
    if (method === "POST" && pathname === "/api/zip") return await handlePostZip(req, res);
    if (method === "GET" && pathname === "/api/cookies") return await handleGetCookies(res, listensTo);
    if (method === "POST" && pathname === "/api/cookies") return await handlePostCookies(req, res);
    if (method === "DELETE" && pathname === "/api/cookies") return await handleDeleteCookies(res, searchParams);

    if (method === "GET" && pathname === "/api/storage") return sendJson(res, 200, getStorage());
    if (method === "GET" && pathname === "/api/status") return sendJson(res, 200, getStatus());
    if (method === "GET" && pathname === "/api/engine") {
      // Only on the computer itself: another device could not run the setup there.
      return sendJson(res, 200, { ...getEngineStatus(), isInstalled: isPackaged() && listensTo === "local" });
    }
    if (method === "POST" && pathname === "/api/engine") return sendJson(res, 200, await updateEngineNow());

    if (method === "POST" && pathname === "/api/quit" && isPackaged()) return handleQuit(res);

    if (method === "GET" && pathname === "/api/queue") return sendJson(res, 200, { parallel: getParallelDownloads() });
    if (method === "POST" && pathname === "/api/queue") return await handlePostQueue(req, res);

    const reportMatch = method === "GET" ? pathname.match(/^\/api\/job\/([^/]+)\/report$/) : null;
    if (reportMatch) return await handleGetReport(res, idIn(reportMatch));

    const tagsMatch = pathname.match(/^\/api\/job\/([^/]+)\/tags$/);
    if (tagsMatch && method === "GET") return await handleGetTags(res, idIn(tagsMatch));
    if (tagsMatch && method === "POST") return await handlePostTags(req, res, idIn(tagsMatch));

    const jobMatch = pathname.match(/^\/api\/job\/([^/]+)$/);
    if (jobMatch && method === "GET") return await handleGetJob(res, idIn(jobMatch));
    if (jobMatch && method === "DELETE") return await handleDeleteJob(res, idIn(jobMatch));

    const scheduleMatch = method === "POST" ? pathname.match(/^\/api\/job\/([^/]+)\/schedule$/) : null;
    if (scheduleMatch) return await handleScheduleJob(req, res, idIn(scheduleMatch));
    const actionMatch = method === "POST" ? pathname.match(/^\/api\/job\/([^/]+)\/(pause|resume|front)$/) : null;
    if (actionMatch) return await handleJobAction(res, idIn(actionMatch), actionMatch[2]);

    const deviceMatch = method === "DELETE" ? pathname.match(/^\/api\/wifi\/devices\/([^/]+)$/) : null;
    if (deviceMatch) return await handleDeleteDevice(res, idIn(deviceMatch));

    const downloadMatch =
      method === "GET" || method === "HEAD" ? pathname.match(/^\/api\/download\/([^/]+)$/) : null;
    if (downloadMatch) return await handleDownload(req, res, idIn(downloadMatch), searchParams);

    if (method === "GET" && !pathname.startsWith("/api/")) {
      serveStatic(res, pathname);
      return;
    }

    sendJson(res, 404, { errorKey: "errors.notFound" });
  } catch (err) {
    log.error("request.failed", `${req.method} ${req.url?.split("?")[0]}`, { error: errorMessage(err) });
    // A handler already started its response (e.g. mid-stream) before failing — no fresh body can
    // go out, so just close the connection instead of leaving the client hanging forever.
    if (!res.headersSent) sendJson(res, 500, { errorKey: "errors.unknown" });
    else res.end();
  }
};

/** For requests from this computer. */
export const app = createApp("local");

/** For requests from the home network: everything but the page itself needs a paired device. */
export const wifiApp = createApp("wifi");

export default app;
