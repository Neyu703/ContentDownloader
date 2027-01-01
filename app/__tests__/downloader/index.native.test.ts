import type AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import type { NativeJob, NativeState } from "../../modules/ytdlp";
import { createNativeYtdlpMock } from "../../__mocks__/nativeYtdlp";
import type { Downloader, JobState } from "../../downloader/types";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const mockYtdlp = createNativeYtdlpMock();
jest.mock("../../modules/ytdlp", () => ({
  __esModule: true,
  default: mockYtdlp,
}));

function freshDownloader(downloadOptions?: object) {
  let downloader!: Downloader;
  jest.isolateModules(() => {
    const storage = require("@react-native-async-storage/async-storage") as typeof AsyncStorage;
    if (downloadOptions) void storage.setItem("contentdownloader.downloadOptions", JSON.stringify(downloadOptions));
    downloader = (require("../../downloader/index.native") as typeof import("../../downloader/index.native")).downloader;
  });
  return downloader;
}

function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function nativeJob(overrides: Partial<NativeJob> = {}): NativeJob {
  return {
    id: "job-1",
    url: "https://youtu.be/x",
    format: "audio",
    quality: "320",
    groupId: null,
    groupTitle: null,
    phase: "queued",
    title: null,
    thumbnail: null,
    uploader: null,
    duration: null,
    progress: null,
    etaSeconds: null,
    lastLine: "",
    lastLineKey: null,
    lastLineParams: null,
    hasStartedOver: false,
    filePath: null,
    ext: null,
    error: null,
    errorParams: null,
    savedTo: null,
    saveError: null,
    saveErrorParams: null,
    isFromLastRun: false,
    isLive: false,
    scheduledAt: null,
    isLate: false,
    options: { position: null, subfolder: null, audioLanguage: null, isPrivate: false, splitChapters: false, clip: null, subtitleLanguage: null, asGif: false },
    createdAt: 0,
    startedAt: null,
    finishedAt: null,
    updatedAt: 0,
    ...overrides,
  };
}

