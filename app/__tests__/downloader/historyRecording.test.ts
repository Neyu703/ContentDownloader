import { startHistoryRecording } from "../../downloader/historyRecording";
import { appendHistoryEntries, setHistorySavedUris } from "../../lib/downloadHistory";
import { countDownloads } from "../../lib/statistics";
import type { JobState } from "../../downloader/types";

jest.mock("../../lib/downloadHistory", () => ({ appendHistoryEntries: jest.fn(), setHistorySavedUris: jest.fn() }));

jest.mock("../../lib/statistics", () => ({ countDownloads: jest.fn() }));

let mockDownloader: ReturnType<typeof makeDownloader>;
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

function makeDownloader() {
  let listener: ((jobs: JobState[]) => void) | null = null;
  const unsubscribe = jest.fn();
  const subscribe = jest.fn((l: (jobs: JobState[]) => void) => {
    listener = l;
    return unsubscribe;
  });
  return {
    subscribe,
    unsubscribe,
    push(jobs: JobState[]) {
      listener?.(jobs);
    },
  };
}

function makeJob(overrides: Partial<JobState> = {}): JobState {
  return {
    id: "j1",
    url: "https://youtube.com/watch?v=x",
    format: "audio",
    quality: "320",
    phase: "downloading",
    title: "My Song",
    thumbnail: "https://example.com/thumb.jpg",
    progress: 10,
    etaSeconds: null,
    lastLine: "",
    result: null,
    ext: null,
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

it("counts what it records", () => {
  mockDownloader = makeDownloader();
  startHistoryRecording();
  mockDownloader.push([makeJob({ phase: "done" })]);
  expect(countDownloads).toHaveBeenCalledWith([expect.objectContaining({ id: "j1", format: "audio", quality: "320" })]);
  jest.clearAllMocks();
});

it("leaves out private downloads", () => {
  mockDownloader = makeDownloader();
  startHistoryRecording();
  mockDownloader.push([makeJob({ phase: "done", isPrivate: true })]);
  expect(appendHistoryEntries).not.toHaveBeenCalled();
});

it("leaves out what already ended in an earlier run", () => {
  mockDownloader = makeDownloader();
  startHistoryRecording();
  mockDownloader.push([makeJob({ phase: "done", isFromLastRun: true })]);
  expect(appendHistoryEntries).not.toHaveBeenCalled();
});

beforeEach(() => {
  mockDownloader = makeDownloader();
});

afterEach(() => {
  jest.clearAllMocks();
});

describe("startHistoryRecording", () => {
  it("subscribes to the downloader and returns its unsubscribe function", () => {
    const result = startHistoryRecording();
    expect(mockDownloader.subscribe).toHaveBeenCalled();
    expect(result).toBe(mockDownloader.unsubscribe);
  });

  it("records a job once it reaches phase done", () => {
    startHistoryRecording();
    mockDownloader.push([makeJob({ phase: "done", result: "/cache/song.mp3", ext: "mp3", updatedAt: 3000 })]);
    expect(appendHistoryEntries).toHaveBeenCalledWith([
      {
        id: "j1",
        url: "https://youtube.com/watch?v=x",
        format: "audio",
        quality: "320",
        title: "My Song",
        uploader: null,
        thumbnail: "https://example.com/thumb.jpg",
        result: "/cache/song.mp3",
        ext: "mp3",
        createdAt: 1000,
        completedAt: 3000,
      },
    ]);
  });

  it("records the extras that downloading it again needs", () => {
    startHistoryRecording();
    const extras = { asGif: true, splitChapters: true, audioLanguage: "de", subtitleLanguage: "en", isLive: true };
    mockDownloader.push([makeJob({ phase: "done", ...extras })]);
    expect(appendHistoryEntries).toHaveBeenCalledWith([expect.objectContaining(extras)]);
  });

  it("records several jobs that finish in the same notification as one batched call", () => {
    startHistoryRecording();
    mockDownloader.push([
      makeJob({ id: "a", phase: "done" }),
      makeJob({ id: "b", phase: "done" }),
      makeJob({ id: "c", phase: "downloading" }),
    ]);
    expect(appendHistoryEntries).toHaveBeenCalledTimes(1);
    const [recordedEntries] = (appendHistoryEntries as jest.Mock).mock.calls[0];
    expect(recordedEntries.map((entry: { id: string }) => entry.id)).toEqual(["a", "b"]);
  });

  it("defaults thumbnail to null when the job has none", () => {
    startHistoryRecording();
    mockDownloader.push([makeJob({ phase: "done", thumbnail: undefined })]);
    expect(appendHistoryEntries).toHaveBeenCalledWith([expect.objectContaining({ thumbnail: null })]);
  });

  it("does not call appendHistoryEntries when no job is active", () => {
    startHistoryRecording();
    mockDownloader.push([makeJob({ phase: "downloading" })]);
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });

  it("does not record an errored or cancelled job", () => {
    startHistoryRecording();
    mockDownloader.push([makeJob({ id: "a", phase: "error" }), makeJob({ id: "b", phase: "cancelled" })]);
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });

  it("records a job only once even if the listener fires again while it's still done", () => {
    startHistoryRecording();
    const job = makeJob({ phase: "done" });
    mockDownloader.push([job]);
    mockDownloader.push([job]);
    expect(appendHistoryEntries).toHaveBeenCalledTimes(1);
  });
});

it("records the tracks of a split download as the one download they were", () => {
  startHistoryRecording();
  const track = (id: string) => makeJob({ id, phase: "done", title: id, groupId: "g", groupTitle: "Mix", splitChapters: true });
  mockDownloader.push([track("a"), track("b")]);
  mockDownloader.push([track("a"), track("b"), track("c")]);
  expect(appendHistoryEntries).toHaveBeenCalledTimes(1);
  expect(appendHistoryEntries).toHaveBeenCalledWith([expect.objectContaining({ id: "g", title: "Mix" })]);
});

it("notes where a file was saved, whenever that happens, but only once", () => {
  mockDownloader = makeDownloader();
  startHistoryRecording();
  const done = makeJob({ phase: "done", isFromLastRun: true });
  mockDownloader.push([done, makeJob({ id: "track", phase: "done", groupId: "whole", splitChapters: true, savedTo: { folder: null, uri: "content://t" } })]);
  expect(setHistorySavedUris).not.toHaveBeenCalled();

  const saved = { ...done, savedTo: { folder: null, uri: "content://1" } };
  mockDownloader.push([saved]);
  mockDownloader.push([saved]);
  expect(jest.mocked(setHistorySavedUris).mock.calls).toEqual([[new Map([["j1", "content://1"]])]]);
});
