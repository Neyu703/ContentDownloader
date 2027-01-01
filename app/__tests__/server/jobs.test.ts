import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "jobs-"));
const file = path.join(folder, "data", "jobs.json");
jest.spyOn(process, "cwd").mockReturnValue(folder);
jest.mock("../../server/platforms/registry.js", () => ({ detectPlatform: jest.fn() }));
jest.mock("../../server/log.js", () => ({ log: { info: jest.fn(), warn: jest.fn() } }));

const REQUEST = { url: "u", format: "audio" as const, quality: "320", options: { playsEverywhere: false, skipSegments: [] } };
const DONE = { stage: "done", messageKey: "job.done", progress: 100 } as const;
const HOUR_MS = 3600_000;

/** A server that has just started, with a platform whose downloads never end. */
function startServer() {
  jest.resetModules();
  const { detectPlatform } = require("../../server/platforms/registry.js") as { detectPlatform: jest.Mock };
  const download = jest.fn((..._args: unknown[]) => new Promise<never>(() => {}));
  const platform = { download, describeError: jest.fn() };
  detectPlatform.mockImplementation((url: string) => (url === "gone" ? null : platform));
  return {
    download,
    platform: platform as never,
    log: (require("../../server/log.js") as { log: { info: jest.Mock; warn: jest.Mock } }).log,
    ...(require("../../server/jobs.js") as typeof import("../../server/jobs.js")),
    ...(require("../../server/jobStore.js") as typeof import("../../server/jobStore.js")),
  };
}

const saved = () => jest.advanceTimersByTime(200);

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  fs.rmSync(path.join(folder, "data"), { recursive: true, force: true });
});
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

it("goes on with interrupted downloads after a restart, and leaves paused ones paused", () => {
  const before = startServer();
  for (const id of ["a", "b", "gone"]) before.startDownload(id, { ...REQUEST, url: id }, before.platform);
  before.markPaused("b");
  before.updateJob("a", { stage: "downloading", messageKey: "job.downloading", progress: 40 });
  before.markResumed("unknown");
  saved();

  const after = startServer();
  after.continueDownloads();
  expect(after.getJob("a")).toEqual({ stage: "starting", messageKey: "job.starting", progress: 40 });
  expect(after.getJob("b")?.stage).toBe("paused");
  expect(after.getJob("gone")).toMatchObject({ stage: "error", errorKey: "errors.invalidUrl" });
  expect(after.download.mock.calls.map((call) => call[4])).toEqual(["a"]);
  expect(after.countJobs()).toEqual({ starting: 1, paused: 1, error: 1 });
  expect(after.log.info).toHaveBeenCalledWith("jobs.continue", "3 unterbrochene Downloads gehen weiter");
});

it("remembers a recording over a restart, even one that ends without notice", () => {
  const before = startServer();
  before.createJob("a", REQUEST);
  saved();
  before.noteRecording("a", { title: "T", uploader: null, uploadDate: null });

  const after = startServer();
  after.continueDownloads();
  expect(after.getRecording("a")).toEqual({ title: "T", uploader: null, uploadDate: null });
});

it("names the downloads that are not finished", () => {
  const server = startServer();
  server.createJob("running", REQUEST);
  server.createJob("paused", REQUEST);
  server.markPaused("paused");
  server.createJob("done", REQUEST);
  server.finishJob("done", DONE);
  expect([...server.unfinishedJobIds()]).toEqual(["running", "paused"]);
});

it("keeps finished ones for as long as their files", () => {
  const before = startServer();
  before.createJob("a", REQUEST);
  before.finishJob("a", DONE);
  before.createJob("no-request");
  saved();
  jest.advanceTimersByTime(5 * HOUR_MS);

  const after = startServer();
  after.continueDownloads();
  expect(after.getJob("a")).toEqual(DONE);
  expect(after.getJob("no-request")).toBeUndefined();
  expect(after.log.info).not.toHaveBeenCalled();
  jest.advanceTimersByTime(HOUR_MS);
  expect(after.getJob("a")).toBeUndefined();
});