function jobState(overrides: Partial<JobState> = {}): JobState {
  return {
    id: "j1",
    url: "u",
    format: "audio",
    quality: "320",
    phase: "done",
    title: null,
    progress: null,
    etaSeconds: null,
    lastLine: "",
    result: "/cache/My Video.mp3",
    ext: "mp3",
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("ensureInitialized (via subscribe/enqueue)", () => {
  it("calls Ytdlp.initialize and requestNotificationPermission only once across multiple triggers", async () => {
    const downloader = freshDownloader();
    const unsubscribe = downloader.subscribe(jest.fn());
    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    await flushPromises();

    expect(mockYtdlp.initialize).toHaveBeenCalledTimes(1);
    expect(mockYtdlp.requestNotificationPermission).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("subscribe swallows an initialize() rejection instead of crashing", async () => {
    mockYtdlp.initialize.mockRejectedValueOnce(new Error("boom"));
    const downloader = freshDownloader();
    expect(() => downloader.subscribe(jest.fn())).not.toThrow();
    await flushPromises();
  });

  it("swallows a requestNotificationPermission() rejection instead of crashing", async () => {
    mockYtdlp.requestNotificationPermission.mockRejectedValueOnce(new Error("denied"));
    const downloader = freshDownloader();
    expect(() => downloader.subscribe(jest.fn())).not.toThrow();
    await flushPromises();
  });
});

describe("subscribe", () => {
  it("pushes the current mapped state immediately", async () => {
    mockYtdlp.getState.mockResolvedValueOnce({
      setup: { phase: "ready", message: "up to date", messageParams: null, ytdlpVersion: "1.2.3" },
      jobs: [nativeJob({ id: "a" })],
    });
    const downloader = freshDownloader();
    const listener = jest.fn();
    downloader.subscribe(listener);
    await flushPromises();

    expect(listener).toHaveBeenCalledWith(
      [
        {
          id: "a",
          url: "https://youtu.be/x",
          format: "audio",
          quality: "320",
          phase: "queued",
          title: null,
          thumbnail: null,
          uploader: null,
          progress: null,
          etaSeconds: null,
          lastLine: "",
          result: null,
          ext: null,
          hasStartedOver: false,
          isFromLastRun: false,
          createdAt: 0,
          updatedAt: 0,
          groupId: null,
          groupTitle: null,
          playlistPosition: null,
      audioLanguage: null,
      isPrivate: false,
      splitChapters: false,
          clip: null,
          subtitleLanguage: null,
          asGif: false,
          recordingSince: null,
          startAt: null,
          isLate: false,
          subfolder: null,
          isLive: false,
        },
      ],
      { phase: "ready", message: "up to date" }
    );
  });

  it("re-pushes mapped state on every onStateChange event", async () => {
    const downloader = freshDownloader();
    const listener = jest.fn();
    downloader.subscribe(listener);
    await flushPromises();
    listener.mockClear();

    const handler = mockYtdlp.addListener.mock.calls[0][1] as (state: NativeState) => void;
    handler({
      setup: { phase: "ready", message: "", messageParams: null, ytdlpVersion: null },
      jobs: [nativeJob({ id: "b" })],
    });

    expect(listener).toHaveBeenCalledWith(
      [expect.objectContaining({ id: "b" })],
      { phase: "ready", message: "" }
    );
  });

  it("hands out the same object again for a download that did not change", async () => {
    const downloader = freshDownloader();
    const listener = jest.fn();
    downloader.subscribe(listener);
    await flushPromises();
    const handler = mockYtdlp.addListener.mock.calls[0][1] as (state: NativeState) => void;
    const report = (progress: number) => {
      const setup = { phase: "ready" as const, message: "", messageParams: null, ytdlpVersion: null };
      handler({ setup, jobs: [nativeJob({ id: "waiting" }), nativeJob({ id: "running", progress })] });
      return listener.mock.lastCall![0] as JobState[];
    };

    const [waiting, running] = report(1);
    const [waitingAgain, runningAgain] = report(2);

    expect(waitingAgain).toBe(waiting);
    expect(runningAgain).not.toBe(running);
    expect(runningAgain.progress).toBe(2);
  });

  it("re-syncs state when the app becomes active, but not on other AppState changes", async () => {
    const downloader = freshDownloader();
    const listener = jest.fn();
    downloader.subscribe(listener);
    await flushPromises();
    const callsSoFar = mockYtdlp.getState.mock.calls.length;

    const appStateHandler = (AppState.addEventListener as jest.Mock).mock.calls[0][1] as (
      status: string
    ) => void;

    appStateHandler("background");
    expect(mockYtdlp.getState).toHaveBeenCalledTimes(callsSoFar);

    appStateHandler("active");
    await flushPromises();
    expect(mockYtdlp.getState).toHaveBeenCalledTimes(callsSoFar + 1);
  });

  it("removes both the native listener and the AppState listener on unsubscribe", async () => {
    const removeNative = jest.fn();
    const removeAppState = jest.fn();
    mockYtdlp.addListener.mockReturnValueOnce({ remove: removeNative });
    (AppState.addEventListener as jest.Mock).mockReturnValueOnce({ remove: removeAppState });

    const downloader = freshDownloader();
    const unsubscribe = downloader.subscribe(jest.fn());
    await flushPromises();
    unsubscribe();

    expect(removeNative).toHaveBeenCalledTimes(1);
    expect(removeAppState).toHaveBeenCalledTimes(1);
  });

  it("ignores the initial getState() result if unsubscribed before it resolves (race guard)", async () => {
    let resolveGetState!: (value: NativeState) => void;
    mockYtdlp.getState.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveGetState = resolve;
      })
    );
    const downloader = freshDownloader();
    const listener = jest.fn();
    const unsubscribe = downloader.subscribe(listener);
    unsubscribe();
    resolveGetState({ setup: { phase: "ready", message: "", messageParams: null, ytdlpVersion: null }, jobs: [] });
    await flushPromises();

    expect(listener).not.toHaveBeenCalled();
  });
});

describe("several subscribers", () => {
  const report: NativeState = { setup: { phase: "ready", message: "", messageParams: null, ytdlpVersion: null }, jobs: [nativeJob()] };
  const emit = (call = 0) => (mockYtdlp.addListener.mock.calls[call][1] as (state: NativeState) => void)(report);

  it("share one native and one AppState listener, and each event is converted once", async () => {
    const downloader = freshDownloader();
    const first = jest.fn();
    const second = jest.fn();
    downloader.subscribe(first);
    downloader.subscribe(second);
    await flushPromises();
    first.mockClear();
    second.mockClear();

    emit();

    expect(mockYtdlp.addListener).toHaveBeenCalledTimes(1);
    expect(AppState.addEventListener).toHaveBeenCalledTimes(1);
    expect(second.mock.lastCall![0]).toBe(first.mock.lastCall![0]);
    expect(second.mock.lastCall![1]).toBe(first.mock.lastCall![1]);
  });

  it("all get the current state when the app becomes active again", async () => {
    const downloader = freshDownloader();
    const first = jest.fn();
    const second = jest.fn();
    downloader.subscribe(first);
    downloader.subscribe(second);
    await flushPromises();
    first.mockClear();
    second.mockClear();
    mockYtdlp.getState.mockClear();

    (AppState.addEventListener as jest.Mock).mock.calls[0][1]("active");
    await flushPromises();

    expect(mockYtdlp.getState).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("detach with the last one only, and attach again for the next", () => {
    const remove = jest.fn();
    mockYtdlp.addListener.mockReturnValueOnce({ remove });
    const downloader = freshDownloader();
    const first = downloader.subscribe(jest.fn());
    const second = downloader.subscribe(jest.fn());

    first();
    first();
    expect(remove).not.toHaveBeenCalled();
    second();
    second();
    expect(remove).toHaveBeenCalledTimes(1);

    downloader.subscribe(jest.fn());
    expect(mockYtdlp.addListener).toHaveBeenCalledTimes(2);
  });

  it("count the same function twice", async () => {
    const downloader = freshDownloader();
    const listener = jest.fn();
    const unsubscribe = downloader.subscribe(listener);
    downloader.subscribe(listener);
    await flushPromises();
    listener.mockClear();

    emit();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    unsubscribe();
    listener.mockClear();
    emit();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("may unsubscribe and subscribe while an event is delivered", async () => {
    const downloader = freshDownloader();
    const added = jest.fn();
    const removed = jest.fn();
    const last = jest.fn();
    let isChanging = false;
    const unsubscribeFirst = downloader.subscribe(() => {
      if (!isChanging) return;
      isChanging = false;
      unsubscribeFirst();
      unsubscribeRemoved();
      downloader.subscribe(added);
    });
    const unsubscribeRemoved = downloader.subscribe(removed);
    downloader.subscribe(last);
    await flushPromises();
    removed.mockClear();
    last.mockClear();

    isChanging = true;
    emit();

    expect(removed).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
    expect(added).not.toHaveBeenCalled();
    await flushPromises();
    expect(added).toHaveBeenCalledTimes(1);
  });
});

describe("live streams", () => {
  it.each([["downloading", 5], ["converting", null]] as const)("while %s, the recording runs since %s", async (phase, recordingSince) => {
    mockYtdlp.getState.mockResolvedValueOnce({
      setup: { phase: "ready", message: "", messageParams: null, ytdlpVersion: null },
      jobs: [nativeJob({ id: "a", phase, isLive: true, startedAt: 5 })],
    });
    const listener = jest.fn();
    freshDownloader().subscribe(listener);
    await flushPromises();
    expect(listener.mock.lastCall![0][0].recordingSince).toBe(recordingSince);
  });
});

describe("enqueue", () => {
  it("initializes then forwards the request, defaulting missing fields to null", async () => {
    const downloader = freshDownloader();
    const id = await downloader.enqueue({ url: "u", format: "video", quality: "1080" });

    expect(mockYtdlp.initialize).toHaveBeenCalledTimes(1);
    expect(mockYtdlp.enqueue).toHaveBeenCalledWith({
      url: "u",
      format: "video",
      quality: "1080",
      groupId: null,
      groupTitle: null,
      title: null,
      thumbnail: null,
      uploader: null,
      duration: null,
      uploadDate: null,
      playsEverywhere: false,
      skipSegments: [],
      nameParts: ["title"],
      position: null,
      subfolder: null,
      audioLanguage: null,
      startAt: null,
      isPrivate: false,
      splitChapters: false,
      clip: null,
      subtitleLanguage: null,
      evenLoudness: false,
      asGif: false,
      isLive: false,
    });
    expect(id).toBe("native-job-id");
  });

  it("forwards the playlist and what is already known of the video", async () => {
    const downloader = freshDownloader();
    await downloader.enqueue({
      url: "u",
      format: "audio",
      quality: "320",
      groupId: "g1",
      groupTitle: "Playlist",
      title: "Song",
      thumbnail: "https://i/t.jpg",
      uploader: "Band",
      durationSeconds: 61,
      uploadDate: "20261224",
    });

    expect(mockYtdlp.enqueue).toHaveBeenCalledWith({
      startAt: null,
      uploadDate: "20261224",
      playsEverywhere: false,
      skipSegments: [],
      nameParts: ["title"],
      position: null,
      subfolder: null,
      audioLanguage: null,
      isPrivate: false,
      splitChapters: false,
      clip: null,
      subtitleLanguage: null,
      evenLoudness: false,
      asGif: false,
      isLive: false,
      url: "u",
      format: "audio",
      quality: "320",
      groupId: "g1",
      groupTitle: "Playlist",
      title: "Song",
      thumbnail: "https://i/t.jpg",
      uploader: "Band",
      duration: 61,
    });
  });
});

describe("splitting and tags", () => {
  it("gives the tracks of a split download a folder of their own", async () => {
    const downloader = freshDownloader({ hasPlaylistFolders: true });
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", title: "Mix", splitChapters: true });
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ splitChapters: true, subfolder: "Mix" }));
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", title: "Mix" });
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ splitChapters: false, subfolder: null }));
  });

  it("reads and replaces the tags of the finished file", async () => {
    const downloader = freshDownloader();
    const tags = { title: "T", artist: "A", album: "B" };
    mockYtdlp.readTags.mockResolvedValueOnce(tags);
    await expect(downloader.readTags(jobState())).resolves.toEqual(tags);
    await downloader.writeTags(jobState(), tags);
    expect(mockYtdlp.writeTags).toHaveBeenCalledWith("/cache/My Video.mp3", "T", "A", "B");
  });
});

