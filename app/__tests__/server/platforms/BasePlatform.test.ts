import { EventEmitter } from "node:events";

const mockLogWrite = jest.fn();

jest.mock("node:child_process", () => ({ spawn: jest.fn() }));
jest.mock("node:fs", () => ({
  __esModule: true,
  default: {
    readdirSync: jest.fn(),
    statSync: jest.fn(),
    unlinkSync: jest.fn(),
    mkdirSync: jest.fn(),
    createWriteStream: jest.fn(() => ({ write: mockLogWrite, on: jest.fn() })),
    existsSync: jest.fn(),
    readFileSync: jest.fn(),
    rmSync: jest.fn(),
    writeFileSync: jest.fn(),
    renameSync: jest.fn(),
  },
}));

// Covered by cookies.test.ts; here every run gets the stored path itself.
jest.mock("../../../server/cookies.js", () => ({
  ...jest.requireActual("../../../server/cookies.js"),
  withCookiesCopy: (args: string[], run: (args: string[]) => Promise<string>) => run(args),
}));

// Covered by connection.test.ts; here the site can always be reached unless a test says otherwise.
jest.mock("../../../server/mediaFile.js", () => ({ readResolution: jest.fn().mockResolvedValue(1080), splitByChapters: jest.fn(), convertToGif: jest.fn(), finishRecording: jest.fn(), evenOutLoudness: jest.fn() }));
jest.mock("../../../server/connection.js", () => ({ whenOnline: jest.fn((_url: string, attempt: () => unknown) => attempt()) }));

import { spawn } from "node:child_process";
import fs from "node:fs";
import { whenOnline } from "../../../server/connection.js";
import { DownloadPausedError } from "../../../server/downloadQueue.js";
import { COOKIES_FILE } from "../../../server/cookies.js";
import * as environment from "../../../server/environment.js";
import { clearInfoCache } from "../../../server/infoCache.js";
import { createJob, getRecording, noteRecording, removeJob } from "../../../server/jobStore.js";
import { convertToGif, evenOutLoudness, finishRecording, splitByChapters } from "../../../server/mediaFile.js";
import { endRecording } from "../../../server/recordings.js";
import type { ProgressUpdate } from "../../../server/progress.js";
import { STANDARD_OPTIONS, type DownloadOptions } from "../../../server/platforms/Platform.js";
import { OtherSite } from "../../../server/platforms/OtherSite.js";
import { TikTok } from "../../../server/platforms/TikTok.js";

/**
 * BasePlatform's behavior is generic across every non-playlist platform — exercised here through
 * TikTok (a plain BasePlatform subclass with no overrides) to prove that it really is generic and
 * not accidentally YouTube-specific.
 */
function tiktok(url = "https://www.tiktok.com/@someuser/video/123") {
  return new TikTok(url);
}

/** A minimal fake ChildProcess: stdout/stderr are EventEmitters, plus its own "error"/"close" events. */
function createFakeChild() {
  const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter; stderr: EventEmitter };
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  return child;
}

/** Queues the next spawn() call to return this fake child. */
function mockNextSpawn(child: ReturnType<typeof createFakeChild>) {
  jest.mocked(spawn).mockReturnValueOnce(child as never);
}

/** Runs a fake child to completion: emits stdout, then closes with the given exit code. */
async function resolveSpawn(child: ReturnType<typeof createFakeChild>, stdout: string, code = 0) {
  if (stdout) child.stdout.emit("data", Buffer.from(stdout));
  child.emit("close", code);
  // Enough turns for the caller to get past the lookup's time limit wrapper and start the next step.
  for (let turn = 0; turn < 10; turn++) await Promise.resolve();
}

/** Joins every line appended to the download log across all DownloadLogger calls made in a test. */
function allLoggedContent(): string {
  return mockLogWrite.mock.calls.map(([content]) => content as string).join("");
}

beforeEach(() => {
  clearInfoCache();
  jest.mocked(fs.existsSync).mockReturnValue(true);
  jest.mocked(fs.readdirSync).mockReturnValue([] as never);
  jest.mocked(fs.statSync).mockReturnValue({ size: 1024 * 1024, mtimeMs: 0 } as never);
});

afterEach(() => {
  jest.clearAllMocks();
});

describe("checkAvailability", () => {
  it("does not throw for a plain https URL", () => {
    expect(() => tiktok("https://www.tiktok.com/@u/video/1").checkAvailability()).not.toThrow();
  });

  it("throws for a non-http(s) protocol", () => {
    expect(() => tiktok("ftp://www.tiktok.com/@u/video/1").checkAvailability()).toThrow("Unsupported URL scheme: ftp:");
  });
});

describe("a site that is only tried", () => {
  it("keeps the extractor for unknown pages switched off", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const promise = new OtherSite("https://example.com/x").fetchInfo();
    await resolveSpawn(child, JSON.stringify({ title: "T" }));
    await promise;
    expect(jest.mocked(spawn).mock.calls.at(-1)![1].join(" ")).toContain("--use-extractors all,-generic");
  });
});