it("writes a whole playlist once, and carries on if that fails", () => {
  const write = jest.spyOn(fs, "writeFileSync");
  const server = startServer();
  for (let index = 0; index < 50; index++) server.createJob(String(index), REQUEST);
  saved();
  expect(write).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fs.readFileSync(file, "utf-8"))).toHaveLength(50);

  write.mockImplementationOnce(() => {
    throw new Error("disk full");
  });
  server.removeJob("1");
  saved();
  expect(server.log.warn).toHaveBeenCalledWith("jobs.save", expect.any(String), { error: "disk full" });
  write.mockRestore();
});

describe("scheduled downloads", () => {
  const later = () => Date.now() + HOUR_MS;

  it("waits for the start time", () => {
    const server = startServer();
    const startAt = later();
    server.startDownload("a", REQUEST, server.platform, startAt);
    expect(server.getJob("a")).toEqual({ stage: "scheduled", messageKey: "job.scheduled", progress: null, startAt });
    jest.advanceTimersByTime(HOUR_MS - 1);
    expect(server.download).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(server.download).toHaveBeenCalledTimes(1);
    expect(server.getJob("a")).toEqual({ stage: "starting", messageKey: "job.starting", progress: null, startAt });
  });

  it("survives a restart, and says so if it starts late", () => {
    const before = startServer();
    before.startDownload("due", REQUEST, before.platform, later());
    before.startDownload("far", REQUEST, before.platform, Date.now() + 5 * HOUR_MS);
    saved();
    jest.clearAllTimers();
    jest.setSystemTime(Date.now() + 2 * HOUR_MS);

    const after = startServer();
    after.continueDownloads();
    expect(after.getJob("far")?.stage).toBe("scheduled");
    jest.advanceTimersByTime(0);
    expect(after.getJob("due")).toMatchObject({ stage: "starting", isLate: true });
    after.finishJob("due", DONE);
    expect(after.getJob("due")).toMatchObject({ stage: "done", isLate: true });
  });

  it("can be moved, started now and dropped", () => {
    const server = startServer();
    server.startDownload("a", REQUEST, server.platform, later());
    server.startDownload("b", REQUEST, server.platform, later());
    server.startDownload("c", REQUEST, server.platform, later());

    const moved = Date.now() + 2 * HOUR_MS;
    server.reschedule("a", moved);
    jest.advanceTimersByTime(HOUR_MS);
    expect(server.getJob("a")).toMatchObject({ stage: "scheduled", startAt: moved });

    server.reschedule("a", null);
    expect(server.getJob("a")?.stage).not.toBe("scheduled");
    // Nothing happens to one that has started, or to an unknown one.
    const calls = server.download.mock.calls.length;
    server.reschedule("a", null);
    server.reschedule("a", Date.now() + HOUR_MS);
    server.reschedule("unknown", null);
    expect(server.download.mock.calls.length).toBe(calls);
  });

  it("is forgotten when it is cancelled", () => {
    const server = startServer();
    server.startDownload("a", REQUEST, server.platform, later());
    server.removeJob("a");
    server.unschedule("a");
    jest.advanceTimersByTime(2 * HOUR_MS);
    expect(server.download).not.toHaveBeenCalled();
  });

  it("fails for a site that has been given up", () => {
    const server = startServer();
    server.startDownload("a", { ...REQUEST, url: "gone" }, server.platform, later());
    jest.advanceTimersByTime(HOUR_MS);
    expect(server.getJob("a")).toMatchObject({ stage: "error", errorKey: "errors.invalidUrl" });
  });
});

it("copies the files of a download that is to be kept, and says where to", async () => {
  jest.useRealTimers();
  jest.doMock("../../server/keptFiles.js", () => ({ keepFiles: jest.fn(async (_result: unknown, to: string) => (to === "/x/Channel" ? { folder: "Channel" } : undefined)) }));
  const { startDownload, getJob } = startServer();
  const done = { download: jest.fn(async () => ({ id: "r", title: "T", ext: "mp3" })), describeError: jest.fn() } as never;
  startDownload("kept", { ...REQUEST, saveTo: "/x/Channel" }, done);
  startDownload("lost", { ...REQUEST, saveTo: "/x/other" }, done);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(getJob("kept")).toMatchObject({ stage: "done", savedTo: { folder: "Channel" } });
  expect(getJob("lost")).toMatchObject({ stage: "done" });
  expect(getJob("lost")).not.toHaveProperty("savedTo");
});
