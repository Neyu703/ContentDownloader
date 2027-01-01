import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "follows-"));
const file = path.join(folder, "data", "follows.json");
jest.spyOn(process, "cwd").mockReturnValue(folder);
jest.mock("../../server/platforms/registry.js", () => ({ detectPlatform: jest.fn() }));
jest.mock("../../server/jobs.js", () => ({ startDownload: jest.fn() }));
jest.mock("../../server/jobStore.js", () => ({ getJob: jest.fn() }));
jest.mock("../../server/log.js", () => ({ log: { info: jest.fn(), warn: jest.fn() } }));

const REQUEST = { url: "list", format: "audio" as const, quality: "320", options: { playsEverywhere: false, skipSegments: [] } };
const HOUR_MS = 3600_000;

const entry = (id: string, more: object = {}) => ({ id, url: `video/${id}`, title: `Title ${id}`, thumbnail: null, duration: 1, uploader: null, ...more });

/** A server that has just started, following a list with the entries in `listing`. */
function startServer() {
  jest.resetModules();
  const listing = { title: "Channel - Videos", entries: [entry("a")], totalCount: null as number | null, isSingle: undefined as true | undefined };
  const platform = {
    fetchPlaylistInfo: jest.fn(async () => ({ ...listing })),
    describeError: jest.fn(() => ({ key: "errors.raw", params: { raw: "nope" } })),
  };
  const { detectPlatform } = require("../../server/platforms/registry.js") as { detectPlatform: jest.Mock };
  detectPlatform.mockImplementation((url: string) => (url === "video/gone" ? null : platform));
  const { startDownload } = require("../../server/jobs.js") as { startDownload: jest.Mock };
  const { getJob } = require("../../server/jobStore.js") as { getJob: jest.Mock };
  getJob.mockReturnValue({ stage: "done" });
  const subscriptions = require("../../server/subscriptions.js") as typeof import("../../server/subscriptions.js");
  const follow = (request = REQUEST) => subscriptions.follow(request, platform as never);
  const only = () => subscriptions.getSubscriptions().subscriptions[0];
  const started = () => startDownload.mock.calls.map((call) => (call[1] as { url: string }).url);
  return { ...subscriptions, follow, only, started, listing, platform, startDownload, getJob };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  fs.rmSync(path.join(folder, "data"), { recursive: true, force: true });
});
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

it("loads nothing old, only what appears afterwards, and that only once", async () => {
  const server = startServer();
  expect(await server.follow()).toBeNull();
  const { id } = server.only();
  expect(server.only()).toMatchObject({ title: "Channel", checkedAt: Date.now(), foundCount: 0, isPaused: false });

  server.listing.entries = [entry("c"), entry("b"), entry("live", { isPending: true }), entry("gone"), entry("a")];
  server.listing.entries[3] = entry("gone", { url: "video/gone" });
  await server.checkSubscription(id);
  // The oldest first.
  expect(server.started()).toEqual(["video/b", "video/c"]);
  expect(server.startDownload.mock.calls[0][1]).toMatchObject({ format: "audio", saveTo: expect.stringMatching(/Channel$/) });
  expect(server.only().foundCount).toBe(2);
  expect(server.getSubscriptions().jobs.map((job) => job.title)).toEqual(["Title b", "Title c"]);

  // A restart forgets nothing, and a job that the server has dropped is not listed any more.
  const after = startServer();
  after.listing.entries = [...server.listing.entries, entry("live")];
  await after.checkSubscription(id);
  expect(after.started()).toEqual(["video/live"]);
  after.getJob.mockReturnValue(undefined);
  expect(after.getSubscriptions().jobs).toEqual([]);
});

it("starts a few downloads at a time", async () => {
  const server = startServer();
  await server.follow();
  server.listing.entries = ["1", "2", "3", "4", "5", "6", "7"].map((id) => entry(id));
  await server.checkSubscription(server.only().id);
  await server.checkSubscription(server.only().id);
  expect(server.started()).toHaveLength(7);
});

it("looks at both ends of a long list", async () => {
  const server = startServer();
  server.listing.totalCount = 500;
  await server.follow();
  expect(server.platform.fetchPlaylistInfo.mock.calls).toEqual([[1, 200], [301, 200]]);
});

it("follows a list once and a single video not at all", async () => {
  const server = startServer();
  const both = Promise.all([server.follow(), server.follow()]);
  expect(await both).toEqual([null, "errors.alreadyFollowed"]);
  expect(await server.follow()).toBe("errors.alreadyFollowed");
  server.listing.isSingle = true;
  expect(await server.follow({ ...REQUEST, url: "video" })).toBe("errors.cannotFollow");
});

it("is changed, paused and unfollowed", async () => {
  const server = startServer();
  await server.follow();
  const { id } = server.only();
  expect(server.changeSubscription(id, { isPaused: true, quality: "128" })).toBe(true);
  expect(server.only()).toMatchObject({ isPaused: true, quality: "128" });
  expect(server.changeSubscription("unknown", {})).toBe(false);
  server.unfollow(id);
  expect(server.getSubscriptions().subscriptions).toEqual([]);
  await server.checkSubscription(id);
});

it("drops what a check finds for a list that was unfollowed meanwhile", async () => {
  const server = startServer();
  await server.follow();
  const { id } = server.only();
  server.platform.fetchPlaylistInfo.mockImplementationOnce(async () => {
    server.unfollow(id);
    return { ...server.listing, entries: [entry("new")] };
  });
  await server.checkSubscription(id);
  expect(server.started()).toEqual([]);
});

it("says why a check failed until one works again", async () => {
  const server = startServer();
  await server.follow();
  const { id } = server.only();
  server.platform.fetchPlaylistInfo.mockRejectedValueOnce(new Error("offline"));
  await server.checkSubscription(id);
  expect(server.only()).toMatchObject({ errorKey: "errors.raw", errorParams: { raw: "nope" } });
  await server.checkSubscription(id);
  expect(server.only().errorKey).toBeUndefined();
});

it("checks every six hours while the server runs, but no paused one", async () => {
  const server = startServer();
  await server.follow();
  await server.follow({ ...REQUEST, url: "paused" });
  server.changeSubscription(server.getSubscriptions().subscriptions[1].id, { isPaused: true });
  server.platform.fetchPlaylistInfo.mockClear();
  server.startSubscriptionChecks();
  await jest.advanceTimersByTimeAsync(5 * HOUR_MS);
  expect(server.platform.fetchPlaylistInfo).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(HOUR_MS + 600_000);
  expect(server.platform.fetchPlaylistInfo).toHaveBeenCalledTimes(1);
});

it("goes on without a list it can't read or write", async () => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "damaged");
  const server = startServer();
  expect(server.getSubscriptions().subscriptions).toEqual([]);
  fs.rmSync(file);
  fs.mkdirSync(file);
  await server.follow();
  expect(server.getSubscriptions().subscriptions).toHaveLength(1);
});