describe("playlist options", () => {
  const entry = { url: "u", format: "audio", quality: "320", groupTitle: "Mix", playlistPosition: "03" } as const;

  it("numbers the entry and gives the playlist a folder only if the settings say so", async () => {
    await freshDownloader().enqueue(entry);
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ position: null, subfolder: null }));
    await freshDownloader({ isNumberingPlaylists: true, hasPlaylistFolders: true }).enqueue(entry);
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ position: "03", subfolder: "Mix" }));
  });

  it("saves into the folder of the request, unless the playlist has its own", async () => {
    await freshDownloader().enqueue({ ...entry, subfolder: "Auto" });
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ subfolder: "Auto" }));
    await freshDownloader({ hasPlaylistFolders: true }).enqueue({ ...entry, subfolder: "Auto" });
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ subfolder: "Mix" }));
  });

  it("does not convert for other players what becomes a GIF", async () => {
    await freshDownloader({ playsEverywhere: true }).enqueue({ ...entry, asGif: true });
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ asGif: true, playsEverywhere: false }));
  });

  it("cuts no segments out of a part", async () => {
    await freshDownloader({ isSkippingSegments: true }).enqueue({ ...entry, clip: { start: 5, end: 10 } });
    expect(mockYtdlp.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ clip: { start: 5, end: 10 }, skipSegments: [] }));
  });

  it("saves into the folder the download was started with", async () => {
    const downloader = freshDownloader();
    await downloader.saveToDownloads!(jobState({ result: "/cache/Song.mp3", ext: "mp3", subfolder: "Mix" }));
    expect(mockYtdlp.saveJob).toHaveBeenCalledWith("j1", "Song.mp3");
  });
});

