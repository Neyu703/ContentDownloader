import { loadJob } from "../../downloader/jobStore.web";
import type { Downloader, JobState } from "../../downloader/types";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
const mockStartBrowserDownload = jest.fn();
jest.mock("../../lib/startBrowserDownload.web", () => ({ startBrowserDownload: mockStartBrowserDownload }));

const KEY = "contentdownloader.job.";

/** Like the browser's: the stored keys are own properties, everything else is not. */
class FakeStorage {
  [key: string]: unknown;
}
Object.defineProperties(FakeStorage.prototype, {
  getItem: { value(this: FakeStorage, key: string) { return this[key] ?? null; } },
  setItem: { value(this: FakeStorage, key: string, value: string) { this[key] = value; } },
  removeItem: { value(this: FakeStorage, key: string) { delete this[key]; } },
});

let storage: FakeStorage;
const fetchMock = jest.fn();

/** What a page sees right after it was loaded. */
async function openPage(options: { isAutoSaveOn?: boolean } = {}) {
  let downloader!: Downloader;
  jest.isolateModules(() => {
    (require("../../i18n") as typeof import("../../i18n")).initI18n("de");
    downloader = (require("../../downloader/index.web") as typeof import("../../downloader/index.web")).downloader;
  });
  await downloader.setAutoSave(options.isAutoSaveOn ?? false);
  const listener = jest.fn();
  downloader.subscribe(listener);
  return { downloader, listener, jobs: (): JobState[] => listener.mock.calls.at(-1)![0] };
}

function job(overrides: Partial<JobState> = {}): JobState {
  return {
    id: "a",
    url: "https://youtu.be/a",
    format: "audio",
    quality: "320",
    phase: "done",
    title: "Song",
    progress: 100,
    etaSeconds: null,
    lastLine: "",
    result: "http://localhost:3001/api/download/r1?name=Song",
    ext: "mp3",
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  };
}

const keep = (...jobs: JobState[]) => jobs.forEach((kept) => (storage[KEY + kept.id] = JSON.stringify(kept)));
const kept = (id: string): JobState | null => JSON.parse((storage[KEY + id] as string | undefined) ?? "null");
const answer = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
const DONE = { stage: "done", resultId: "r1", title: "Song", ext: "mp3" };

