import type AsyncStorage from "@react-native-async-storage/async-storage";
import type { Downloader, JobState } from "../../downloader/types";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// index.web.ts resolves translated text via the shared i18n instance. freshDownloaderFrom()'s
// jest.isolateModules() gives each downloader its own fresh copy of that instance, so it has to be
// initialized inside the same isolated registry rather than once at the top of this file.
function freshDownloader(downloadOptions?: object): Downloader {
  let downloader!: Downloader;
  jest.isolateModules(() => {
    const storage = require("@react-native-async-storage/async-storage") as typeof AsyncStorage;
    if (downloadOptions) void storage.setItem("contentdownloader.downloadOptions", JSON.stringify(downloadOptions));
    (require("../../i18n") as typeof import("../../i18n")).initI18n("de");
    downloader = (require("../../downloader/index.web") as typeof import("../../downloader/index.web")).downloader;
  });
  return downloader;
}

function jsonResponse(body: unknown, ok = true) {
  return { ok, json: async () => body } as Response;
}

beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("subscribe / notify", () => {
  it("delivers jobs sorted by createdAt ascending", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" })) // ping for first enqueue
      .mockResolvedValueOnce(jsonResponse({ jobId: "second" }))
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" })) // ping for second enqueue
      .mockResolvedValueOnce(jsonResponse({ jobId: "first" }));

    await downloader.enqueue({ url: "u1", format: "audio", quality: "320" });
    await downloader.enqueue({ url: "u2", format: "audio", quality: "320" });

    const listener = jest.fn();
    downloader.subscribe(listener);
    const [jobsArg] = listener.mock.calls[0];
    expect(jobsArg.map((j: { id: string }) => j.id)).toEqual(["second", "first"]);
  });

  it("unsubscribe stops further notifications", async () => {
    const downloader = freshDownloader();
    const listener = jest.fn();
    const unsubscribe = downloader.subscribe(listener);
    listener.mockClear();
    unsubscribe();
    downloader.cancel("first");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("production build (same-origin API base)", () => {
  it("calls the API with relative paths instead of a hardcoded dev URL", async () => {
    const devFlag = globalThis as unknown as { __DEV__: boolean };
    const originalDev = devFlag.__DEV__;
    devFlag.__DEV__ = false;
    try {
      const downloader = freshDownloader();
      jest
        .mocked(fetch)
        .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
        .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));

      await downloader.enqueue({ url: "u", format: "audio", quality: "320" });

      expect(fetch).toHaveBeenNthCalledWith(1, "/api/ping", expect.anything());
      expect(fetch).toHaveBeenNthCalledWith(2, "/api/convert", expect.anything());
    } finally {
      devFlag.__DEV__ = originalDev;
    }
  });

  it("names the page's own address when the server is gone", async () => {
    const devFlag = globalThis as unknown as { __DEV__: boolean };
    const originalDev = devFlag.__DEV__;
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    devFlag.__DEV__ = false;
    Object.defineProperty(globalThis, "window", { value: { location: { origin: "http://reaper.test:3001" } }, configurable: true });
    try {
      const downloader = freshDownloader();
      jest.mocked(fetch).mockRejectedValueOnce(new Error("down"));
      await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320" })).rejects.toThrow("http://reaper.test:3001");
    } finally {
      devFlag.__DEV__ = originalDev;
      if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});

describe("enqueue", () => {
  it("throws when the server is unreachable", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockRejectedValueOnce(new Error("network down"));
    await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320" })).rejects.toThrow(
      /nicht erreichbar/
    );
  });

  it("treats an ok response with a mismatched service field as unreachable", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ service: "something-else" }));
    await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320" })).rejects.toThrow(
      /nicht erreichbar/
    );
  });

  it("treats a non-ok ping response as unreachable", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({}, false));
    await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320" })).rejects.toThrow(
      /nicht erreichbar/
    );
  });

  it("aborts the ping and treats the server as unreachable once PING_TIMEOUT_MS elapses", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          (options as RequestInit).signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const result = downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const assertion = expect(result).rejects.toThrow(/nicht erreichbar/);
    await jest.advanceTimersByTimeAsync(2000);
    await assertion;
  });

  it("throws parseError's message when /api/convert itself fails", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ errorKey: "errors.invalidUrl" }, false));
    await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320" })).rejects.toThrow(
      "Bitte einen gültigen Link angeben."
    );
  });

  it("creates a job with every optional field's ?? fallback when provided", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "j1" }));
    const listener = jest.fn();
    downloader.subscribe(listener);
    listener.mockClear();

    await downloader.enqueue({
      url: "u",
      format: "audio",
      quality: "320",
      title: "T",
      durationSeconds: 42,
      thumbnail: "thumb.jpg",
      groupId: "g1",
      groupTitle: "Group",
    });

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({
      title: "T",
      duration: 42,
      thumbnail: "thumb.jpg",
      groupId: "g1",
      groupTitle: "Group",
      phase: "queued",
    });
  });

  it("creates a job with every optional field's ?? null fallback when omitted", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "j1" }));
    const listener = jest.fn();
    downloader.subscribe(listener);
    listener.mockClear();

    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({
      title: null,
      duration: null,
      thumbnail: null,
      groupId: null,
      groupTitle: null,
    });
  });
});