describe("what belongs to one download", () => {
  const request = { url: "u", format: "audio", quality: "320" } as const;
  const lastRequest = () => mockYtdlp.enqueue.mock.lastCall![0];

  it("is listed while yt-dlp is still being prepared", async () => {
    mockYtdlp.initialize.mockReturnValueOnce(new Promise(() => {}));
    expect(await freshDownloader().enqueue(request)).toBe("native-job-id");
  });

  it("passes on the chosen sound", async () => {
    await freshDownloader().enqueue({ ...request, audioLanguage: "de" });
    expect(lastRequest()).toMatchObject({ audioLanguage: "de", isPrivate: false });
  });

  it("is private by the switch or because it was before", async () => {
    await freshDownloader({ isPrivate: true }).enqueue(request);
    expect(lastRequest()).toMatchObject({ isPrivate: true });
    await freshDownloader().enqueue({ ...request, isPrivate: true });
    expect(lastRequest()).toMatchObject({ isPrivate: true });
  });
});

it("asks native for the space and for the name of a language", async () => {
  const downloader = freshDownloader();
  expect(await downloader.getStorage()).toEqual({ usedMB: 1, freeMB: 2 });
  expect(downloader.getLanguageName("fr")).toMatch(/^fr in /);
});

describe("setup retry", () => {
  it("tries again after a failure, and not after a success", async () => {
    mockYtdlp.initialize.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    const downloader = freshDownloader();
    // Listed all the same, native then reports the failure with the download.
    await expect(downloader.enqueue({ url: "u", format: "audio", quality: "320" })).resolves.toBe("native-job-id");
    await flushPromises();
    await downloader.retrySetup!();
    await downloader.retrySetup!();
    await downloader.retrySetup!();
    expect(mockYtdlp.initialize).toHaveBeenCalledTimes(3);
  });
});