beforeEach(() => {
  jest.useFakeTimers();
  storage = new FakeStorage();
  Object.assign(globalThis, { window: Object.assign(globalThis.window ?? {}, { localStorage: storage }) });
  global.fetch = fetchMock.mockReset().mockResolvedValue(answer({}));
  mockStartBrowserDownload.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

it("downloads several files as one ZIP under their names, and marks them as saved", async () => {
  Object.assign(globalThis.window, { location: { href: "http://localhost:3001/" } });
  keep(job(), job({ id: "b", result: "/api/download/r2?name=Other%20song" }));
  fetchMock.mockResolvedValue(answer({ id: "zip-1" }));
  const { downloader, jobs } = await openPage();
  await downloader.saveAsZip!(jobs(), "My mix");
  const [, { body }] = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/api/zip"))!;
  expect(JSON.parse(body)).toEqual({ files: [{ id: "r1", name: "Song" }, { id: "r2", name: "Other song" }] });
  expect(mockStartBrowserDownload).toHaveBeenCalledWith(expect.stringContaining("/api/download/zip-1?name=My%20mix"));
  expect(jobs().map(({ savedTo }) => savedTo)).toEqual([{ folder: null }, { folder: null }]);
});

it("shows the files that the server left out of the ZIP as expired, and not as saved", async () => {
  Object.assign(globalThis.window, { location: { href: "http://localhost:3001/" } });
  keep(job(), job({ id: "b", result: "/api/download/r2?name=Gone", createdAt: 3 }));
  fetchMock.mockResolvedValue(answer({ id: "zip-1", count: 1, ids: ["r1"] }));
  const { downloader, jobs } = await openPage();
  await downloader.saveAsZip!(jobs(), "My mix");
  expect(jobs()).toMatchObject([
    { id: "a", phase: "done", savedTo: { folder: null } },
    { id: "b", phase: "error", errorKey: "errors.fileExpired" },
  ]);
  expect(jobs()[1].savedTo).toBeUndefined();
});

describe("downloads after a reload", () => {
  it("asks again for one whose server was gone, as it takes its downloads up after a restart", async () => {
    keep(job({ phase: "error", result: null, errorKey: "errors.serverUnreachable" }));
    fetchMock.mockResolvedValue(answer(DONE));
    const { jobs } = await openPage();
    expect(jobs()[0]).toMatchObject({ phase: "queued", errorKey: undefined });
    await jest.advanceTimersByTimeAsync(600);
    expect(jobs()[0].phase).toBe("done");
  });

  it("shows finished and failed ones, marked as already over", async () => {
    keep(job(), job({ id: "b", format: "video", phase: "error", errorKey: "errors.raw", result: null, ext: null, createdAt: 3 }));
    const { jobs } = await openPage();
    expect(jobs()).toMatchObject([
      { id: "a", phase: "done", isFromLastRun: true },
      { id: "b", phase: "error", isFromLastRun: true },
    ]);
  });

  it("goes on following those that are still running", async () => {
    keep(job({ phase: "downloading", result: null, ext: null }));
    const { jobs } = await openPage();
    fetchMock.mockResolvedValueOnce(answer(DONE));
    await jest.advanceTimersByTimeAsync(600);
    expect(jobs()[0]).toMatchObject({ phase: "done", isFromLastRun: false });
    expect(kept("a")?.phase).toBe("done");
  });

  it("offers another try for one the server lost in a restart", async () => {
    keep(job({ phase: "downloading", result: null, ext: null }));
    const { jobs } = await openPage();
    fetchMock.mockResolvedValueOnce(answer({ errorKey: "errors.jobNotFound" }, 404));
    await jest.advanceTimersByTimeAsync(600);
    expect(jobs()[0]).toMatchObject({ phase: "error", errorKey: "errors.interrupted" });
  });

  it("marks files the server has dropped as expired", async () => {
    keep(job(), job({ id: "b", createdAt: 3 }));
    fetchMock.mockResolvedValueOnce(answer({}, 404));
    const { jobs } = await openPage();
    await jest.advanceTimersByTimeAsync(0);
    expect(jobs()).toMatchObject([{ phase: "error", errorKey: "errors.fileExpired" }, { phase: "done" }]);
    expect(kept("a")?.phase).toBe("error");
  });

  it("stops asking for files when there is no server", async () => {
    keep(job(), job({ id: "b" }));
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { jobs } = await openPage();
    await jest.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(jobs().map(({ phase }) => phase)).toEqual(["done", "done"]);
  });

  it("restores once, however many parts of the page listen", async () => {
    keep(job());
    const { downloader } = await openPage();
    downloader.removeJob("a");
    const second = jest.fn();
    downloader.subscribe(second);
    expect(second).toHaveBeenLastCalledWith([], expect.anything());
    expect(kept("a")).toBeNull();
  });

  it("forgets a cancelled download", async () => {
    keep(job({ phase: "queued", result: null, ext: null }));
    const { downloader } = await openPage();
    downloader.cancel("a");
    expect(kept("a")).toBeNull();
  });

  it("skips what it cannot read and what belongs to other parts of the app", async () => {
    keep(job());
    storage[`${KEY}broken`] = "{";
    storage[`${KEY}number`] = "3";
    storage[`${KEY}null`] = "null";
    storage[`${KEY}noFile`] = JSON.stringify(job({ id: "noFile", result: null }));
    storage["contentdownloader.theme"] = "dark";
    const { jobs } = await openPage();
    expect(jobs().map(({ id }) => id)).toEqual(["a"]);
  });

  it("knows nothing of a download that was never stored", () => {
    expect(loadJob("missing")).toBeNull();
  });

  it("starts empty where the browser blocks its storage", async () => {
    Object.defineProperty(globalThis.window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    const { jobs } = await openPage();
    expect(jobs()).toEqual([]);
    Object.defineProperty(globalThis.window, "localStorage", { configurable: true, writable: true, value: storage });
  });
});

describe("saving without a tap", () => {
  async function finishDownload(isAutoSaveOn: boolean, beforeDone: () => void = () => {}) {
    const page = await openPage({ isAutoSaveOn });
    fetchMock.mockResolvedValueOnce(answer({ service: "content-downloader-server" })).mockResolvedValueOnce(answer({ jobId: "a" }));
    await page.downloader.enqueue({ url: "https://youtu.be/a", format: "audio", quality: "320" });
    beforeDone();
    fetchMock.mockResolvedValueOnce(answer(DONE));
    await jest.advanceTimersByTimeAsync(600);
    return page;
  }

  it("hands the finished file to the browser and says so", async () => {
    const { jobs } = await finishDownload(true);
    expect(mockStartBrowserDownload).toHaveBeenCalledWith("http://localhost:3001/api/download/r1?name=Song");
    expect(jobs()[0].savedTo).toEqual({ folder: null });
    expect(kept("a")?.savedTo).toEqual({ folder: null });
  });

  it("saves a file only once when several tabs follow the download", async () => {
    const { downloader, jobs } = await openPage({ isAutoSaveOn: true });
    fetchMock.mockResolvedValueOnce(answer({ service: "content-downloader-server" })).mockResolvedValueOnce(answer({ jobId: "a" }));
    await downloader.enqueue({ url: "https://youtu.be/a", format: "audio", quality: "320" });
    downloader.subscribe((list) => {
      // The other tab writes between this one's last write and its look at the setting.
      if (list[0].phase === "done") keep({ ...list[0], savedTo: { folder: null } });
    });
    fetchMock.mockResolvedValueOnce(answer(DONE));
    await jest.advanceTimersByTimeAsync(600);
    expect(jobs()[0].phase).toBe("done");
    expect(mockStartBrowserDownload).not.toHaveBeenCalled();
  });

  it("does not save what was removed the moment it finished", async () => {
    const { downloader } = await openPage({ isAutoSaveOn: true });
    fetchMock.mockResolvedValueOnce(answer({ service: "content-downloader-server" })).mockResolvedValueOnce(answer({ jobId: "a" }));
    await downloader.enqueue({ url: "https://youtu.be/a", format: "audio", quality: "320" });
    downloader.subscribe((list) => {
      if (list[0]?.phase === "done") downloader.removeJob("a");
    });
    fetchMock.mockResolvedValueOnce(answer(DONE));
    await jest.advanceTimersByTimeAsync(600);
    expect(mockStartBrowserDownload).not.toHaveBeenCalled();
  });

  it("leaves the file alone when it is off", async () => {
    const { jobs } = await finishDownload(false);
    expect(jobs()[0].phase).toBe("done");
    expect(mockStartBrowserDownload).not.toHaveBeenCalled();
  });
});