describe("pollJob (driven via enqueue + fake timers)", () => {
  async function enqueueAndGetId(downloader: Downloader, jobId = "job-1") {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId }));
    return downloader.enqueue({ url: "u", format: "audio", quality: "320" });
  }

  it("moves to error and stops polling when the job endpoint responds non-ok", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ errorKey: "errors.raw", errorParams: { raw: "gone" } }, false));
    await jest.advanceTimersByTimeAsync(600);

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({
      phase: "error",
      errorKey: "errors.raw",
      errorParams: { raw: "gone" },
    });
  });

  it("resolves to done when stage is done with resultId/title/ext all present", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ stage: "done", resultId: "r1", title: "My Song", ext: "mp3" }));
    await jest.advanceTimersByTimeAsync(600);

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({ phase: "done", title: "My Song", ext: "mp3", progress: 100 });
    expect(jobsArg[0].result).toContain("/api/download/r1?name=My%20Song");
  });

  it("names the file as the settings say", async () => {
    const downloader = freshDownloader({ nameParts: ["channel", "title", "date", "quality"], playsEverywhere: true, isSkippingSegments: true });
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "video", quality: "best" });
    const [, sent] = jest.mocked(fetch).mock.calls.at(-1)!;
    expect(JSON.parse(sent!.body as string)).toMatchObject({ playsEverywhere: true, skipSegments: ["sponsor", "intro", "outro"] });
    const listener = jest.fn();
    downloader.subscribe(listener);
    const done = { stage: "done", resultId: "r1", title: "My Song", ext: "mp4", uploader: "Band", uploadDate: "20261224", resolution: 720 };
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse(done));
    await jest.advanceTimersByTimeAsync(600);
    expect(decodeURIComponent(listener.mock.calls.at(-1)![0][0].result)).toContain("?name=Band - My Song - 2026-12-24 - 720p");
  });

  it("cuts no segments out of a part, and names it after its times", async () => {
    const downloader = freshDownloader({ isSkippingSegments: true, isLoudnessEven: true, playsEverywhere: true });
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", clip: { start: 11, end: 40 }, asGif: true });
    const [, sent] = jest.mocked(fetch).mock.calls.at(-1)!;
    expect(JSON.parse(sent!.body as string)).toMatchObject({ clip: { start: 11, end: 40 }, skipSegments: [], evenLoudness: true, playsEverywhere: false });
    const listener = jest.fn();
    downloader.subscribe(listener);
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "done", resultId: "r1", title: "My Song", ext: "mp3" }));
    await jest.advanceTimersByTimeAsync(600);
    expect(listener.mock.calls.at(-1)![0][0].title).toBe("My Song (0:11–0:40)");
  });

  it("numbers the entries of a playlist in the file name and the tags", async () => {
    const downloader = freshDownloader({ isNumberingPlaylists: true });
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", playlistPosition: "03" });
    const [, sent] = jest.mocked(fetch).mock.calls.at(-1)!;
    expect(JSON.parse(sent!.body as string)).toMatchObject({ trackNumber: 3 });
    const listener = jest.fn();
    downloader.subscribe(listener);
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "done", resultId: "r1", title: "My Song", ext: "mp3" }));
    await jest.advanceTimersByTimeAsync(600);
    expect(decodeURIComponent(listener.mock.calls.at(-1)![0][0].result)).toContain("?name=03 - My Song");
  });

  it("lists the tracks of a split download in its place", async () => {
    const downloader = freshDownloader();
    const id = await enqueueAndGetId(downloader);
    await enqueueAndGetId(downloader, "job-2");
    const listener = jest.fn();
    downloader.subscribe(listener);
    const tracks = Array.from({ length: 10 }, (_, index) => ({ id: `t${index + 1}`, title: `Track ${index + 1}`, duration: 5 }));
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "done", resultId: id, title: "Mix", ext: "mp3", tracks }));
    await jest.advanceTimersByTimeAsync(600);
    const jobs: JobState[] = listener.mock.calls.at(-1)![0];
    expect(jobs.map((job) => job.id)).toEqual([...tracks.map((track) => track.id), "job-2"]);
    expect(jobs[1]).toMatchObject({ phase: "done", title: "Track 2", duration: 5, groupId: id, groupTitle: "Mix", playlistPosition: "02" });
    expect(decodeURIComponent(jobs[1].result!)).toContain("/api/download/t2?name=02 - Track 2");
  });

  it("reads and replaces the tags of a finished file through the server", async () => {
    const downloader = freshDownloader();
    const tags = { title: "T", artist: "A", album: "B" };
    const job = { id: "job-1" } as JobState;
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse(tags)).mockResolvedValueOnce(jsonResponse({ ok: true }));
    await expect(downloader.readTags(job)).resolves.toEqual(tags);
    await downloader.writeTags(job, tags);
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("/api/job/job-1/tags"), expect.objectContaining({ method: "POST", body: JSON.stringify(tags) }));
  });

  it("forgets a download that was cancelled while it was finishing", async () => {
    const downloader = freshDownloader();
    const id = await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);
    const finish = async () => {
      downloader.cancel(id);
      return { stage: "done", resultId: "r1", title: "My Song", ext: "mp3" };
    };
    jest.mocked(fetch).mockResolvedValueOnce({ ok: true, json: finish } as Response);
    await jest.advanceTimersByTimeAsync(600);
    expect(listener.mock.calls.at(-1)![0]).toEqual([]);
  });

  it("falls through to the generic in-progress mapping when 'done' is missing a required field", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "done", message: "…", progress: 50 }));
    await jest.advanceTimersByTimeAsync(600);

    // The stage "done" is its own phase, but going through the generic branch (missing
    // resultId/title/ext) means `result` never gets set, unlike the dedicated done-handling branch.
    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0].result).toBeNull();
  });

  it("uses the job's own errorKey/errorParams when present", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest
      .mocked(fetch)
      .mockResolvedValueOnce(
        jsonResponse({ stage: "error", errorKey: "errors.raw", errorParams: { raw: "boom" } })
      );
    await jest.advanceTimersByTimeAsync(600);

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({
      phase: "error",
      errorKey: "errors.raw",
      errorParams: { raw: "boom" },
    });
  });

  it("falls back to errors.unknown when the job stage is error but errorKey is absent", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "error" }));
    await jest.advanceTimersByTimeAsync(600);

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({ phase: "error", errorKey: "errors.unknown" });
  });

  it("maps an in-progress stage and parses a present eta", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ stage: "downloading", message: "…", progress: 10, eta: "1:05", recordingSince: 7 }));
    await jest.advanceTimersByTimeAsync(600);

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({ phase: "downloading", progress: 10, etaSeconds: 65, recordingSince: 7 });
  });

  it("sets etaSeconds to null when eta is absent", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);

    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "downloading", message: "…", progress: 10 }));
    await jest.advanceTimersByTimeAsync(600);

    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0].etaSeconds).toBeNull();
  });

  async function lastJob(downloader: Downloader) {
    const listener = jest.fn();
    downloader.subscribe(listener)();
    return listener.mock.calls[0][0][0];
  }

  it("keeps polling through a short network failure", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    jest.mocked(fetch).mockRejectedValue(new Error("offline"));
    await jest.advanceTimersByTimeAsync(10 * 600);
    expect((await lastJob(downloader)).phase).toBe("queued");

    jest.mocked(fetch).mockResolvedValue(jsonResponse({ stage: "downloading", progress: 30 }));
    await jest.advanceTimersByTimeAsync(600);

    expect(await lastJob(downloader)).toMatchObject({ phase: "downloading", progress: 30 });
  });

  it("gives up after more than ten failures in a row and stops polling", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    jest.mocked(fetch).mockClear().mockRejectedValue(new Error("offline"));

    await jest.advanceTimersByTimeAsync(20 * 600);

    expect(fetch).toHaveBeenCalledTimes(11);
    const job = await lastJob(downloader);
    expect(job).toMatchObject({ phase: "error", errorKey: "errors.serverUnreachable" });
    expect(job.errorParams?.serverUrl).toContain("localhost");
  });

  it("counts only failures in a row", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    jest.mocked(fetch).mockRejectedValue(new Error("offline"));
    await jest.advanceTimersByTimeAsync(10 * 600);
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "downloading", progress: 30 }));
    await jest.advanceTimersByTimeAsync(600);

    await jest.advanceTimersByTimeAsync(10 * 600);

    expect((await lastJob(downloader)).phase).toBe("downloading");
  });

  it("does not start the next poll before the previous one has ended", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    let answer!: (response: Response) => void;
    jest
      .mocked(fetch)
      .mockClear()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => (answer = resolve)));

    await jest.advanceTimersByTimeAsync(5 * 600);
    expect(fetch).toHaveBeenCalledTimes(1);

    jest.mocked(fetch).mockResolvedValue(jsonResponse({ stage: "downloading", progress: 30 }));
    answer(jsonResponse({ stage: "downloading", progress: 20 }));
    await jest.advanceTimersByTimeAsync(600);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("asks only for the oldest downloads of a long list, and for the next ones once those have ended", async () => {
    const downloader = freshDownloader();
    const ended = new Set<string>();
    let count = 0;
    jest.mocked(fetch).mockImplementation(async (input) => {
      const path = String(input);
      if (path.endsWith("/api/ping")) return jsonResponse({ service: "content-downloader-server" });
      if (path.endsWith("/api/convert")) return jsonResponse({ jobId: `job-${++count}` });
      return jsonResponse(ended.has(path.split("/").pop()!) ? { stage: "error" } : { stage: "downloading", progress: 1 });
    });
    for (let index = 0; index < 8; index++) await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const polled = async () => {
      jest.mocked(fetch).mockClear();
      await jest.advanceTimersByTimeAsync(600);
      return jest.mocked(fetch).mock.calls.map(([input]) => String(input).split("/").pop());
    };

    expect(await polled()).toEqual(["job-1", "job-2", "job-3", "job-4", "job-5", "job-6"]);
    ended.add("job-1").add("job-2");
    await polled();
    expect(await polled()).toEqual(["job-3", "job-4", "job-5", "job-6", "job-7", "job-8"]);
  });

  it("schedules no further poll once the job was cancelled while one was in flight", async () => {
    const downloader = freshDownloader();
    await enqueueAndGetId(downloader);
    jest
      .mocked(fetch)
      .mockClear()
      .mockImplementationOnce(() => {
        downloader.cancel("job-1");
        return Promise.reject(new Error("offline"));
      });

    await jest.advanceTimersByTimeAsync(5 * 600);

    // The failed poll and the DELETE that cancel sends, nothing after that.
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("parseEtaToSeconds (via the in-progress mapping)", () => {
  async function pollWithEta(eta: string) {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const listener = jest.fn();
    downloader.subscribe(listener);
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "downloading", message: "…", progress: 1, eta }));
    await jest.advanceTimersByTimeAsync(600);
    return listener.mock.calls.at(-1)![0][0].etaSeconds;
  }

  it("parses M:SS", async () => {
    expect(await pollWithEta("1:05")).toBe(65);
  });

  it("parses H:MM:SS", async () => {
    expect(await pollWithEta("1:02:05")).toBe(3725);
  });

  it("returns null for fewer than 2 parts", async () => {
    expect(await pollWithEta("5")).toBeNull();
  });

  it("returns null for more than 3 parts", async () => {
    expect(await pollWithEta("1:02:03:04")).toBeNull();
  });

  it("returns null when a part isn't numeric", async () => {
    expect(await pollWithEta("x:05")).toBeNull();
  });
});