describe("getVideoInfo", () => {
  it("looks the link up, with or without a signal", async () => {
    const downloader = freshDownloader();
    await expect(downloader.getVideoInfo!("u")).resolves.toMatchObject({ title: "Song" });
    await downloader.getVideoInfo!("u", new AbortController().signal);
    expect(mockYtdlp.getVideoInfo.mock.calls).toEqual([
      ["u", "preview-1"],
      ["u", "preview-2"],
    ]);
  });

  it("reads what the source offers", async () => {
    mockYtdlp.getVideoInfo.mockResolvedValueOnce({ title: "Song", formats: '[{"vcodec":"vp9"}]' });
    await expect(freshDownloader().getVideoInfo!("u")).resolves.toEqual({ title: "Song", formats: [{ vcodec: "vp9" }] });
  });

  it("ends the running lookup when the link changes, even if that fails", async () => {
    mockYtdlp.cancelLookup.mockRejectedValueOnce(new Error("gone"));
    const downloader = freshDownloader();
    const controller = new AbortController();
    await downloader.getVideoInfo!("u", controller.signal);
    controller.abort();
    expect(mockYtdlp.cancelLookup).toHaveBeenCalledWith("preview-1");
    await flushPromises();
  });

  it("does not start a lookup nobody waits for any more", async () => {
    const downloader = freshDownloader();
    const controller = new AbortController();
    const lookup = downloader.getVideoInfo!("u", controller.signal);
    controller.abort();
    await expect(lookup).rejects.toThrow("aborted");
    expect(mockYtdlp.getVideoInfo).not.toHaveBeenCalled();
  });
});

describe("getPlaylistInfo", () => {
  it("initializes then forwards to the native module", async () => {
    const downloader = freshDownloader();
    await downloader.getPlaylistInfo("u", 5);

    expect(mockYtdlp.initialize).toHaveBeenCalledTimes(1);
    expect(mockYtdlp.getPlaylistInfo).toHaveBeenCalledWith("u", 5);
  });

  it("does the same for a search", async () => {
    expect(await freshDownloader().search("soundcloud", "a song")).toEqual([]);
    expect(mockYtdlp.initialize).toHaveBeenCalledTimes(1);
    expect(mockYtdlp.search).toHaveBeenCalledWith("soundcloud", "a song");
  });
});

describe("cancel", () => {
  it("fires Ytdlp.cancel and returns immediately without throwing", () => {
    const downloader = freshDownloader();
    expect(() => downloader.cancel("job-1")).not.toThrow();
    expect(mockYtdlp.cancel).toHaveBeenCalledWith("job-1");
  });

  it("swallows a rejection from Ytdlp.cancel", async () => {
    mockYtdlp.cancel.mockRejectedValueOnce(new Error("nope"));
    const downloader = freshDownloader();
    expect(() => downloader.cancel("job-1")).not.toThrow();
    await flushPromises();
  });
});

describe("removeJob", () => {
  it("fires Ytdlp.removeIfFinished and returns immediately without throwing", () => {
    const downloader = freshDownloader();
    expect(() => downloader.removeJob("job-1")).not.toThrow();
    expect(mockYtdlp.removeIfFinished).toHaveBeenCalledWith("job-1");
  });

  it("swallows a rejection from Ytdlp.removeIfFinished", async () => {
    mockYtdlp.removeIfFinished.mockRejectedValueOnce(new Error("nope"));
    const downloader = freshDownloader();
    expect(() => downloader.removeJob("job-1")).not.toThrow();
    await flushPromises();
  });
});

describe("getDebugLogFileUri", () => {
  it("prefixes a bare path with file://", async () => {
    mockYtdlp.getDebugLogFile.mockResolvedValueOnce("/cache/log.txt");
    const downloader = freshDownloader();
    await expect(downloader.getDebugLogFileUri!()).resolves.toBe("file:///cache/log.txt");
  });

  it("leaves an already-prefixed file:// URI unchanged", async () => {
    mockYtdlp.getDebugLogFile.mockResolvedValueOnce("file:///cache/log.txt");
    const downloader = freshDownloader();
    await expect(downloader.getDebugLogFileUri!()).resolves.toBe("file:///cache/log.txt");
  });
});

