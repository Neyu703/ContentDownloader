import { cachedInfo, clearInfoCache, hasCachedInfo } from "../../server/infoCache.js";
import type { VideoInfo } from "../../server/platforms/Platform.js";

const TEN_MINUTES_MS = 10 * 60 * 1000;

function info(title: string): VideoInfo {
  return { title, duration: 1, thumbnail: null, uploader: null, uploadDate: null, videoId: null };
}

function lookUpReturning(title: string): jest.Mock<Promise<VideoInfo>, []> {
  return jest.fn<Promise<VideoInfo>, []>().mockResolvedValue(info(title));
}

beforeEach(() => {
  jest.useFakeTimers();
  clearInfoCache();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("cachedInfo", () => {
  it("shares one lookup per URL, also while it is still running", async () => {
    const lookUp = lookUpReturning("A");

    const first = cachedInfo("u1", lookUp);
    const second = cachedInfo("u1", lookUp);

    expect(second).toBe(first);
    await expect(second).resolves.toEqual(info("A"));
    expect(lookUp).toHaveBeenCalledTimes(1);
    expect(hasCachedInfo("u1")).toBe(true);
  });

  it("looks up each URL separately", async () => {
    await cachedInfo("u1", lookUpReturning("A"));
    await expect(cachedInfo("u2", lookUpReturning("B"))).resolves.toEqual(info("B"));
  });

  it("looks up again after ten minutes", async () => {
    await cachedInfo("u1", lookUpReturning("A"));

    jest.advanceTimersByTime(TEN_MINUTES_MS - 1);
    await expect(cachedInfo("u1", lookUpReturning("B"))).resolves.toEqual(info("A"));

    jest.advanceTimersByTime(1);
    expect(hasCachedInfo("u1")).toBe(false);
    await expect(cachedInfo("u1", lookUpReturning("C"))).resolves.toEqual(info("C"));
  });

  it("forgets a failed lookup at once", async () => {
    await expect(cachedInfo("u1", () => Promise.reject(new Error("offline")))).rejects.toThrow("offline");

    expect(hasCachedInfo("u1")).toBe(false);
    await expect(cachedInfo("u1", lookUpReturning("A"))).resolves.toEqual(info("A"));
  });

  it("keeps the newer lookup when an older, cleared one fails", async () => {
    let fail!: (reason: Error) => void;
    const older = cachedInfo("u1", () => new Promise<VideoInfo>((_resolve, reject) => (fail = reject)));
    clearInfoCache();
    await cachedInfo("u1", lookUpReturning("B"));

    fail(new Error("late"));
    await expect(older).rejects.toThrow("late");

    expect(hasCachedInfo("u1")).toBe(true);
  });

  it("holds at most 100 entries and drops the oldest", async () => {
    for (let index = 0; index <= 100; index += 1) await cachedInfo(`u${index}`, lookUpReturning("A"));

    expect(hasCachedInfo("u0")).toBe(false);
    expect(hasCachedInfo("u1")).toBe(true);
    expect(hasCachedInfo("u100")).toBe(true);
  });
});