describe("getVideoInfo / getPlaylistInfo", () => {
  it("getVideoInfo returns the parsed body on success", async () => {
    const downloader = freshDownloader();
    const info = { title: "T", duration: 1, thumbnail: null, uploader: null };
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse(info));
    await expect(downloader.getVideoInfo!("u")).resolves.toEqual(info);
  });

  it("getVideoInfo throws parseError's message on failure", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ errorKey: "errors.raw", errorParams: { raw: "bad url" } }, false));
    await expect(downloader.getVideoInfo!("u")).rejects.toThrow("bad url");
  });

  it("search returns what the server found", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ entries: [{ id: "1" }] }));
    await expect(downloader.search("youtube", "a & b")).resolves.toEqual([{ id: "1" }]);
    expect(jest.mocked(fetch).mock.calls.at(-1)![0]).toContain("/api/search?site=youtube&query=a%20%26%20b");
  });

  it("getPlaylistInfo returns the parsed body on success", async () => {
    const downloader = freshDownloader();
    const info = { title: "P", entries: [], totalCount: 0 };
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse(info));
    await expect(downloader.getPlaylistInfo("u", 1)).resolves.toEqual(info);
  });

  it("getPlaylistInfo throws parseError's message on failure", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ errorKey: "errors.raw", errorParams: { raw: "nope" } }, false));
    await expect(downloader.getPlaylistInfo("u", 1)).rejects.toThrow("nope");
  });
});