describe("the log and yt-dlp itself", () => {
  it("saves the log like a finished file", async () => {
    await freshDownloader().saveDebugLog!();
    expect(mockYtdlp.saveToDownloads).toHaveBeenLastCalledWith("/cache/ytdlp-debug-log.txt", "reaper-log.txt", "text/plain", null);
  });

  it("tells the version and updates it", async () => {
    const downloader = freshDownloader();
    expect(await downloader.getEngineStatus()).toMatchObject({ version: "2026.12.12", updatedAt: null, errorKey: undefined });
    expect(await downloader.updateEngine()).toMatchObject({ version: "2026.12.31", updatedAt: 1 });
  });

  it("passes on why an update failed", async () => {
    mockYtdlp.updateEngine.mockResolvedValueOnce({ version: "1", updatedAt: null, error: "errors.engineUpdateFailed", errorParams: { raw: "offline" } });
    expect(await freshDownloader().updateEngine()).toMatchObject({ version: "1", errorKey: "errors.engineUpdateFailed", errorParams: { raw: "offline" } });
  });
});

describe("saveToDownloads", () => {
  it("no-ops when the job has no result yet", async () => {
    const downloader = freshDownloader();
    await downloader.saveToDownloads!(jobState({ result: null }));
    expect(mockYtdlp.saveJob).not.toHaveBeenCalled();
  });

  it("saves a job under the name of its file", async () => {
    const downloader = freshDownloader();
    await downloader.saveToDownloads!(jobState({ result: "/cache/My Video.mp3", ext: "mp3" }));
    expect(mockYtdlp.saveJob).toHaveBeenCalledWith("j1", "My Video.mp3");
  });

  it("keeps the extension of a video", async () => {
    const downloader = freshDownloader();
    await downloader.saveToDownloads!(jobState({ result: "/cache/Clip.mp4", ext: "mp4" }));
    expect(mockYtdlp.saveJob).toHaveBeenCalledWith("j1", "Clip.mp4");
  });

  it("derives the filename from a backslash-separated (Windows-style) path", async () => {
    const downloader = freshDownloader();
    await downloader.saveToDownloads!(jobState({ result: "C:\\cache\\Song.mp3", ext: "mp3" }));
    expect(mockYtdlp.saveJob).toHaveBeenCalledWith("j1", "Song.mp3");
  });

  it("uses the sanitized override filename (keeping the real extension) when one is given", async () => {
    const downloader = freshDownloader();
    await downloader.saveToDownloads!(jobState({ result: "/cache/My Video.mp3", ext: "mp3" }), "Re/named:Title");
    expect(mockYtdlp.saveJob).toHaveBeenCalledWith("j1", "RenamedTitle.mp3");
  });
});

describe("pickDownloadsFolder", () => {
  it("returns the picked folder's display name", async () => {
    mockYtdlp.pickDownloadsFolder.mockResolvedValueOnce("MyDownloads");
    const downloader = freshDownloader();
    await expect(downloader.pickDownloadsFolder!()).resolves.toBe("MyDownloads");
  });

  it("returns null when the user cancelled", async () => {
    mockYtdlp.pickDownloadsFolder.mockResolvedValueOnce(null);
    const downloader = freshDownloader();
    await expect(downloader.pickDownloadsFolder!()).resolves.toBeNull();
  });
});

describe("getDownloadsFolderName", () => {
  it("returns the currently picked folder's display name", async () => {
    mockYtdlp.getDownloadsFolderName.mockResolvedValueOnce("MyDownloads");
    const downloader = freshDownloader();
    await expect(downloader.getDownloadsFolderName!()).resolves.toBe("MyDownloads");
  });

  it("returns null when using the default public Downloads folder", async () => {
    mockYtdlp.getDownloadsFolderName.mockResolvedValueOnce(null);
    const downloader = freshDownloader();
    await expect(downloader.getDownloadsFolderName!()).resolves.toBeNull();
  });
});

describe("resetDownloadsFolder", () => {
  it("resets the native folder preference", async () => {
    const downloader = freshDownloader();
    await downloader.resetDownloadsFolder!();
    expect(mockYtdlp.resetDownloadsFolder).toHaveBeenCalled();
  });
});