describe("fetchInfo", () => {
  it("returns metadata straight through when every field is present", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const promise = tiktok().fetchInfo();
    await resolveSpawn(
      child,
      JSON.stringify({
        title: "T",
        duration: 42,
        thumbnail: "thumb.jpg",
        uploader: "U",
        upload_date: "20260115",
        id: "abc",
      })
    );
    await expect(promise).resolves.toEqual({
      title: "T",
      duration: 42,
      thumbnail: "thumb.jpg",
      uploader: "U",
      uploadDate: "20260115",
      videoId: "abc",
      chapterCount: 0,
      subtitles: [],
      automaticCaptions: [],
      language: null,
      isLive: false,
    });
  });

  it("applies every fallback when fields are missing", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const promise = tiktok().fetchInfo();
    await resolveSpawn(child, JSON.stringify({}));
    await expect(promise).resolves.toEqual({
      title: "Unknown title",
      duration: 0,
      thumbnail: null,
      uploader: null,
      uploadDate: null,
      videoId: null,
      chapterCount: 0,
      subtitles: [],
      automaticCaptions: [],
      language: null,
      isLive: false,
    });
  });

  it("falls back to the caption when yt-dlp's title is a low-quality Instagram placeholder", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const promise = tiktok().fetchInfo();
    await resolveSpawn(
      child,
      JSON.stringify({ title: "Video by dubisthalle", description: "My trip to the mountains", uploader: "dubisthalle" })
    );
    const info = await promise;
    expect(info.title).toBe("My trip to the mountains");
  });
});