describe("importCookies / getCookiesStatus / clearCookies", () => {
  it("importCookies posts the cookies text as JSON", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ ok: true }));
    await downloader.importCookies("# Netscape HTTP Cookie File\n");
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/cookies"),
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookies: "# Netscape HTTP Cookie File\n" }),
      })
    );
  });

  it("importCookies throws parseError's message on failure", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ errorKey: "errors.raw", errorParams: { raw: "empty" } }, false));
    await expect(downloader.importCookies("")).rejects.toThrow("empty");
  });

  it("getCookiesStatus returns the parsed body on success", async () => {
    const downloader = freshDownloader();
    const status = { present: true, updatedAt: "2026-09-07T12:00:00.000Z" };
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse(status));
    await expect(downloader.getCookiesStatus()).resolves.toEqual(status);
  });

  it("clearCookies sends a DELETE request", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValue(jsonResponse({ ok: true }));
    await downloader.clearCookies();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/api/cookies"), expect.objectContaining({ method: "DELETE" }));
    await downloader.clearCookies("x.com");
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("/api/cookies?site=x.com"), expect.objectContaining({ method: "DELETE" }));
  });
});

describe("parseError (indirectly, via a response whose json() throws)", () => {
  it("falls back to the generic message when json() parsing itself fails", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      json: async () => {
        throw new Error("not json");
      },
    } as unknown as Response);
    await expect(downloader.getVideoInfo!("u")).rejects.toThrow("Unbekannter Fehler.");
  });

  it("falls back to the generic message when the body has no error field", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({}, false));
    await expect(downloader.getVideoInfo!("u")).rejects.toThrow("Unbekannter Fehler.");
  });
});

describe("updateJobPreview", () => {
  async function enqueueBare(downloader: Downloader) {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    return downloader.enqueue({ url: "u", format: "audio", quality: "320" });
  }

  it("does nothing for an unknown job id", () => {
    const downloader = freshDownloader();
    expect(() => downloader.updateJobPreview!("missing", { title: "x" })).not.toThrow();
  });

  it("fills in fields that were still null", async () => {
    const downloader = freshDownloader();
    await enqueueBare(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);
    downloader.updateJobPreview!("job-1", { title: "New Title", duration: 10, thumbnail: "t.jpg" });
    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({ title: "New Title", duration: 10, thumbnail: "t.jpg" });
  });

  it("stays null when neither the existing job nor the patch has a value", async () => {
    const downloader = freshDownloader();
    await enqueueBare(downloader);
    const listener = jest.fn();
    downloader.subscribe(listener);
    downloader.updateJobPreview!("job-1", {});
    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0]).toMatchObject({ title: null, duration: null, thumbnail: null });
  });

  it("keeps the already-confirmed fields instead of overwriting them", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", title: "Confirmed" });
    const listener = jest.fn();
    downloader.subscribe(listener);
    downloader.updateJobPreview!("job-1", { title: "Should Not Apply" });
    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg[0].title).toBe("Confirmed");
  });
});

describe("patchJob's stale-response guard", () => {
  it("ignores a poll response that resolves after the job was already cancelled", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const listener = jest.fn();
    downloader.subscribe(listener);

    // Cancel happens the instant the poll's fetch() call starts (simulating the job being
    // cancelled while that request is still in flight), then the stale response arrives after.
    jest.mocked(fetch).mockImplementationOnce(() => {
      downloader.cancel("job-1");
      return Promise.resolve(jsonResponse({ stage: "downloading", message: "…", progress: 5 }));
    });
    await jest.advanceTimersByTimeAsync(600);

    // The stale response must not resurrect the already-cancelled/removed job.
    const [jobsArg] = listener.mock.calls.at(-1)!;
    expect(jobsArg).toEqual([]);
  });
});

