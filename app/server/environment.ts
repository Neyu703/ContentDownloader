import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { log } from "./log.js";
import { delay, errorMessage, spawnForOutput } from "./utils.js";
import { runYtDlp } from "./ytdlpProcess.js";

export const DOWNLOADS_DIR = path.join(process.cwd(), "downloads");

export const AUDIO_QUALITIES = ["128", "192", "320", "m4a", "opus", "flac"] as const;
export const VIDEO_QUALITIES = ["360", "480", "720", "1080", "1440", "2160", "best"] as const;

/** SponsorBlock's kinds of segments that can be cut out; mirrored by SEGMENT_KINDS in app/downloader/downloadOptions.ts. */
export const SEGMENT_KINDS = ["sponsor", "selfpromo", "interaction", "intro", "outro", "preview", "music_offtopic"] as const;

/** How many playlist entries a platform's fetchPlaylistInfo() lists per call — mirrored by PAGE_SIZE in DownloadQueue.kt. */
export const PLAYLIST_PAGE_SIZE = 50;

// A transient failure (network blip, a momentarily unreachable PyPI) shouldn't leave the
// container stuck on a stale build until its next restart, so this retries with a linearly
// growing delay (5s, 10s, 15s, ... up to ~140s total) before finally giving up and just warning —
// the next scheduled run (see startPeriodicYtDlpUpdates() below) picks it back up from there.
export const UPDATE_RETRY_ATTEMPTS = 8;
const UPDATE_RETRY_DELAY_MS = 5000;

export interface EngineStatus {
  version: string | null;
  /** When an update last worked, in this run of the server. */
  updatedAt: number | null;
  /** Why the last try failed, unless it worked. */
  errorKey?: string;
  errorParams?: Record<string, string | number>;
  /** Null until it was looked for. */
  hasFfmpeg: boolean | null;
  /** Whether the script is there that gets YouTube's PO tokens. */
  hasYoutubeToken: boolean;
}

/** Whether this is the installed Windows program, which brings its own tools (see launcher.ts). */
export const isPackaged = (): boolean => process.env.REAPER_PACKAGED === "1";

let lastUpdate: Omit<EngineStatus, "version" | "hasFfmpeg" | "hasYoutubeToken"> = { updatedAt: null };
let runningUpgrade: Promise<void> | null = null;

export function getEngineStatus(): EngineStatus {
  return { version: cachedYtDlpVersion, ...lastUpdate, hasFfmpeg: cachedFfmpegAvailable, hasYoutubeToken: hasPotProviderScript() };
}

/** One try, shared by everyone who asks for it meanwhile: two pips at once would get in each other's way. */
function upgradeYtDlp(): Promise<void> {
  runningUpgrade ??= upgradeYtDlpFiles()
    .then(() => {
      log.info("engine.update", "yt-dlp ist auf dem neuesten Stand");
      lastUpdate = { updatedAt: Date.now() };
    })
    .catch((err: unknown) => {
      // pip says a lot before it comes to the point.
      const raw = errorMessage(err).split("\n").filter((line) => line.startsWith("ERROR:")).at(-1) ?? errorMessage(err);
      lastUpdate = { updatedAt: lastUpdate.updatedAt, errorKey: "errors.engineUpdateFailed", errorParams: { raw } };
      throw err;
    })
    .finally(() => {
      runningUpgrade = null;
    });
  return runningUpgrade;
}

/** Tries once, for someone who is waiting for the answer. */
export async function updateEngineNow(): Promise<EngineStatus> {
  // The status says how it went.
  await upgradeYtDlp().catch(() => {});
  await checkYtDlpVersion();
  return getEngineStatus();
}

export async function updateYtDlp(): Promise<void> {
  for (let attempt = 1; attempt <= UPDATE_RETRY_ATTEMPTS; attempt++) {
    try {
      await upgradeYtDlp();
      return;
    } catch (err) {
      if (attempt === UPDATE_RETRY_ATTEMPTS) {
        log.warn("engine.update", "yt-dlp Selbst-Update fehlgeschlagen", { error: errorMessage(err) });
        return;
      }
      await delay(UPDATE_RETRY_DELAY_MS * attempt);
    }
  }
}