describe("download / parseProgressLine / buildFormatArgs (via download)", () => {
  function progressUpdates(calls: ProgressUpdate[][]): ProgressUpdate[] {
    return calls.map(([update]) => update);
  }

  it("runs the full audio happy path: correct args, progress sequence, result, and log write", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);

    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "320", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "My Song" }));

    // Feed a download-progress line, then extraction, in two chunks to exercise line buffering.
    downloadChild.stdout.emit("data", Buffer.from("[download]  50.0% of ~10.00MiB at 1.00MiB/s ETA 00:05\n[ExtractAu"));
    downloadChild.stdout.emit("data", Buffer.from("dio] destination\n"));
    downloadChild.emit("close", 0);

    const result = await promise;
    expect(result).toEqual({
      id: expect.any(String),
      title: "My Song",
      ext: "mp3",
      uploader: null,
      uploadDate: null,
      resolution: null,
    });

    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    expect(updates[0]).toMatchObject({ stage: "fetching_info" });
    expect(updates[1]).toMatchObject({ stage: "downloading", progress: 0 });
    expect(updates[2]).toMatchObject({ stage: "downloading", progress: 50 });
    expect(updates[3]).toMatchObject({ stage: "converting", messageKey: "job.convertingAudio" });

    const downloadArgs = jest.mocked(spawn).mock.calls[1][1] as string[];
    expect(downloadArgs).toEqual(
      expect.arrayContaining(["-f", "bestaudio/best", "-x", "--audio-format", "mp3", "--audio-quality", "320K"])
    );
    expect(fs.createWriteStream).toHaveBeenCalled();
  });

  it("includes the --cookies flag in both info and download args when a cookies file is stored", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);

    const promise = tiktok().download("audio", "320", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.emit("close", 0);
    await promise;

    const infoArgs = jest.mocked(spawn).mock.calls[0][1] as string[];
    const downloadArgs = jest.mocked(spawn).mock.calls[1][1] as string[];
    expect(infoArgs).toEqual(expect.arrayContaining(["--cookies", COOKIES_FILE]));
    expect(downloadArgs).toEqual(expect.arrayContaining(["--cookies", COOKIES_FILE]));
  });

  it("runs the video happy path with a height filter and the video converting message", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);

    const onProgress = jest.fn();
    const promise = tiktok().download("video", "720", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "My Video" }));
    downloadChild.stdout.emit("data", Buffer.from("[ffmpeg] merging\n"));
    downloadChild.stdout.emit("data", Buffer.from("[Merger] merged\n"));
    downloadChild.emit("close", 0);

    const result = await promise;
    expect(result.ext).toBe("mp4");

    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    expect(updates.at(-2)).toMatchObject({ stage: "converting", messageKey: "job.convertingVideo" });
    expect(updates.at(-1)).toMatchObject({ stage: "converting", messageKey: "job.merging" });

    const downloadArgs = jest.mocked(spawn).mock.calls[1][1] as string[];
    expect(downloadArgs).toEqual(expect.arrayContaining(["-f", "bestvideo*+bestaudio/best", "-S", "res:720"]));
  });

  it("leaves the order to yt-dlp for video quality 'best'", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const promise = tiktok().download("video", "best", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.emit("close", 0);
    await promise;
    const downloadArgs = jest.mocked(spawn).mock.calls[1][1] as string[];
    expect(downloadArgs).toEqual(expect.arrayContaining(["-f", "bestvideo*+bestaudio/best"]));
    expect(downloadArgs).not.toContain("-S");
  });

  it("ignores a line that matches none of the progress patterns", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "128", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    onProgress.mockClear();
    downloadChild.stdout.emit("data", Buffer.from("some unrelated yt-dlp line\n"));
    downloadChild.emit("close", 0);
    await promise;
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("parses speed/eta 'Unknown' sentinels and unparseable size as undefined, and handles K/G units", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "128", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.stdout.emit(
      "data",
      Buffer.from("[download]  10.0% of ~2.00GiB at Unknown speed ETA Unknown\n")
    );
    downloadChild.emit("close", 0);
    await promise;
    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    const progressUpdate = updates.find((u) => u.stage === "downloading" && u.progress === 10)!;
    expect(progressUpdate.speedMBs).toBeUndefined();
    expect(progressUpdate.eta).toBeUndefined();
    expect(progressUpdate.totalMB).toBeCloseTo(2048);
  });

  it("leaves totalMB/downloadedMB undefined when the size portion doesn't parse as a byte size", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "128", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.stdout.emit("data", Buffer.from("[download]  20.0% of ~10.00Xyz\n"));
    downloadChild.emit("close", 0);
    await promise;
    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    const update = updates.find((u) => u.stage === "downloading" && u.progress === 20)!;
    expect(update.totalMB).toBeUndefined();
    expect(update.downloadedMB).toBeUndefined();
  });

  it("leaves eta undefined when the ETA portion is absent entirely (not just 'Unknown')", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "128", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.stdout.emit("data", Buffer.from("[download]  75.0% of ~5.00MiB at 2.00MiB/s\n"));
    downloadChild.emit("close", 0);
    await promise;
    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    const update = updates.find((u) => u.stage === "downloading" && u.progress === 75)!;
    expect(update.eta).toBeUndefined();
  });

  it("converts a KiB total size down to MB (parseSizeToMB's K-unit branch)", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "128", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.stdout.emit("data", Buffer.from("[download]  5.0% of ~1024.00KiB\n"));
    downloadChild.emit("close", 0);
    await promise;
    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    const update = updates.find((u) => u.stage === "downloading" && u.progress === 5)!;
    expect(update.totalMB).toBeCloseTo(1);
  });

  it("treats a bare-byte size (no K/M/G unit letter) as the unitless multiplier-1 case", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "128", onProgress);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.stdout.emit("data", Buffer.from("[download]  1.0% of ~500B\n"));
    downloadChild.emit("close", 0);
    await promise;
    const updates = progressUpdates(onProgress.mock.calls as ProgressUpdate[][]);
    const update = updates.find((u) => u.stage === "downloading" && u.progress === 1)!;
    expect(update.totalMB).toBeCloseTo(500);
  });

  describe("retry on transient failure", () => {
    it("retries once and succeeds on the second attempt, emitting a retry progress message", async () => {
      jest.useFakeTimers();
      try {
        const infoChild = createFakeChild();
        const downloadChild1 = createFakeChild();
        const downloadChild2 = createFakeChild();
        mockNextSpawn(infoChild);
        mockNextSpawn(downloadChild1);
        mockNextSpawn(downloadChild2);

        const onProgress = jest.fn();
        const promise = tiktok().download("audio", "320", onProgress);
        await resolveSpawn(infoChild, JSON.stringify({ title: "My Song" }));

        downloadChild1.stderr.emit("data", Buffer.from("HTTP Error 403: Forbidden"));
        downloadChild1.emit("close", 1);
        await Promise.resolve();
        await jest.advanceTimersByTimeAsync(2000);

        await resolveSpawn(downloadChild2, "");
        const result = await promise;

        expect(result.title).toBe("My Song");
        expect(onProgress).toHaveBeenCalledWith(
          expect.objectContaining({
            stage: "downloading",
            messageKey: "job.retrying",
            messageParams: { attempt: 2, maxAttempts: 3 },
            progress: null,
          })
        );
        expect(spawn).toHaveBeenCalledTimes(3);
      } finally {
        jest.useRealTimers();
      }
    });

    it("exhausts all attempts on repeated transient failures and rejects with the last error", async () => {
      jest.useFakeTimers();
      try {
        const infoChild = createFakeChild();
        const downloadChildren = [createFakeChild(), createFakeChild(), createFakeChild()];
        mockNextSpawn(infoChild);
        downloadChildren.forEach(mockNextSpawn);

        const promise = tiktok().download("audio", "320", jest.fn());
        await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));

        for (const [index, child] of downloadChildren.entries()) {
          child.stderr.emit("data", Buffer.from("HTTP Error 403: Forbidden"));
          child.emit("close", 1);
          if (index < downloadChildren.length - 1) {
            await Promise.resolve();
            await jest.advanceTimersByTimeAsync(2000);
          }
        }

        await expect(promise).rejects.toThrow("HTTP Error 403: Forbidden");
        expect(spawn).toHaveBeenCalledTimes(1 + downloadChildren.length);
        const written = allLoggedContent();
        expect(written).toContain("attempt 1/3 failed");
        expect(written).toContain("attempt 2/3 failed");
        expect(written).toContain("FAILED after");
        expect(written).toContain("HTTP Error 403: Forbidden");
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it("logs a known yt-dlp version and ffmpeg availability when present", async () => {
    jest.spyOn(environment, "getYtDlpVersion").mockReturnValue("2026.01.01");
    jest.spyOn(environment, "isFfmpegAvailable").mockReturnValue(true);
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const promise = tiktok().download("audio", "128", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.emit("close", 0);
    await promise;
    expect(allLoggedContent()).toContain("yt-dlp=2026.01.01 ffmpeg=available");
    jest.restoreAllMocks();
  });

  it("logs the result as unknown size when the finished file doesn't exist on disk", async () => {
    jest.mocked(fs.existsSync).mockReturnValue(false);
    jest.mocked(fs.statSync).mockImplementation(() => {
      throw new Error("ENOENT");
    });
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const promise = tiktok().download("audio", "128", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.emit("close", 0);
    await promise;
    expect(allLoggedContent()).toContain("size=unknown");
  });

  it("logs the result as unknown size when statting the finished file throws", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    jest.mocked(fs.statSync).mockImplementation(() => {
      throw new Error("EPERM");
    });
    const promise = tiktok().download("audio", "128", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.emit("close", 0);
    await promise;
    expect(allLoggedContent()).toContain("size=unknown");
  });

  it("evicts the oldest log files beyond MAX_LOG_FILES", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const files = Array.from({ length: 12 }, (_, i) => `old-${i}.log`);
    jest.mocked(fs.readdirSync).mockReturnValue(files as never);
    jest.mocked(fs.statSync).mockImplementation(
      (p) => ({ mtimeMs: Number(String(p).match(/old-(\d+)/)?.[1] ?? 0) }) as never
    );
    const promise = tiktok().download("audio", "128", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    downloadChild.emit("close", 0);
    await promise;
    // 10 kept (MAX_LOG_FILES), 2 oldest (lowest mtime = old-0, old-1) evicted.
    expect(fs.unlinkSync).toHaveBeenCalledTimes(2);
  });
});

describe("metadata reuse", () => {
  async function lookUpPreview(): Promise<void> {
    const infoChild = createFakeChild();
    mockNextSpawn(infoChild);
    const preview = tiktok().lookUpInfo();
    await resolveSpawn(infoChild, JSON.stringify({ title: "Previewed" }));
    await preview;
  }

  it("downloads without looking the metadata up again after the preview", async () => {
    await lookUpPreview();
    const downloadChild = createFakeChild();
    mockNextSpawn(downloadChild);

    const promise = tiktok().download("audio", "320", jest.fn());
    // The download only spawns once the cached lookup has been delivered.
    await new Promise(setImmediate);
    await resolveSpawn(downloadChild, "");

    await expect(promise).resolves.toMatchObject({ title: "Previewed" });
    expect(spawn).toHaveBeenCalledTimes(2);
    expect(allLoggedContent().match(/--dump-json/g)).toBeNull();
    expect(allLoggedContent()).toContain("metadata reused from an earlier lookup");
  });

  it("logs the info command when the download looks the metadata up itself", async () => {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);

    const promise = tiktok().download("audio", "320", jest.fn());
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    await resolveSpawn(downloadChild, "");
    await promise;

    expect(allLoggedContent()).toContain("--dump-json");
    expect(allLoggedContent()).not.toContain("metadata reused");
  });
});

describe("download cancellation and cleanup", () => {
  /** Lets readdirSync report this job's files, so the cleanup has something to remove. */
  function filesOfJob(): void {
    jest.mocked(fs.readdirSync).mockImplementation((() => {
      const id = String(jest.mocked(fs.createWriteStream).mock.calls[0][0]).match(/([0-9a-f-]{36})\.log$/)![1];
      return [`${id}.mp3.part`, "unrelated.mp3"];
    }) as never);
  }

  function createKillableChild() {
    return Object.assign(createFakeChild(), { kill: jest.fn() });
  }

  it("does not start anything when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(tiktok().download("audio", "320", jest.fn(), controller.signal)).rejects.toThrow(/abort/i);
    expect(spawn).not.toHaveBeenCalled();
  });

  it("stops before downloading when aborted during the info lookup", async () => {
    const infoChild = createKillableChild();
    mockNextSpawn(infoChild);
    const controller = new AbortController();
    const promise = tiktok().download("audio", "320", jest.fn(), controller.signal);

    controller.abort();
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));

    await expect(promise).rejects.toThrow(/abort/i);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(infoChild.kill).not.toHaveBeenCalled();
  });

  // Stopping differs per OS, so both ways are pinned here whatever machine runs the tests.
  const realPlatform = process.platform;
  const setPlatform = (platform: NodeJS.Platform) =>
    Object.defineProperty(process, "platform", { value: platform, configurable: true });
  afterEach(() => setPlatform(realPlatform));

  it.each(["linux", "win32"] as const)("stops the running download on %s, never retries it and removes its partial files", async (platform) => {
    setPlatform(platform);
    const infoChild = createKillableChild();
    const downloadChild = Object.assign(createKillableChild(), { pid: 4711 });
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    if (platform === "win32") mockNextSpawn(createKillableChild()); // taskkill
    const controller = new AbortController();
    const promise = tiktok().download("audio", "320", jest.fn(), controller.signal);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    filesOfJob();

    controller.abort();
    downloadChild.emit("close", 1);

    await expect(promise).rejects.toThrow(/abort/i);
    if (platform === "win32") {
      expect(spawn).toHaveBeenCalledTimes(3);
      expect(spawn).toHaveBeenLastCalledWith("taskkill", ["/pid", "4711", "/T", "/F"], { windowsHide: true });
      expect(downloadChild.kill).not.toHaveBeenCalled();
    } else {
      expect(spawn).toHaveBeenCalledTimes(2);
      expect(downloadChild.kill).toHaveBeenCalledWith("SIGINT");
    }
    expect(fs.unlinkSync).toHaveBeenCalledTimes(1);
    expect(jest.mocked(fs.unlinkSync).mock.calls[0][0]).toMatch(/\.mp3\.part$/);
  });

  it("starts no further attempt when aborted while waiting to retry", async () => {
    jest.useFakeTimers();
    try {
      const infoChild = createKillableChild();
      const downloadChild = createKillableChild();
      mockNextSpawn(infoChild);
      mockNextSpawn(downloadChild);
      const controller = new AbortController();
      const onProgress = jest.fn();
      const promise = tiktok().download("audio", "320", onProgress, controller.signal);
      const assertion = expect(promise).rejects.toThrow(/abort/i);
      await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
      downloadChild.emit("close", 1);
      await Promise.resolve();

      controller.abort();
      await jest.advanceTimersByTimeAsync(2000);

      await assertion;
      expect(spawn).toHaveBeenCalledTimes(2);
      expect(onProgress).not.toHaveBeenCalledWith(expect.objectContaining({ messageKey: "job.retrying" }));
    } finally {
      jest.useRealTimers();
    }
  });

  it("kills the process directly when taskkill cannot be started", async () => {
    setPlatform("win32");
    const infoChild = createKillableChild();
    const downloadChild = createKillableChild();
    const taskkill = createKillableChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    mockNextSpawn(taskkill);
    const controller = new AbortController();
    const promise = tiktok().download("audio", "320", jest.fn(), controller.signal);
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    filesOfJob();

    controller.abort();
    taskkill.emit("error", new Error("ENOENT"));
    downloadChild.emit("close", 1);

    await expect(promise).rejects.toThrow(/abort/i);
    expect(downloadChild.kill).toHaveBeenCalled();
  });

  it("keeps the files of a paused download and goes on with the same name", async () => {
    const downloadChildren = [createKillableChild(), createKillableChild()];
    const infoChild = createKillableChild();
    mockNextSpawn(infoChild);
    downloadChildren.forEach(mockNextSpawn);
    setPlatform("linux");
    const controller = new AbortController();
    const paused = tiktok().download("audio", "320", jest.fn(), controller.signal, "job-1");
    await resolveSpawn(infoChild, JSON.stringify({ title: "T" }));
    controller.abort(new DownloadPausedError());
    downloadChildren[0].emit("close", 1);
    await expect(paused).rejects.toBeInstanceOf(DownloadPausedError);
    expect(fs.unlinkSync).not.toHaveBeenCalled();

    const onProgress = jest.fn();
    const resumed = tiktok().download("audio", "320", onProgress, undefined, "job-1");
    await resolveSpawn(createFakeChild(), "");
    downloadChildren[1].stdout.emit("data", Buffer.from("[download] Unable to resume\n[download]   1.0% of 10.00MiB at 1.00MiB/s ETA 00:10\n"));
    await resolveSpawn(downloadChildren[1], "");

    await expect(resumed).resolves.toEqual({ id: "job-1", title: "T", ext: "mp3", uploader: null, uploadDate: null, resolution: null });
    expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ progress: 1, hasStartedOver: true }));
  });

  it("says that it waits for the connection", async () => {
    jest.mocked(whenOnline).mockImplementationOnce(async (_url, attempt, onWaiting) => {
      onWaiting();
      return attempt();
    });
    const infoChild = createFakeChild();
    mockNextSpawn(infoChild);
    const onProgress = jest.fn();
    const promise = tiktok().download("audio", "320", onProgress);
    await resolveSpawn(infoChild, "", 1);

    await expect(promise).rejects.toThrow();
    expect(onProgress).toHaveBeenLastCalledWith({ stage: "waiting", messageKey: "job.waiting", progress: null });
  });

  it("removes the partial files of a download that failed for good", async () => {
    const infoChild = createFakeChild();
    mockNextSpawn(infoChild);
    const promise = tiktok().download("audio", "320", jest.fn());
    filesOfJob();
    await resolveSpawn(infoChild, "", 1);

    await expect(promise).rejects.toThrow();
    expect(fs.unlinkSync).toHaveBeenCalledTimes(1);
  });
});