describe("cancel", () => {
  it("no-ops cleanly when called for an id that was never polling (stopPolling's false branch)", () => {
    const downloader = freshDownloader();
    expect(() => downloader.cancel("never-existed")).not.toThrow();
  });

  it("stops polling, removes the job, and notifies", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const listener = jest.fn();
    downloader.subscribe(listener);
    listener.mockClear();

    downloader.cancel("job-1");
    expect(listener).toHaveBeenCalledWith([], expect.anything());

    // Confirms polling really stopped: no further fetch calls even after the poll interval passes.
    jest.mocked(fetch).mockClear();
    await jest.advanceTimersByTimeAsync(1200);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("telling the server to drop a job", () => {
  async function enqueueJob(downloader: Downloader, jobId: string) {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
  }

  async function finishJob(downloader: Downloader, jobId: string) {
    await enqueueJob(downloader, jobId);
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ stage: "error" }));
    await jest.advanceTimersByTimeAsync(600);
  }

  function deletedPaths(): string[] {
    return jest
      .mocked(fetch)
      .mock.calls.filter(([, init]) => init?.method === "DELETE")
      .map(([input]) => String(input).replace("http://localhost:3001", ""));
  }

  it("on cancel, updating the list at once and swallowing a failed request", async () => {
    const downloader = freshDownloader();
    await enqueueJob(downloader, "job-1");
    const listener = jest.fn();
    downloader.subscribe(listener);
    jest.mocked(fetch).mockRejectedValueOnce(new Error("offline"));

    downloader.cancel("job-1");

    expect(listener).toHaveBeenLastCalledWith([], expect.anything());
    await jest.advanceTimersByTimeAsync(0);
    expect(deletedPaths()).toEqual(["/api/job/job-1"]);
  });

  it("on removeJob for a finished job", async () => {
    const downloader = freshDownloader();
    await finishJob(downloader, "job-1");

    downloader.removeJob("job-1");

    expect(deletedPaths()).toEqual(["/api/job/job-1"]);
  });

  it("sends nothing for an id it doesn't know", () => {
    const downloader = freshDownloader();

    downloader.cancel("never-existed");

    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("checkResult", () => {
  async function finishedJob(downloader: Downloader) {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }))
      .mockResolvedValueOnce(jsonResponse({ stage: "done", resultId: "r1", title: "My Song", ext: "mp3" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const listener = jest.fn();
    downloader.subscribe(listener);
    await jest.advanceTimersByTimeAsync(600);
    jest.mocked(fetch).mockClear();
    return { listener, job: listener.mock.calls.at(-1)![0][0] };
  }

  function headResponse(status: number) {
    return { ok: status < 400, status } as Response;
  }

  it("asks for the file without its name query and confirms it is there", async () => {
    const downloader = freshDownloader();
    const { job } = await finishedJob(downloader);
    jest.mocked(fetch).mockResolvedValueOnce(headResponse(200));

    await expect(downloader.checkResult!(job)).resolves.toBe(true);

    expect(fetch).toHaveBeenCalledWith("http://localhost:3001/api/download/r1", { method: "HEAD" });
  });

  it("turns the job into an error once the server no longer has the file", async () => {
    const downloader = freshDownloader();
    const { job, listener } = await finishedJob(downloader);
    jest.mocked(fetch).mockResolvedValueOnce(headResponse(404));

    await expect(downloader.checkResult!(job)).resolves.toBe(false);

    expect(listener.mock.calls.at(-1)![0][0]).toMatchObject({ phase: "error", errorKey: "errors.fileExpired" });
  });

  it("throws when the server can't be reached", async () => {
    const downloader = freshDownloader();
    const { job } = await finishedJob(downloader);
    jest.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(downloader.checkResult!(job)).rejects.toThrow(/nicht erreichbar/);
  });

  it("throws on any other error status and leaves the job as it is", async () => {
    const downloader = freshDownloader();
    const { job, listener } = await finishedJob(downloader);
    jest.mocked(fetch).mockResolvedValueOnce(headResponse(500));

    await expect(downloader.checkResult!(job)).rejects.toThrow("Unbekannter Fehler.");

    expect(listener.mock.calls.at(-1)![0][0].phase).toBe("done");
  });
});

describe("opening and saving files", () => {
  const done = { id: "j", result: "http://localhost:3001/api/download/r1?name=Song" } as JobState;
  const stub = (tab: object | null) => {
    const open = jest.fn(() => tab);
    Object.assign(global, { window: { ...globalThis.window, open } });
    return open;
  };

  it("plays the file in a new tab", async () => {
    const tab = { location: { href: "" }, close: jest.fn() };
    const open = stub(tab);
    jest.mocked(fetch).mockResolvedValueOnce({ ok: true, status: 200 } as Response);
    await freshDownloader().openFile(done);
    expect(open).toHaveBeenCalledWith("about:blank", "_blank");
    expect(tab.location.href).toBe(`${done.result}&inline`);
  });

  it("closes the tab again when the file is gone", async () => {
    const tab = { location: { href: "" }, close: jest.fn() };
    stub(tab);
    jest.mocked(fetch).mockResolvedValue({ ok: false, status: 404 } as Response);
    await expect(freshDownloader().openFile(done)).rejects.toThrow();
    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.href).toBe("");

    stub(null);
    await expect(freshDownloader().openFile(done)).rejects.toThrow();
    jest.mocked(fetch).mockResolvedValue({ ok: true, status: 200 } as Response);
    await expect(freshDownloader().openFile(done)).resolves.toBeUndefined();
  });

  it("hands every file that is still to be had to the browser", async () => {
    const frames: { src: string }[] = [];
    const createElement = () => {
      const frame = { style: {}, src: "", remove: jest.fn() };
      frames.push(frame);
      return frame;
    };
    Object.assign(global, { document: { createElement, body: { appendChild: jest.fn() } } });
    await freshDownloader().saveAll([done, { ...done, id: "k", savedTo: { folder: null } }, { ...done, id: "l", result: null }]);
    expect(frames.map(({ src }) => src)).toEqual([done.result]);
    Reflect.deleteProperty(global, "document");
  });
});

it("asks the server how many downloads run at once, and changes that", async () => {
  jest.mocked(fetch).mockResolvedValue(jsonResponse({ parallel: 3 }));
  const downloader = freshDownloader();
  await expect(downloader.getParallelDownloads()).resolves.toBe(3);
  await downloader.setParallelDownloads(4);
  const [url, init] = jest.mocked(fetch).mock.lastCall!;
  expect([String(url).endsWith("/api/queue"), init?.method, init?.body]).toEqual([true, "POST", '{"parallel":4}']);
});

describe("removeJob", () => {
  it("no-ops cleanly when called for an id that was never polling (stopPolling's false branch)", () => {
    const downloader = freshDownloader();
    expect(() => downloader.removeJob("never-existed")).not.toThrow();
  });

  it("is a no-op for a still-active (not yet finished) job", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    const listener = jest.fn();
    downloader.subscribe(listener);
    listener.mockClear();

    downloader.removeJob("job-1");
    expect(listener).not.toHaveBeenCalled();

    // The job must still be polling — removeJob() didn't stop it.
    jest.mocked(fetch).mockClear().mockResolvedValueOnce(jsonResponse({ stage: "downloading", progress: 5 }));
    await jest.advanceTimersByTimeAsync(600);
    expect(fetch).toHaveBeenCalled();
  });

  it("stops polling, removes a finished job, and notifies", async () => {
    const downloader = freshDownloader();
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }))
      .mockResolvedValueOnce(jsonResponse({ jobId: "job-1" }))
      .mockResolvedValueOnce(jsonResponse({ stage: "error", errorKey: "errors.unknown" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    await jest.advanceTimersByTimeAsync(600); // let the poll resolve the job to "error"

    const listener = jest.fn();
    downloader.subscribe(listener);
    listener.mockClear();

    downloader.removeJob("job-1");
    expect(listener).toHaveBeenCalledWith([], expect.anything());

    // Confirms polling really stopped: no further fetch calls even after the poll interval passes.
    jest.mocked(fetch).mockClear();
    await jest.advanceTimersByTimeAsync(1200);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("GitHub Pages build (configured server URL)", () => {
  const originalUrl = process.env.EXPO_PUBLIC_SERVER_URL;
  beforeEach(() => {
    process.env.EXPO_PUBLIC_SERVER_URL = "http://localhost:3001";
  });
  afterEach(() => {
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_SERVER_URL;
    else process.env.EXPO_PUBLIC_SERVER_URL = originalUrl;
  });

  it("has no server check without a configured URL", () => {
    delete process.env.EXPO_PUBLIC_SERVER_URL;
    expect(freshDownloader().checkServer).toBeUndefined();
  });

  it("pings the configured server", async () => {
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ service: "content-downloader-server" }));
    await expect(freshDownloader().checkServer!()).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith("http://localhost:3001/api/ping", expect.anything());
  });

  it("reports a refused connection as unreachable", async () => {
    jest.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(freshDownloader().checkServer!()).resolves.toBe(false);
  });

  it("keeps waiting while a permission prompt holds the request, then gives up", async () => {
    let signal!: AbortSignal;
    jest.mocked(fetch).mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          signal = init!.signal!;
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        })
    );
    const result = freshDownloader().checkServer!();
    jest.advanceTimersByTime(30_000);
    expect(signal.aborted).toBe(false);
    jest.advanceTimersByTime(90_000);
    await expect(result).resolves.toBe(false);
  });
});