describe("importCookies / getCookiesStatus / clearCookies", () => {
  it("importCookies forwards the cookies text to the native module", async () => {
    const downloader = freshDownloader();
    await downloader.importCookies("# Netscape HTTP Cookie File\n");
    expect(mockYtdlp.importCookies).toHaveBeenCalledWith("# Netscape HTTP Cookie File\n");
  });

  it("getCookiesStatus reports present with no date when cookies are stored", async () => {
    mockYtdlp.getCookieSites.mockResolvedValueOnce(["x.com"]);
    const downloader = freshDownloader();
    await expect(downloader.getCookiesStatus()).resolves.toEqual({ present: true, sites: ["x.com"], updatedAt: null });
  });

  it("getCookiesStatus reports absent when no cookies are stored", async () => {
    mockYtdlp.getCookieSites.mockResolvedValueOnce([]);
    const downloader = freshDownloader();
    await expect(downloader.getCookiesStatus()).resolves.toEqual({ present: false, sites: [], updatedAt: null });
  });

  it("clearCookies removes the stored cookies file", async () => {
    const downloader = freshDownloader();
    await downloader.clearCookies();
    expect(mockYtdlp.clearCookies).toHaveBeenLastCalledWith(null);
    await downloader.clearCookies("x.com");
    expect(mockYtdlp.clearCookies).toHaveBeenLastCalledWith("x.com");
  });
});

describe("getPlaylistInfo errors", () => {
  it("translates a lookup timeout", async () => {
    mockYtdlp.getPlaylistInfo.mockRejectedValueOnce(new Error("Call failed: errors.lookupTimedOut"));
    let downloader!: ReturnType<typeof freshDownloader>;
    jest.isolateModules(() => {
      (require("../../i18n") as typeof import("../../i18n")).initI18n("de");
      downloader = (require("../../downloader/index.native") as typeof import("../../downloader/index.native")).downloader;
    });
    await expect(downloader.getPlaylistInfo("u", 1)).rejects.toThrow("Die Quelle antwortet nicht.");
  });

  it("passes any other error on", async () => {
    mockYtdlp.getPlaylistInfo.mockRejectedValueOnce(new Error("boom"));
    await expect(freshDownloader().getPlaylistInfo("u", 1)).rejects.toThrow("boom");
  });
});

describe("notification permission", () => {
  it("is asked for with the first download, not on subscribing, and only once", async () => {
    const downloader = freshDownloader();
    mockYtdlp.requestNotificationPermission.mockClear();
    downloader.subscribe(jest.fn());
    expect(mockYtdlp.requestNotificationPermission).not.toHaveBeenCalled();

    await downloader.enqueue({ url: "u", format: "audio", quality: "320" });
    await downloader.enqueue({ url: "u2", format: "audio", quality: "320" });

    expect(mockYtdlp.requestNotificationPermission).toHaveBeenCalledTimes(1);
  });
});

describe("saving without a tap", () => {
  it("is switched in the native module, which does the saving", async () => {
    const downloader = freshDownloader();
    mockYtdlp.getAutoSave.mockResolvedValueOnce(true);
    await expect(downloader.getAutoSave()).resolves.toBe(true);
    await downloader.setAutoSave(false);
    expect(mockYtdlp.setAutoSave).toHaveBeenCalledWith(false);
  });

  it("passes on where a file went, or why it could not be saved", async () => {
    mockYtdlp.getState.mockResolvedValueOnce({
      setup: { phase: "ready", message: "", messageParams: null, ytdlpVersion: null },
      jobs: [
        nativeJob({ id: "a", savedTo: { folder: "Musik" } }),
        nativeJob({ id: "b", saveError: "errors.raw", saveErrorParams: { raw: "disk full" } }),
      ],
    });
    const listener = jest.fn();
    freshDownloader().subscribe(listener);
    await flushPromises();
    expect(listener.mock.calls[0][0]).toMatchObject([
      { savedTo: { folder: "Musik" } },
      { saveErrorKey: "errors.raw", saveErrorParams: { raw: "disk full" } },
    ]);
  });
});

describe("saveSubtitles", () => {
  it.each([
    ["AC/DC", "ACDC"],
    [null, "subtitles"],
  ])("names the file after the title (%s)", async (title, filename) => {
    await freshDownloader().saveSubtitles({ url: "u", title }, "de");
    expect(mockYtdlp.saveSubtitles).toHaveBeenLastCalledWith("u", "de", filename);
  });
});

describe("saveThumbnail", () => {
  it.each([
    ["AC/DC", "ACDC"],
    [null, "thumbnail"],
  ])("names the picture after the title (%s)", async (title, filename) => {
    await freshDownloader().saveThumbnail({ url: "u", thumbnail: "https://i/x.jpg", title });
    expect(mockYtdlp.saveThumbnail).toHaveBeenLastCalledWith("https://i/x.jpg", filename);
  });
});