describe("audio codecs", () => {
  it.each([
    ["320", "mp3", "320K"],
    ["m4a", "m4a", "0"],
    ["opus", "opus", "0"],
    ["flac", "flac", "0"],
  ])("turns quality %s into %s", (quality, codec, audioQuality) => {
    const args = new (require("../../../server/platforms/Vimeo.js").Vimeo)("u").buildFormatArgs("audio", quality);
    expect(args[args.indexOf("--audio-format") + 1]).toBe(codec);
    expect(args[args.indexOf("--audio-quality") + 1]).toBe(audioQuality);
  });
});

describe("live streams", () => {
  const PART = "job-1.mp4.part";

  /** Begins a recording; `files` is what is in the folder when yt-dlp ends, `hasFile` whether it finished its file, `hadFile` whether it was there before. */
  async function startRecording({ files = [], hasFile = false, hadFile = false }: { files?: string[]; hasFile?: boolean; hadFile?: boolean }) {
    const infoChild = createFakeChild();
    const child = Object.assign(createFakeChild(), { kill: jest.fn(), pid: 1 });
    mockNextSpawn(infoChild);
    mockNextSpawn(child);
    const onProgress = jest.fn();
    const controller = new AbortController();
    const result = tiktok().download("video", "best", onProgress, controller.signal, "job-1", STANDARD_OPTIONS);
    result.catch(() => {});
    let isFinished = hadFile;
    child.on("close", () => (isFinished ||= hasFile));
    jest.mocked(fs.existsSync).mockImplementation((target) => isFinished || !String(target).endsWith(".mp4"));
    await resolveSpawn(infoChild, JSON.stringify({ title: "T", is_live: true }));
    jest.mocked(fs.readdirSync).mockReturnValue(files as never);
    return { result, child, controller, last: () => onProgress.mock.lastCall![0] };
  }

  it("records until it is ended and keeps the file", async () => {
    const { result, child, last } = await startRecording({ hasFile: true });
    expect(last()).toEqual({ stage: "downloading", messageKey: "job.recording", progress: null, recordingSince: expect.any(Number) });

    child.stdout.emit("data", Buffer.from("[download] Destination: x\n"));
    expect(endRecording("job-1")).toBe(true);
    expect(last()).toEqual({ stage: "converting", messageKey: "job.finishingRecording", progress: null });
    child.emit("close", 1);

    await expect(result).resolves.toMatchObject({ id: "job-1", ext: "mp4" });
    expect(finishRecording).not.toHaveBeenCalled();
    expect(endRecording("job-1")).toBe(false);
  });

  it("makes the file of what is there when the stream breaks off, without a second attempt", async () => {
    const { result, child } = await startRecording({ files: [PART] });
    child.emit("close", 1);
    await expect(result).resolves.toMatchObject({ id: "job-1" });
    expect(finishRecording).toHaveBeenCalledWith([expect.stringContaining(PART)], expect.stringContaining("job-1.mp4"), "best");
    expect(spawn).toHaveBeenCalledTimes(2);
  });

  it("makes the file of both when picture and sound are recorded apart", async () => {
    const { result, child } = await startRecording({ files: ["job-1.f299.mp4.part", "job-1.f140.mp4.part"] });
    child.emit("close", 1);
    await expect(result).resolves.toMatchObject({ id: "job-1" });
    expect(finishRecording).toHaveBeenCalledWith(
      [expect.stringContaining("job-1.f140.mp4.part"), expect.stringContaining("job-1.f299.mp4.part")],
      expect.stringContaining("job-1.mp4"),
      "best"
    );
  });

  it.each([[{ files: [PART] }, 1], [{ files: [], hadFile: true }, 0]])("keeps a recording from before a restart instead of beginning again over it: %j", async (found, finished) => {
    jest.mocked(fs.readdirSync).mockReturnValue(found.files as never);
    const { result } = await startRecording(found);
    await expect(result).resolves.toMatchObject({ id: "job-1" });
    expect(finishRecording).toHaveBeenCalledTimes(finished);
    expect(spawn).toHaveBeenCalledTimes(1);
    // The second process was never asked for.
    jest.mocked(spawn).mockReset();
  });

  describe("after a restart of the server", () => {
    const NOTED = { title: "Noted", uploader: "U", uploadDate: "20260101" };

    beforeEach(() => createJob("job-1"));
    afterEach(() => void removeJob("job-1"));

    it("notes down at once that it is recording, and what the file is to be finished with", async () => {
      const { child } = await startRecording({ files: [PART] });
      expect(getRecording("job-1")).toEqual({ title: "T", uploader: null, uploadDate: null });
      expect(fs.writeFileSync).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('"recording"'), "utf-8");
      child.emit("close", 1);
    });

    it("finishes what is there without asking for the video, whose stream may be over", async () => {
      noteRecording("job-1", NOTED);
      jest.mocked(fs.readdirSync).mockReturnValue([PART] as never);
      jest.mocked(fs.existsSync).mockImplementation((target) => !String(target).endsWith(".mp4"));

      const result = await tiktok().download("video", "best", jest.fn(), undefined, "job-1", STANDARD_OPTIONS);

      expect(result).toMatchObject(NOTED);
      expect(finishRecording).toHaveBeenCalledWith([expect.stringContaining(PART)], expect.stringContaining("job-1.mp4"), "best");
      expect(spawn).not.toHaveBeenCalled();
    });

    it("takes the normal course if nothing was recorded, and forgets the note", async () => {
      noteRecording("job-1", NOTED);
      const infoChild = createFakeChild();
      const downloadChild = createFakeChild();
      mockNextSpawn(infoChild);
      mockNextSpawn(downloadChild);
      jest.mocked(fs.existsSync).mockReturnValue(false);

      const result = tiktok().download("video", "best", jest.fn(), undefined, "job-1", STANDARD_OPTIONS);
      await resolveSpawn(infoChild, JSON.stringify({ title: "Video" }));
      await resolveSpawn(downloadChild, "");

      await expect(result).resolves.toMatchObject({ title: "Video" });
      expect(getRecording("job-1")).toBeUndefined();
    });
  });

  it("fails if nothing was recorded", async () => {
    const { result, child } = await startRecording({});
    child.emit("close", 1);
    await expect(result).rejects.toThrow();

    clearInfoCache();
    const ended = await startRecording({});
    endRecording("job-1");
    ended.child.emit("close", 1);
    await expect(ended.result).rejects.toThrow("Nothing was recorded.");
  });

  it("keeps nothing of a recording that is cancelled", async () => {
    const { result, child, controller } = await startRecording({ files: [PART] });
    controller.abort();
    child.emit("close", 1);
    await expect(result).rejects.toThrow();
    expect(finishRecording).not.toHaveBeenCalled();
  });
});