describe("server key", () => {
  const storage = () => require("@react-native-async-storage/async-storage") as { setItem: jest.Mock };
  const answer = (status: number) => ({ ok: status < 400, status, json: async () => ({ present: false }) }) as Response;

  it("saves the key and sends it percent-encoded with every request", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValue(answer(200));

    await expect(downloader.setServerKey!("schlüssel")).resolves.toBe("accepted");
    await downloader.clearCookies();

    expect(fetch).toHaveBeenLastCalledWith("http://localhost:3001/api/cookies", {
      method: "DELETE",
      headers: { "X-Api-Key": "schl%C3%BCssel" },
    });
    await expect(downloader.getServerKey!()).resolves.toBe("schlüssel");
  });

  it("reports a rejected key and reads it again afterwards", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValueOnce(answer(401)).mockResolvedValueOnce(answer(200));

    await expect(downloader.setServerKey!("nope")).resolves.toBe("rejected");
    await downloader.getCookiesStatus();

    expect(fetch).toHaveBeenLastCalledWith("http://localhost:3001/api/cookies", {
      headers: { "X-Api-Key": "nope" },
    });
    expect(storage().setItem).toBeDefined();
  });

  it("says so when the server does not answer", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockRejectedValue(new Error("offline"));
    await expect(downloader.setServerKey!("abc")).resolves.toBe("unreachable");
  });
});

describe("the log and yt-dlp itself", () => {
  it("asks the server", async () => {
    const downloader = freshDownloader();
    const answer = (body: unknown) => (global.fetch as jest.Mock).mockResolvedValueOnce(jsonResponse(body));
    const lastCall = () => (global.fetch as jest.Mock).mock.lastCall;
    answer({ log: "the log" });
    expect(await downloader.getReport!("job-1")).toBe("the log");
    expect(lastCall()[0]).toMatch(/\/api\/job\/job-1\/report$/);
    answer({ version: "1", updatedAt: null });
    expect(await downloader.getEngineStatus()).toEqual({ version: "1", updatedAt: null });
    answer({ version: "2", updatedAt: 5 });
    expect(await downloader.updateEngine()).toEqual({ version: "2", updatedAt: 5 });
    expect(lastCall()[1]).toMatchObject({ method: "POST" });
  });
});

it("asks the server for the space and the browser for the name of a language", async () => {
  const downloader = freshDownloader();
  (global.fetch as jest.Mock).mockResolvedValueOnce(jsonResponse({ usedMB: 1, freeMB: 2 }));
  expect(await downloader.getStorage()).toEqual({ usedMB: 1, freeMB: 2 });
  expect(downloader.getLanguageName("fr")).toMatch(/^Fran|^French/);
});

it("names a language tag that the browser does not accept by its valid beginning", () => {
  const downloader = freshDownloader();
  const english = downloader.getLanguageName("en");
  expect(downloader.getLanguageName("en-x-autogen")).toBe(english);
  expect(downloader.getLanguageName("en-uYU-mmqFLq8")).toBe(english);
  expect(downloader.getLanguageName("x-y")).toBe("x-y");
});

describe("saveThumbnail", () => {
  const video = { url: "https://youtu.be/a", thumbnail: "https://i/x.jpg", title: null };

  it("saves the picture the server passes on", async () => {
    const link = { href: "", download: "", click: jest.fn() };
    Object.assign(global, { document: { createElement: () => link } });
    URL.createObjectURL = jest.fn(() => "blob:x");
    URL.revokeObjectURL = jest.fn();
    jest.mocked(fetch).mockResolvedValue({ ok: true, blob: async () => ({ type: "image/webp" }) } as Response);

    await freshDownloader().saveThumbnail(video);
    expect(link.download).toBe("thumbnail.webp");
    await freshDownloader().saveThumbnail({ ...video, title: "Song" });
    expect(link.download).toBe("Song.webp");
    Reflect.deleteProperty(global, "document");
  });

  it("saves subtitles under the title, or throws the server's error", async () => {
    const link = { href: "", download: "", click: jest.fn() };
    Object.assign(global, { document: { createElement: () => link } });
    URL.createObjectURL = jest.fn(() => "blob:x");
    URL.revokeObjectURL = jest.fn();
    jest.mocked(fetch).mockResolvedValue({ ok: true, blob: async () => ({}) } as Response);
    await freshDownloader().saveSubtitles({ url: "u", title: "Song" }, "de");
    expect(link.download).toBe("Song.de.srt");
    await freshDownloader().saveSubtitles({ url: "u", title: null }, "en-orig");
    expect(link.download).toBe("subtitles.en-orig.srt");
    Reflect.deleteProperty(global, "document");
    jest.mocked(fetch).mockResolvedValue(jsonResponse({ errorKey: "errors.subtitlesFailed" }, false));
    await expect(freshDownloader().saveSubtitles({ url: "u", title: null }, "de")).rejects.toThrow("Untertitel");
  });

  it("throws the server's error", async () => {
    jest.mocked(fetch).mockResolvedValue(jsonResponse({ errorKey: "errors.thumbnailFailed" }, false));
    await expect(freshDownloader().saveThumbnail(video)).rejects.toThrow("Vorschaubild");
  });
});