describe("scheduled downloads", () => {
  it("forwards the start time, and a later change of it", async () => {
    const downloader = freshDownloader();
    await downloader.enqueue({ url: "u", format: "audio", quality: "320", startAt: 5 });
    expect(mockYtdlp.enqueue).toHaveBeenCalledWith(expect.objectContaining({ startAt: 5 }));
    await downloader.schedule("a", null);
    expect(mockYtdlp.schedule).toHaveBeenCalledWith("a", null);
  });
});

describe("pause, resume and moveToFront", () => {
  it("are passed on to the native queue", async () => {
    const downloader = freshDownloader();
    await downloader.pause("a");
    await downloader.resume("b");
    await downloader.moveToFront("c");
    expect(mockYtdlp.pause).toHaveBeenCalledWith("a");
    expect(mockYtdlp.resume).toHaveBeenCalledWith("b");
    expect(mockYtdlp.moveToFront).toHaveBeenCalledWith("c");
  });
});

it("the limit to Wi-Fi and the clean-up are kept natively", async () => {
  const downloader = freshDownloader();
  mockYtdlp.getWifiOnly.mockResolvedValueOnce(true);
  mockYtdlp.getKeepDays.mockResolvedValueOnce(30);
  await expect(downloader.getWifiOnly!()).resolves.toBe(true);
  await expect(downloader.getKeepDays!()).resolves.toBe(30);
  await downloader.setWifiOnly!(false);
  await downloader.setKeepDays!(7);
  await downloader.allowMobileData!("a");
  expect(mockYtdlp.setWifiOnly).toHaveBeenCalledWith(false);
  expect(mockYtdlp.setKeepDays).toHaveBeenCalledWith(7);
  expect(mockYtdlp.allowMobileData).toHaveBeenCalledWith("a");
});

describe("files and the queue on Android", () => {
  it("saves what is not saved yet, past one that does not work", async () => {
    mockYtdlp.saveJob.mockRejectedValueOnce(new Error("errors.fileGone"));
    await freshDownloader().saveAll([jobState({ id: "a" }), jobState({ id: "b", savedTo: { folder: null } }), jobState({ id: "c" })]);
    expect(mockYtdlp.saveJob.mock.calls.slice(-2)).toEqual([["a", null], ["c", null]]);
  });

  it("opens the file of a download and a saved copy", async () => {
    const downloader = freshDownloader();
    await downloader.openFile(jobState({ result: "/cache/a.mp3", ext: "mp3" }));
    expect(mockYtdlp.openFile).toHaveBeenLastCalledWith("/cache/a.mp3", "audio/mpeg");
    mockYtdlp.openFile.mockRejectedValueOnce(new Error("errors.savedFileGone"));
    await expect(downloader.openSavedFile!("content://1", "mp4")).rejects.toThrow();
    expect(mockYtdlp.openFile).toHaveBeenLastCalledWith("content://1", "video/mp4");
  });

  it("passes on the copied link and the number of downloads at once", async () => {
    const downloader = freshDownloader();
    expect(await downloader.getLinkCopiedAt!()).toBeNull();
    expect(await downloader.getParallelDownloads()).toBe(2);
    await downloader.setParallelDownloads(3);
    expect(mockYtdlp.setParallelDownloads).toHaveBeenCalledWith(3);
  });
});

describe("subscriptions", () => {
  it("hands them to the native module and answers with the list", async () => {
    const downloader = freshDownloader();
    mockYtdlp.getSubscriptions.mockResolvedValue([]);
    const list = { subscriptions: [], folder: null };

    expect(await downloader.getSubscriptions()).toEqual(list);
    expect(await downloader.follow("u", "audio", "320")).toEqual(list);
    expect(mockYtdlp.follow).toHaveBeenCalledWith(expect.objectContaining({ url: "u", format: "audio", nameParts: ["title"] }));
    await downloader.changeSubscription("a", { isPaused: true });
    expect(mockYtdlp.changeSubscription).toHaveBeenLastCalledWith("a", true, null, null);
    await downloader.changeSubscription("a", { format: "video", quality: "720" });
    expect(mockYtdlp.changeSubscription).toHaveBeenLastCalledWith("a", null, "video", "720");
    expect(await downloader.checkSubscription("a")).toEqual(list);
    expect(await downloader.unfollow("a")).toEqual(list);
  });
});