// A one-time update at boot isn't enough to guarantee yt-dlp stays functional: this server can
// run for days without a restart while YouTube keeps shifting its PO-token/SABR enforcement, so
// the pinned nightly build drifts stale. Re-running the same update on a fixed interval keeps a
// long-lived container current without needing a restart. unref()'d so the timer itself never
// keeps the process alive.
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;

export function startPeriodicYtDlpUpdates(): void {
  setInterval(() => {
    updateYtDlp().then(checkYtDlpVersion);
  }, UPDATE_INTERVAL_MS).unref();
}

// yt-dlp's own `--update-to` self-updater refuses to run against a pip-managed install (its
// is_non_updateable() check just tells you to use pip instead), so keeping pace with YouTube's
// frequently-changing PO-token/SABR enforcement — only handled in pre-release builds, not yet in
// stable — has to go through pip instead. Same install command and --break-system-packages
// fallback as the initial install (Dockerfile / session-start.sh), just with --upgrade added. The
// [default] extras bring mutagen, which writes the cover into Opus and FLAC files.
async function upgradeYtDlpFiles(): Promise<string> {
  // The Windows program brings a yt-dlp.exe of its own, which pip knows nothing about.
  if (isPackaged()) return await spawnForOutput("yt-dlp", ["--update-to", "nightly"]);
  try {
    return await spawnForOutput("pip3", ["install", "--user", "--upgrade", "--pre", "yt-dlp[default]"]);
  } catch {
    return await spawnForOutput("pip3", ["install", "--user", "--upgrade", "--pre", "--break-system-packages", "yt-dlp[default]"]);
  }
}

const POT_PROVIDER_SCRIPT = path.join(os.homedir(), "bgutil-ytdlp-pot-provider", "server", "build", "generate_once.js");

function checkFfmpeg(): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-version"], { windowsHide: true });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

// Cached at startup by checkEnvironment() so every download log can stamp its own yt-dlp/ffmpeg
// versions without re-invoking either binary per job.
let cachedYtDlpVersion: string | null = null;
let cachedFfmpegAvailable: boolean | null = null;

/** The yt-dlp version detected at startup, or null if it couldn't be determined yet/at all. */
export function getYtDlpVersion(): string | null {
  return cachedYtDlpVersion;
}

/** Whether ffmpeg was found on PATH at startup, or null if that check hasn't run yet. */
export function isFfmpegAvailable(): boolean | null {
  return cachedFfmpegAvailable;
}

async function checkYtDlpVersion(): Promise<void> {
  try {
    const version = (await runYtDlp(["--version"])).trim();
    // Looked up again after every update, which often brings nothing new.
    if (version !== cachedYtDlpVersion) log.info("engine.version", `yt-dlp Version: ${version}`);
    cachedYtDlpVersion = version;
  } catch (err) {
    log.warn("engine.version", "yt-dlp nicht erreichbar", { error: errorMessage(err) });
  }
}

async function checkFfmpegAvailable(): Promise<void> {
  cachedFfmpegAvailable = await checkFfmpeg();
  if (!cachedFfmpegAvailable) {
    log.warn("ffmpeg.missing", "ffmpeg wurde nicht gefunden (PATH?). MP3/MP4-Konvertierung wird fehlschlagen.");
  }
}

const hasPotProviderScript = (): boolean => fs.existsSync(POT_PROVIDER_SCRIPT);

function checkPotProviderScript(): void {
  if (!hasPotProviderScript()) {
    log.warn(
      "token.missing",
      `PO-Token-Skript fehlt unter ${POT_PROVIDER_SCRIPT}. YouTube-Downloads können mit HTTP 403 fehlschlagen.`
    );
  }
}

// Surfaces broken pieces of the download chain (yt-dlp, ffmpeg, PO-token script) at startup
// instead of only as a cryptic error deep inside a job.
export async function checkEnvironment(): Promise<void> {
  await checkYtDlpVersion();
  await checkFfmpegAvailable();
  checkPotProviderScript();
}

/** Looks at what is there before the update too, so that the status is right while it runs, or without a connection. */
export async function prepareEngine(): Promise<void> {
  await checkEnvironment();
  await updateYtDlp();
  await checkYtDlpVersion();
}