describe("access from the home network", () => {
  it.each([
    [{ service: "content-downloader-server", access: "paired" }, "paired"],
    [{ service: "content-downloader-server" }, "unmanaged"],
    [{ service: "something-else" }, null],
  ])("reads what this browser may do from %j", async (answer, access) => {
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse(answer));
    await expect(freshDownloader().getServerAccess!()).resolves.toBe(access);
  });

  it("passes the code, the switch and a removal on to the server", async () => {
    const status = { isOn: true };
    jest.mocked(fetch).mockResolvedValue(jsonResponse(status));
    const downloader = freshDownloader();
    await expect(downloader.pairDevice!("ABCD")).resolves.toBeUndefined();
    await expect(downloader.getWifiStatus!()).resolves.toEqual(status);
    await expect(downloader.setWifiAccess!(true)).resolves.toEqual(status);
    await expect(downloader.removeWifiDevice!("1")).resolves.toEqual(status);
    const calls = jest.mocked(fetch).mock.calls.map(([url, init]) => [String(url).replace(/^.*\/api/, ""), init?.method, init?.body]);
    expect(calls).toEqual([
      ["/pair", "POST", '{"code":"ABCD"}'],
      ["/wifi", undefined, undefined],
      ["/wifi", "POST", '{"isOn":true}'],
      ["/wifi/devices/1", "DELETE", undefined],
    ]);
  });
});

describe("pause, resume and order", () => {
  const queued = { stage: "starting", messageKey: "job.starting", progress: null };
  const paused = { stage: "paused", messageKey: "job.paused", progress: 40 };
  let downloader: Downloader;
  let listener: jest.Mock;
  /** What the server says about each job, the same for asking and for changing it. */
  let states: Record<string, object>;

  beforeEach(async () => {
    downloader = freshDownloader();
    states = {};
    const ids = ["a", "b", "c", "d"];
    jest.mocked(fetch).mockImplementation(async (input) => {
      const path = String(input).replace("http://localhost:3001", "");
      if (path === "/api/ping") return jsonResponse({ service: "content-downloader-server" });
      if (path === "/api/convert") return jsonResponse({ jobId: ids.shift() });
      return jsonResponse(states[path.split("/")[3]] ?? queued);
    });
    for (let index = 0; index < 4; index++) await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    listener = jest.fn();
    downloader.subscribe(listener);
  });

  const jobs = (): JobState[] => listener.mock.calls.at(-1)![0];
  const order = () => jobs().map((job) => job.id).join("");
  const askedPaths = () => jest.mocked(fetch).mock.calls.map(([input]) => String(input).replace("http://localhost:3001/api/job/", ""));

  it("shows a paused download at once and asks for it again only after resuming", async () => {
    states.a = paused;
    await downloader.pause("a");
    expect(jobs()[0]).toEqual(expect.objectContaining({ phase: "paused", progress: 40 }));

    jest.mocked(fetch).mockClear();
    await jest.advanceTimersByTimeAsync(600);
    expect(askedPaths()).toEqual(["b", "c", "d"]);

    states = { a: { ...queued, stage: "waiting", hasStartedOver: true } };
    jest.mocked(fetch).mockClear();
    await downloader.resume("a");
    await jest.advanceTimersByTimeAsync(600);
    expect(askedPaths()).toEqual(["a/resume", "a", "b", "c", "d"]);
    expect(jobs()[0]).toEqual(expect.objectContaining({ phase: "waiting", hasStartedOver: true }));
  });

  it("moves a waiting download before the others that wait", async () => {
    states.a = { ...queued, stage: "downloading" };
    await jest.advanceTimersByTimeAsync(600);

    await downloader.moveToFront("d");
    expect(order()).toBe("adbc");
    await downloader.moveToFront("c");
    expect(order()).toBe("acdb");
  });

  it("does not move a download that has started in the meantime", async () => {
    states.d = { ...queued, stage: "downloading" };
    await downloader.moveToFront("d");
    expect(order()).toBe("abcd");
  });

  it("says when the server is too old or gone", async () => {
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ errorKey: "errors.notFound" }, false));
    await expect(downloader.pause("a")).rejects.toThrow("Das kann dein Reaper-Server noch nicht");
    jest.mocked(fetch).mockRejectedValueOnce(new Error("refused"));
    await expect(downloader.pause("a")).rejects.toThrow(/nicht erreichbar/);
    expect(jobs()[0].phase).toBe("queued");
  });
});