describe("options of a download", () => {
  async function runDownload(quality: string, options: DownloadOptions, stderr = "", format: "video" | "audio" = "video", ffmpegLines = "") {
    const infoChild = createFakeChild();
    const downloadChild = createFakeChild();
    mockNextSpawn(infoChild);
    mockNextSpawn(downloadChild);
    const onProgress = jest.fn();
    const result = tiktok().download(format, quality, onProgress, undefined, "job-1", options);
    result.catch(() => {});
    await resolveSpawn(infoChild, JSON.stringify({ title: "T", uploader: "Band", upload_date: "20261224", formats: [{ ext: "mp4", vcodec: "avc1", url: "secret" }] }));
    downloadChild.stdout.emit("data", Buffer.from("[VideoConvertor] Converting video from webm to mp4\n[ModifyChapters] Removing chapters from x.mp4\n"));
    if (ffmpegLines) downloadChild.stderr.emit("data", Buffer.from(ffmpegLines));
    if (stderr) downloadChild.stderr.emit("data", Buffer.from(stderr));
    downloadChild.emit("close", stderr ? 1 : 0);
    return { result, updates: () => onProgress.mock.calls.map(([update]) => update), keys: () => onProgress.mock.calls.map(([update]) => update.messageKey), args: () => jest.mocked(spawn).mock.calls[1][1] as string[] };
  }
  const SPONSORBLOCK_FAILURE = "WARNING: x\nERROR: Preprocessing: Unable to communicate with SponsorBlock API: timed out";

  it("asks for H.264 and AAC and converts the rest when a video has to play everywhere", async () => {
    const { result, keys, args } = await runDownload("best", { playsEverywhere: true, skipSegments: ["sponsor"] });
    await expect(result).resolves.toEqual({ id: "job-1", title: "T", ext: "mp4", uploader: "Band", uploadDate: "20261224", resolution: 1080 });
    expect(args()[1]).toMatch(/^bestvideo\*\[vcodec~='\^\(avc\|h264\)'\]\+bestaudio/);
    expect(args()).toEqual(expect.arrayContaining(["--recode-video", "mp4"]));
    expect(args()).not.toContain("--merge-output-format");
    // Only YouTube has segments to cut out.
    expect(args()).not.toContain("--sponsorblock-remove");
    expect(keys()).toEqual(expect.arrayContaining(["job.convertingVideo", "job.removingSegments"]));
  });

  it("keeps the finished file although SponsorBlock did not answer", async () => {
    const { result } = await runDownload("best", STANDARD_OPTIONS, SPONSORBLOCK_FAILURE);
    await expect(result).resolves.toMatchObject({ id: "job-1" });
    expect(allLoggedContent()).toContain("SponsorBlock did not answer");
  });

  it("fails if anything else went wrong too", async () => {
    const { result } = await runDownload("best", STANDARD_OPTIONS, `${SPONSORBLOCK_FAILURE}\nERROR: Video unavailable`);
    await expect(result).rejects.toThrow("Video unavailable");
  });

  describe("splitting by chapters", () => {
    const options = { ...STANDARD_OPTIONS, splitChapters: true };
    const chapters = [1, 2].map((number) => ({ title: `Track ${number}`, start_time: number, end_time: number + 1 }));

    it("has yt-dlp note down the chapters and hands on the tracks instead of the one file", async () => {
      // Two lines after a second attempt.
      jest.mocked(fs.readFileSync).mockReturnValue(`null\n${JSON.stringify(chapters)}\n`);
      jest.mocked(splitByChapters).mockResolvedValueOnce([{ id: "t1", title: "Track 1", duration: 1 }]);
      const { result, keys, args } = await runDownload("best", options);
      await expect(result).resolves.toMatchObject({ id: "job-1", tracks: [{ id: "t1" }] });
      expect(args().join(" ")).toMatch(/--print-to-file after_move:%\(chapters\)j \S+job-1\.chapters\.json/);
      expect(splitByChapters).toHaveBeenCalledWith(expect.stringContaining("job-1.mp4"), chapters, "T", undefined);
      expect(keys()).toContain("job.splitting");
    });

    it.each(["NA", "null", JSON.stringify(chapters.slice(1))])("keeps the one file if the chapters are %s", async (noted) => {
      jest.mocked(fs.readFileSync).mockReturnValue(noted);
      const { result } = await runDownload("best", options);
      expect((await result).tracks).toBeUndefined();
      expect(splitByChapters).not.toHaveBeenCalled();
      expect(fs.rmSync).toHaveBeenCalledWith(expect.stringContaining("job-1.chapters.json"), { force: true });
    });

    it("counts the chapters in a lookup", async () => {
      const child = createFakeChild();
      mockNextSpawn(child);
      const info = tiktok().fetchInfo();
      await resolveSpawn(child, JSON.stringify({ title: "T", chapters }));
      expect((await info).chapterCount).toBe(2);
    });
  });

  describe("clips, subtitles and loudness", () => {
    it("loads only a part, and shows how far ffmpeg is in it", async () => {
      const lines = "frame= 1 time=00:00:14.75 bitrate=1\rframe= 2 time=01:02:03.00 bitrate=1\rother\n";
      const { result, args, updates } = await runDownload("best", { ...STANDARD_OPTIONS, clip: { start: 10.5, end: 40 } }, "", "video", lines);
      await result;
      expect(args().join(" ")).toContain("--download-sections *10.5-40 --no-embed-chapters");
      expect(updates().map(({ progress }) => progress)).toEqual(expect.arrayContaining([50, 100]));
    });

    it.each([["video", true], ["audio", false]] as const)("puts subtitles into a %s: %s", async (format, isEmbedded) => {
      const { result, args } = await runDownload(format === "video" ? "best" : "320", { ...STANDARD_OPTIONS, subtitleLanguage: "de" }, "", format);
      await result;
      expect(args().includes("--embed-subs")).toBe(isEmbedded);
      if (isEmbedded) expect(args().join(" ")).toContain("--sub-langs de --sub-format srt/best --embed-subs --compat-options no-keep-subs --ignore-errors");
    });

    it("evens out the loudness of audio only, and keeps the file if that fails", async () => {
      const options = { ...STANDARD_OPTIONS, evenLoudness: true };
      jest.mocked(evenOutLoudness).mockResolvedValueOnce(3).mockRejectedValueOnce(new Error("no filter"));
      for (const format of ["audio", "audio", "video"] as const) {
        clearInfoCache();
        const { result } = await runDownload(format === "audio" ? "320" : "best", options, "", format);
        await expect(result).resolves.toMatchObject({ id: "job-1" });
      }
      expect(jest.mocked(evenOutLoudness).mock.calls).toEqual([1, 2].map(() => [expect.stringContaining("job-1.mp3"), "320"]));
    });

    it("makes a GIF of the loaded video", async () => {
      const { result, keys } = await runDownload("480", { ...STANDARD_OPTIONS, clip: { start: 0, end: 5 }, asGif: true });
      await expect(result).resolves.toMatchObject({ ext: "gif" });
      expect(convertToGif).toHaveBeenCalledWith(expect.stringContaining("job-1.mp4"), expect.stringContaining("job-1.gif"));
      expect(keys()).toContain("job.makingGif");
    });

    it("loads subtitles on their own", async () => {
      const fetchSubtitles = async () => {
        const child = createFakeChild();
        mockNextSpawn(child);
        const subtitles = tiktok().fetchSubtitles("de");
        await resolveSpawn(child, "");
        return subtitles;
      };
      jest.mocked(fs.existsSync).mockReturnValue(true);
      jest.mocked(fs.readFileSync).mockReturnValue("1\nHallo");
      await expect(fetchSubtitles()).resolves.toBe("1\nHallo");
      expect(jest.mocked(spawn).mock.calls.at(-1)![1].join(" ")).toMatch(/--skip-download .*--sub-langs de .*--convert-subs srt/);
      jest.mocked(fs.existsSync).mockReturnValue(false);
      await expect(fetchSubtitles()).resolves.toBeNull();
    });

    it("names the languages of a lookup", async () => {
      const child = createFakeChild();
      mockNextSpawn(child);
      const info = tiktok().fetchInfo();
      await resolveSpawn(child, JSON.stringify({ title: "T", subtitles: { de: [] }, automatic_captions: { "en-orig": [] }, language: "en" }));
      expect(await info).toMatchObject({ subtitles: ["de"], automaticCaptions: ["en-orig"], language: "en" });
    });
  });

  it("passes on what the source offers, without the addresses", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const info = tiktok().fetchInfo();
    await resolveSpawn(child, JSON.stringify({ title: "T", formats: [{ ext: "mp4", vcodec: "avc1", height: 720, url: "secret" }] }));
    expect((await info).formats).toEqual([{ ext: "mp4", vcodec: "avc1", height: 720 }]);
  });

  it("prefers a stream that already has the wanted codec", () => {
    expect(tiktok().buildFormatArgs("audio", "m4a")[1]).toBe("bestaudio[acodec~='^(mp4a|aac)']/bestaudio/best");
    expect(tiktok().buildFormatArgs("audio", "opus")[1]).toBe("bestaudio[acodec=opus]/bestaudio/best");
    expect(tiktok().buildFormatArgs("audio", "flac")[1]).toBe("bestaudio/best");
  });

  it("prefers sound in the chosen language and falls back to any", () => {
    const formatOf = (format: "audio" | "video", playsEverywhere = false) =>
      tiktok().buildFormatArgs(format, "best", { playsEverywhere, skipSegments: [], audioLanguage: "de" })[1];
    expect(formatOf("audio")).toBe("bestaudio[language=de]/best[language=de]/bestaudio/best");
    expect(formatOf("video")).toBe("bestvideo+bestaudio[language=de]/best[language=de]/bestvideo*+bestaudio/best");
    expect(formatOf("video", true)).toMatch(/^bestvideo\[vcodec~='\^\(avc\|h264\)'\]\+bestaudio\[acodec~='\^\(mp4a\|aac\)'\]\[language=de\]\//);
  });

  it("writes the track number of a playlist's entry into the tags", () => {
    const args = tiktok().buildFormatArgs("audio", "320", { playsEverywhere: false, skipSegments: [], trackNumber: 3 });
    expect(args.slice(-2)).toEqual(["--parse-metadata", "3:%(meta_track)s"]);
  });
});