describe("scheduled downloads", () => {
  const PING = { service: "content-downloader-server" };
  const HOUR_MS = 3600_000;
  const waiting = (startAt: number) => ({ stage: "scheduled", messageKey: "job.scheduled", progress: null, startAt });

  /** A server that answers every question about a job with `answer`. */
  function serve(answer: () => object | null, startAt: number | null) {
    const calls: string[] = [];
    jest.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/api/ping")) return jsonResponse(PING);
      if (url.endsWith("/api/convert")) return jsonResponse({ jobId: "a", ...(startAt && { startAt }) });
      const body = answer();
      if (!body) throw new Error("down");
      return jsonResponse(body);
    });
    return calls;
  }

  async function start(startAt: number) {
    const downloader = freshDownloader();
    const listener = jest.fn();
    downloader.subscribe(listener);
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", startAt });
    return { downloader, job: () => listener.mock.lastCall![0][0] as JobState };
  }

  it("asks about a job only once its time has come", async () => {
    const startAt = Date.now() + HOUR_MS;
    let answer: object = waiting(startAt);
    const calls = serve(() => answer, startAt);
    const { job } = await start(startAt);
    expect(job()).toMatchObject({ phase: "scheduled", startAt });

    await jest.advanceTimersByTimeAsync(HOUR_MS - 1000);
    expect(calls.filter((url) => url.endsWith("/api/job/a"))).toHaveLength(0);
    // The server is a little behind: asked again until it has started.
    await jest.advanceTimersByTimeAsync(1000);
    expect(job().phase).toBe("scheduled");
    answer = { stage: "downloading", messageKey: "job.downloading", progress: 5, startAt, isLate: true };
    await jest.advanceTimersByTimeAsync(5000);
    expect(job()).toMatchObject({ phase: "downloading", isLate: true });
  });

  it("moves the start or begins now", async () => {
    const startAt = Date.now() + HOUR_MS;
    let answer: object | null = waiting(startAt + HOUR_MS);
    const calls = serve(() => answer, startAt);
    const { downloader, job } = await start(startAt);
    await downloader.schedule("a", startAt + HOUR_MS);
    expect(job().startAt).toBe(startAt + HOUR_MS);
    expect(calls).toContainEqual(expect.stringContaining("/api/job/a/schedule"));
    answer = { stage: "starting", messageKey: "job.starting", progress: null };
    await downloader.schedule("a", null);
    expect(job().phase).toBe("queued");
    answer = null;
    await expect(downloader.schedule("a", null)).rejects.toThrow(/nicht erreichbar/);
  });

  it("refuses with an older server and removes what it had started", async () => {
    const calls = serve(() => ({ ok: true }), null);
    const downloader = freshDownloader();
    await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320", startAt: Date.now() + HOUR_MS })).rejects.toThrow(
      "Das kann dein Reaper-Server noch nicht"
    );
    expect(calls.at(-1)).toContain("/api/job/a");
  });

  it("takes scheduled jobs over after a reload and asks for them at once", async () => {
    const startAt = Date.now() + HOUR_MS;
    const stored = { id: "a", url: "u", format: "audio", quality: "320", phase: "scheduled", startAt, createdAt: 1, updatedAt: 1, progress: null };
    const values: Record<string, string> = { "contentdownloader.job.a": JSON.stringify(stored) };
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const localStorage = Object.assign(Object.create({
      getItem: (key: string) => values[key] ?? null,
      setItem: (key: string, value: string) => void (values[key] = value),
      removeItem: (key: string) => void delete values[key],
    }), values);
    Object.defineProperty(globalThis, "window", { value: { localStorage, location: { origin: "http://reaper.test" } }, configurable: true });
    try {
      const calls = serve(() => waiting(startAt), startAt);
      const downloader = freshDownloader();
      const listener = jest.fn();
      downloader.subscribe(listener);
      await jest.advanceTimersByTimeAsync(0);
      expect(listener.mock.lastCall![0][0]).toMatchObject({ phase: "scheduled", startAt });
      expect(calls.filter((url) => url.endsWith("/api/job/a"))).toHaveLength(1);
      downloader.cancel("a");
      await jest.advanceTimersByTimeAsync(2 * HOUR_MS);
      expect(calls.filter((url) => url.endsWith("/api/job/a"))).toHaveLength(2);
    } finally {
      if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});

describe("subscriptions", () => {
  const started = { id: "sub-job", url: "u", title: "New", thumbnail: null, format: "audio", quality: "320", createdAt: 1 };
  const list = (jobs: unknown[] = []) => jsonResponse({ folder: "/kept", subscriptions: [], jobs });

  it("takes over what the server has started, once", async () => {
    const downloader = freshDownloader();
    const listener = jest.fn();
    downloader.subscribe(listener);
    jest.mocked(fetch).mockResolvedValueOnce(list([started])).mockResolvedValueOnce(list([started]));

    await downloader.syncSubscriptions!();
    await downloader.syncSubscriptions!();

    expect(listener).toHaveBeenLastCalledWith([expect.objectContaining({ id: "sub-job", phase: "queued" })], expect.anything());
    jest.mocked(fetch).mockResolvedValue(
      jsonResponse({ stage: "done", messageKey: "job.done", progress: 100, resultId: "r", title: "New", ext: "mp3", savedTo: { folder: "Channel" } })
    );
    await jest.advanceTimersByTimeAsync(700);
    expect(listener).toHaveBeenLastCalledWith([expect.objectContaining({ phase: "done", savedTo: { folder: "Channel" } })], expect.anything());
  });

  it("sends follows and changes to the server", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockResolvedValue(list());

    expect(await downloader.getSubscriptions()).toEqual({ folder: "/kept", subscriptions: [] });
    await downloader.follow("u", "audio", "320");
    await downloader.changeSubscription("a", { isPaused: true });
    await downloader.checkSubscription("a");
    await downloader.unfollow("a");

    expect(jest.mocked(fetch).mock.calls.map(([url, init]) => [String(url).split("/api/")[1], init?.method])).toEqual([
      ["subscriptions", undefined],
      ["subscriptions", "POST"],
      ["subscriptions/a", "POST"],
      ["subscriptions/a/check", "POST"],
      ["subscriptions/a", "DELETE"],
    ]);
  });

  it("says what went wrong", async () => {
    const downloader = freshDownloader();
    jest.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    await expect(downloader.getSubscriptions()).rejects.toThrow("localhost:3001");
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ errorKey: "errors.notFound" }, false));
    await expect(downloader.getSubscriptions()).rejects.toThrow("neuesten Stand");
    jest.mocked(fetch).mockResolvedValueOnce(jsonResponse({ errorKey: "errors.alreadyFollowed" }, false));
    await expect(downloader.follow("u", "audio", "320")).rejects.toThrow("Dem folgst du schon.");
  });
});
