import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { waitFor } from "@testing-library/react-native";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import request from "supertest";

jest.mock("../../server/platforms/registry.js", () => ({ detectPlatform: jest.fn() }));
jest.mock("../../server/platforms/search.js", () => ({ searchOn: jest.fn() }));
// The real functions already write to server/data/cookies.txt — a path shared with a locally
// running dev server's actual imported cookies. Mocked here so this test file never touches that
// real file (confirmed the hard way: a host-side test run once deleted a real cookies.txt while
// the Docker dev server had one imported, since both share the same bind-mounted directory).
jest.mock("../../server/cookies.js", () => ({
  saveCookies: jest.fn(),
  deleteCookies: jest.fn(),
  deleteSiteCookies: jest.fn(),
  getCookieSites: jest.fn(() => ["x.com"]),
  getCookiesStatus: jest.fn(),
}));

jest.mock("../../server/mediaFile.js", () => ({ readTags: jest.fn(), writeTags: jest.fn() }));
jest.mock("../../server/subscriptions.js", () => ({
  follow: jest.fn(),
  unfollow: jest.fn(),
  changeSubscription: jest.fn(),
  checkSubscription: jest.fn(),
  getSubscriptions: jest.fn(() => ({ folder: "/kept", subscriptions: [], jobs: [] })),
}));
jest.mock("../../server/report.js", () => ({ readReport: jest.fn() }));
jest.mock("../../server/environment.js", () => ({
  ...jest.requireActual<typeof import("../../server/environment.js")>("../../server/environment.js"),
  getEngineStatus: jest.fn(() => ({ version: "1", updatedAt: null })),
  updateEngineNow: jest.fn(async () => ({ version: "2", updatedAt: 5 })),
}));

import { app } from "../../server/app.js";
import { deleteCookies, deleteSiteCookies, getCookiesStatus, saveCookies } from "../../server/cookies.js";
import { detectPlatform } from "../../server/platforms/registry.js";
import { searchOn } from "../../server/platforms/search.js";
import { DOWNLOADS_DIR, getEngineStatus } from "../../server/environment.js";
import { readTags, writeTags } from "../../server/mediaFile.js";
import { readReport } from "../../server/report.js";
import type { Platform } from "../../server/platforms/Platform.js";
import { changeSubscription, checkSubscription, follow, unfollow } from "../../server/subscriptions.js";
import { record } from "../../server/recordings.js";

const VALID_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

/** Mirrors BasePlatform's default describeError() so the fake behaves like a real platform would. */
function describeErrorLikeBasePlatform(err: unknown): { key: string; params: { raw: string } } {
  const raw = err instanceof Error ? err.message : String(err);
  return { key: "errors.raw", params: { raw } };
}

/** A fake platform supporting only the core interface — used for /api/info and /api/convert tests. */
function fakePlatform() {
  return {
    id: "fake",
    checkAvailability: jest.fn(),
    fetchInfo: jest.fn(),
    lookUpInfo: jest.fn(),
    fetchSubtitles: jest.fn(),
    buildFormatArgs: jest.fn(),
    download: jest.fn(),
    isRetryableError: jest.fn(),
    describeError: jest.fn(describeErrorLikeBasePlatform),
  };
}

/** A fake platform that also supports playlists — used for /api/playlist-info tests. */
function fakePlaylistPlatform() {
  return {
    ...fakePlatform(),
    fetchPlaylistInfo: jest.fn(),
    defaultThumbnail: jest.fn(),
  };
}

let platform: ReturnType<typeof fakePlaylistPlatform>;

beforeEach(() => {
  platform = fakePlaylistPlatform();
  jest.mocked(detectPlatform).mockImplementation((url: string) =>
    url === VALID_URL ? (platform as unknown as Platform) : null
  );
});

describe("GET /api/ping", () => {
  it("reports ok with the service name", async () => {
    const res = await request(app).get("/api/ping");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, service: "content-downloader-server", access: "unmanaged" });
  });
});

describe("POST /api/quit", () => {
  afterEach(() => delete process.env.REAPER_PACKAGED);

  it("ends the server of the Windows program once the answer is out", async () => {
    process.env.REAPER_PACKAGED = "1";
    const emit = jest.spyOn(process, "emit").mockReturnValue(true);
    const res = await request(app).post("/api/quit");
    expect(res.status).toBe(200);
    await waitFor(() => expect(emit).toHaveBeenCalledWith("SIGTERM", "SIGTERM"));
    emit.mockRestore();
  });

  it("is unknown to a server that was started by hand", async () => {
    const emit = jest.spyOn(process, "emit");
    expect((await request(app).post("/api/quit")).status).toBe(404);
    expect(emit).not.toHaveBeenCalledWith("SIGTERM", "SIGTERM");
    emit.mockRestore();
  });
});

describe("/api/cookies", () => {
  it("reports the current status", async () => {
    jest.mocked(getCookiesStatus).mockReturnValueOnce({ present: false, updatedAt: null });
    const res = await request(app).get("/api/cookies");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ present: false, sites: ["x.com"], updatedAt: null });
  });

  it("rejects an empty cookies body", async () => {
    const res = await request(app).post("/api/cookies").send({ cookies: "  " });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorKey: "errors.cookiesEmpty" });
    expect(saveCookies).not.toHaveBeenCalled();
  });

  it("rejects a non-string cookies body", async () => {
    const res = await request(app).post("/api/cookies").send({ cookies: 123 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorKey: "errors.cookiesEmpty" });
    expect(saveCookies).not.toHaveBeenCalled();
  });

  it("rejects a body over the size limit before it ever reaches saveCookies", async () => {
    let drained: Promise<void> | undefined;
    const server = http.createServer(app).on("request", (req) => {
      drained = new Promise((resolve) => req.on("end", resolve));
    });
    server.listen(0);
    const { port } = server.address() as AddressInfo;

    // The second piece is only sent after the refusal, so that the server always has to drain it.
    const status = await new Promise<number | undefined>((resolve, reject) => {
      const upload = http.request(
        { port, path: "/api/cookies", method: "POST", headers: { connection: "keep-alive" } },
        (response) => {
          response.resume();
          upload.end("x", () => resolve(response.statusCode));
        }
      );
      upload.on("error", reject);
      upload.write("x".repeat(600 * 1024));
    });
    await drained;
    server.close();
    server.closeAllConnections();

    expect(status).toBe(413);
    expect(saveCookies).not.toHaveBeenCalled();
  });

  it("stores cookies and logs the import", async () => {
    const consoleLog = jest.spyOn(console, "log").mockImplementation(() => {});

    const importRes = await request(app).post("/api/cookies").send({ cookies: "# Netscape HTTP Cookie File\n" });

    expect(importRes.status).toBe(200);
    expect(importRes.body).toEqual({ ok: true });
    expect(saveCookies).toHaveBeenCalledWith("# Netscape HTTP Cookie File\n");
    expect(consoleLog).toHaveBeenCalledWith(expect.stringContaining("Cookies importiert"));

    consoleLog.mockRestore();
  });

  it("removes cookies and logs the removal", async () => {
    const consoleLog = jest.spyOn(console, "log").mockImplementation(() => {});

    const deleteRes = await request(app).delete("/api/cookies");

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body).toEqual({ ok: true });
    expect(deleteCookies).toHaveBeenCalled();
    expect(consoleLog).toHaveBeenCalledWith("Cookies entfernt (alle)");
    await request(app).delete("/api/cookies?site=x.com");
    expect(deleteSiteCookies).toHaveBeenCalledWith("x.com");
    expect(deleteCookies).toHaveBeenCalledTimes(1);

    consoleLog.mockRestore();
  });
});

it("GET /api/storage tells what the files take up and what is free", async () => {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  expect((await request(app).get("/api/storage")).body).toEqual({ usedMB: expect.any(Number), freeMB: expect.any(Number) });
});

describe("/api/engine", () => {
  it("says on the computer itself that it came with the setup", async () => {
    process.env.REAPER_PACKAGED = "1";
    expect((await request(app).get("/api/engine")).body.isInstalled).toBe(true);
    delete process.env.REAPER_PACKAGED;
  });

  it("tells which yt-dlp is in use and updates it", async () => {
    expect((await request(app).get("/api/engine")).body).toEqual({ version: "1", updatedAt: null, isInstalled: false });
    expect((await request(app).post("/api/engine")).body).toEqual({ version: "2", updatedAt: 5 });
  });
});

describe("/api/status", () => {
  it.each([[{ version: "1", hasFfmpeg: true }, true], [{ version: null, hasFfmpeg: true }, false], [{ version: "1", hasFfmpeg: null }, false]])("sums up %j", async (engine, ok) => {
    jest.mocked(getEngineStatus).mockReturnValueOnce(engine as ReturnType<typeof getEngineStatus>);
    const { body } = await request(app).get("/api/status");
    expect(body).toMatchObject({ ok, engine, parallel: 2, uptimeSeconds: expect.any(Number), storage: { usedMB: expect.any(Number) }, jobs: expect.any(Object) });
  });
});

describe("/api/queue", () => {
  it("tells and changes how many downloads run at once", async () => {
    const write = jest.spyOn(fs, "writeFileSync").mockImplementation(() => {});
    expect((await request(app).get("/api/queue")).body).toEqual({ parallel: 2 });
    expect((await request(app).post("/api/queue").send({ parallel: 3 })).body).toEqual({ parallel: 3 });
    for (const body of [{ parallel: 9 }, {}]) expect((await request(app).post("/api/queue").send(body)).status).toBe(400);
    await request(app).post("/api/queue").send({ parallel: 2 });
    write.mockRestore();
  });
});

describe("GET /api/job/:jobId/report", () => {
  const JOB_ID = "123e4567-e89b-42d3-a456-426614174000";

  it("returns the log of a download", async () => {
    jest.mocked(readReport).mockReturnValue("the log");
    expect((await request(app).get(`/api/job/${JOB_ID}/report`)).body).toEqual({ log: "the log" });
  });

  it("says so once the log is gone", async () => {
    jest.mocked(readReport).mockReturnValue(null);
    const res = await request(app).get(`/api/job/${JOB_ID}/report`);
    expect([res.status, res.body]).toEqual([404, { errorKey: "errors.reportGone" }]);
  });

  it("never looks for a file outside the logs", async () => {
    jest.mocked(readReport).mockClear();
    expect((await request(app).get("/api/job/..%2F..%2Fsecret/report")).status).toBe(404);
    expect(readReport).not.toHaveBeenCalled();
  });
});

describe("/api/job/:jobId/tags", () => {
  const ID = "33333333-3333-4333-8333-333333333333";
  const filePath = path.join(DOWNLOADS_DIR, `${ID}.opus`);
  const tags = { title: "T", artist: "A", album: "" };

  it("reads and replaces the tags of a finished file", async () => {
    fs.writeFileSync(filePath, "x");
    try {
      jest.mocked(readTags).mockResolvedValueOnce(tags);
      expect((await request(app).get(`/api/job/${ID}/tags`)).body).toEqual(tags);
      expect(readTags).toHaveBeenCalledWith(filePath);
      expect((await request(app).post(`/api/job/${ID}/tags`).send({ title: " T ", artist: "A", album: 3 })).status).toBe(200);
      expect(writeTags).toHaveBeenCalledWith(filePath, tags);
    } finally {
      fs.rmSync(filePath);
    }
  });

  it.each([ID, "not-an-id"])("answers 404 without an audio file for %s", async (id) => {
    expect((await request(app).get(`/api/job/${id}/tags`)).body).toEqual({ errorKey: "errors.fileExpired" });
    expect((await request(app).post(`/api/job/${id}/tags`).send(tags)).status).toBe(404);
    expect((await request(app).delete(`/api/job/${id}/tags`)).status).toBe(404);
  });
});

describe("GET /api/info", () => {
  it("400s on a missing/invalid url", async () => {
    const res = await request(app).get("/api/info");
    expect(res.status).toBe(400);
    expect(res.body.errorKey).toBe("errors.invalidUrl");
  });

  it("returns the video info on success", async () => {
    platform.lookUpInfo.mockResolvedValueOnce({ title: "T", duration: 1, thumbnail: null, uploader: null });
    const res = await request(app).get("/api/info").query({ url: VALID_URL });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("T");
  });

  it("502s when the lookup rejects", async () => {
    platform.lookUpInfo.mockRejectedValueOnce(new Error("boom"));
    const res = await request(app).get("/api/info").query({ url: VALID_URL });
    expect(res.status).toBe(502);
    expect(res.body.errorKey).toBe("errors.raw");
    expect(res.body.errorParams).toEqual({ raw: "boom" });
  });

  it("falls back to a plain 500 when a handler throws synchronously instead of rejecting", async () => {
    jest.mocked(detectPlatform).mockImplementationOnce(() => {
      throw new Error("unexpected synchronous failure");
    });
    const res = await request(app).get("/api/info").query({ url: VALID_URL });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ errorKey: "errors.unknown" });
  });
});

describe("GET /api/playlist-info", () => {
  it("400s on a missing/invalid url", async () => {
    const res = await request(app).get("/api/playlist-info");
    expect(res.status).toBe(400);
  });

  it("400s with errors.playlistNotSupported when the platform doesn't support playlists", async () => {
    jest.mocked(detectPlatform).mockImplementation((url: string) =>
      url === VALID_URL ? (fakePlatform() as unknown as Platform) : null
    );
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL });
    expect(res.status).toBe(400);
    expect(res.body.errorKey).toBe("errors.playlistNotSupported");
  });

  it("uses the default start when omitted", async () => {
    platform.fetchPlaylistInfo.mockResolvedValueOnce({ title: "P", entries: [], totalCount: 0 });
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL });
    expect(res.status).toBe(200);
    expect(platform.fetchPlaylistInfo).toHaveBeenCalledWith(1);
  });

  it("400s on start=0", async () => {
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL, start: "0" });
    expect(res.status).toBe(400);
    expect(res.body.errorKey).toBe("errors.invalidStartIndex");
  });

  it("400s on a negative start", async () => {
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL, start: "-5" });
    expect(res.status).toBe(400);
  });

  it("400s on a non-integer start", async () => {
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL, start: "x" });
    expect(res.status).toBe(400);
  });

  it("returns playlist info for a valid start", async () => {
    platform.fetchPlaylistInfo.mockResolvedValueOnce({ title: "P", entries: [], totalCount: 3 });
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL, start: "5" });
    expect(res.status).toBe(200);
    expect(platform.fetchPlaylistInfo).toHaveBeenCalledWith(5);
  });

  it("502s when fetchPlaylistInfo rejects", async () => {
    platform.fetchPlaylistInfo.mockRejectedValueOnce(new Error("nope"));
    const res = await request(app).get("/api/playlist-info").query({ url: VALID_URL });
    expect(res.status).toBe(502);
  });
});

describe("GET /api/search", () => {
  const search = (query: Record<string, string>) => request(app).get("/api/search").query(query);

  it("400s without a text or for a site that cannot be searched", async () => {
    jest.mocked(searchOn).mockReturnValueOnce(null);
    expect((await search({ site: "tiktok", query: "a" })).status).toBe(400);
    expect((await search({ site: "youtube", query: " " })).status).toBe(400);
    expect((await search({ site: "youtube" })).status).toBe(400);
  });

  it("returns what was found, and says why nothing could be looked up", async () => {
    jest.mocked(searchOn).mockReturnValue(platform as never);
    platform.fetchPlaylistInfo.mockResolvedValueOnce({ title: "P", entries: [{ id: "1" }], totalCount: 3 });
    expect((await search({ site: "youtube", query: " a song " })).body).toEqual({ entries: [{ id: "1" }] });
    expect(searchOn).toHaveBeenLastCalledWith("youtube", "a song");
    platform.fetchPlaylistInfo.mockRejectedValueOnce(new Error("nope"));
    expect((await search({ site: "youtube", query: "a" })).status).toBe(502);
  });
});

describe("POST /api/convert", () => {
  it("400s on a missing/invalid url", async () => {
    const res = await request(app).post("/api/convert").send({ format: "audio", quality: "320" });
    expect(res.status).toBe(400);
  });

  it("400s when no body is sent at all (req.body is undefined, not just missing url)", async () => {
    const res = await request(app).post("/api/convert");
    expect(res.status).toBe(400);
  });

  it("400s with errors.invalidJson on a malformed JSON body", async () => {
    const res = await request(app).post("/api/convert").set("Content-Type", "application/json").send("{not valid json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorKey: "errors.invalidJson" });
  });

  it("400s on an invalid format", async () => {
    const res = await request(app).post("/api/convert").send({ url: VALID_URL, format: "pdf", quality: "320" });
    expect(res.status).toBe(400);
    expect(res.body.errorKey).toBe("errors.invalidFormat");
  });

  it("400s on an invalid audio quality", async () => {
    const res = await request(app).post("/api/convert").send({ url: VALID_URL, format: "audio", quality: "999" });
    expect(res.status).toBe(400);
    expect(res.body.errorKey).toBe("errors.invalidQuality");
  });

  it("400s on an invalid video quality", async () => {
    const res = await request(app).post("/api/convert").send({ url: VALID_URL, format: "video", quality: "999" });
    expect(res.status).toBe(400);
  });

  it("400s on a non-string quality", async () => {
    const res = await request(app).post("/api/convert").send({ url: VALID_URL, format: "audio", quality: 320 });
    expect(res.status).toBe(400);
  });

  it("starts a job, then resolves it to done via the polled job endpoint", async () => {
    let capturedOnProgress: ((u: unknown) => void) | undefined;
    platform.download.mockImplementationOnce((_format: unknown, _quality: unknown, onProgress: (u: unknown) => void) => {
      capturedOnProgress = onProgress;
      return new Promise((resolve) => {
        onProgress({ stage: "fetching_info", messageKey: "job.fetchingInfo", progress: null });
        // Long enough that the "fetching_info" intermediate check below reliably runs first —
        // Jest's per-request overhead (vs. vitest's) made a 5ms window flaky in practice.
        setTimeout(() => resolve({ id: "file-id", title: "Song", ext: "mp3" }), 50);
      });
    });

    const startRes = await request(app)
      .post("/api/convert")
      .send({ url: VALID_URL, format: "audio", quality: "320" });
    expect(startRes.status).toBe(200);
    const { jobId } = startRes.body;
    expect(jobId).toEqual(expect.any(String));
    expect(capturedOnProgress).toBeDefined();

    const intermediate = await request(app).get(`/api/job/${jobId}`);
    expect(intermediate.body.stage).toBe("fetching_info");

    await waitFor(async () => {
      const res = await request(app).get(`/api/job/${jobId}`);
      expect(res.body.stage).toBe("done");
    });
    const finalRes = await request(app).get(`/api/job/${jobId}`);
    expect(finalRes.body).toMatchObject({ stage: "done", resultId: "file-id", title: "Song", ext: "mp3" });
  });

  it.each([
    [{}, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, asGif: false }],
    [{ trackNumber: 3 }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, asGif: false, trackNumber: 3 }],
    [{ audioLanguage: "es-419" }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, asGif: false, audioLanguage: "es-419" }],
    [{ audioLanguage: "de]/best" }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, asGif: false }],
    [{ trackNumber: "3 --exec rm" }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, asGif: false }],
    [{ playsEverywhere: true, skipSegments: ["intro", "--exec rm", 3] }, { playsEverywhere: true, skipSegments: ["intro"], splitChapters: false, evenLoudness: false, asGif: false }],
    [{ splitChapters: true }, { playsEverywhere: false, skipSegments: [], splitChapters: true, evenLoudness: false, asGif: false }],
    [{ clip: { start: 5, end: 9.5 }, subtitleLanguage: "en-orig", evenLoudness: true }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: true, asGif: false, clip: { start: 5, end: 9.5 }, subtitleLanguage: "en-orig" }],
    [{ clip: { start: 9, end: 5 }, subtitleLanguage: "all,--exec" }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, asGif: false }],
    [{ clip: { start: 0, end: 30 }, asGif: true }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, clip: { start: 0, end: 30 }, asGif: true }],
    [{ clip: { start: 0, end: 31 }, asGif: true }, { playsEverywhere: false, skipSegments: [], splitChapters: false, evenLoudness: false, clip: { start: 0, end: 31 }, asGif: false }],
  ])("takes over only options it knows from %j", async (sent, options) => {
    platform.download.mockResolvedValueOnce({ id: "x", title: "T", ext: "mp4", uploader: "Band", uploadDate: "20261224", resolution: 1080 });
    const { body } = await request(app).post("/api/convert").send({ url: VALID_URL, format: "video", quality: "best", ...sent });
    expect(platform.download).toHaveBeenLastCalledWith("video", "best", expect.any(Function), expect.any(AbortSignal), body.jobId, options);
    const job = await request(app).get(`/api/job/${body.jobId}`);
    expect(job.body).toMatchObject({ uploader: "Band", uploadDate: "20261224", resolution: 1080 });
  });

  it("lists the tracks of a split download as finished jobs, and deletes their files with it", async () => {
    const tracks = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"].map((id, index) => ({ id, title: `Track ${index + 1}`, duration: 5 }));
    platform.download.mockResolvedValueOnce({ id: "x", title: "Mix", ext: "mp3", uploader: "Band", uploadDate: null, resolution: null, tracks });
    const { body } = await request(app).post("/api/convert").send({ url: VALID_URL, format: "audio", quality: "320", splitChapters: true });
    await waitFor(async () => expect((await request(app).get(`/api/job/${body.jobId}`)).body).toMatchObject({ stage: "done", title: "Mix", tracks }));
    const track = (await request(app).get(`/api/job/${tracks[1].id}`)).body;
    expect(track).toMatchObject({ stage: "done", resultId: tracks[1].id, title: "Track 2", ext: "mp3", uploader: "Band" });
    expect(track.tracks).toBeUndefined();

    const files = tracks.map(({ id }) => path.join(DOWNLOADS_DIR, `${id}.mp3`));
    files.forEach((file) => fs.writeFileSync(file, "x"));
    await request(app).delete(`/api/job/${body.jobId}`);
    expect(files.some((file) => fs.existsSync(file))).toBe(false);
  });

  it("evicts a finished job from the map after the TTL elapses", async () => {
    jest.useFakeTimers();
    try {
      platform.download.mockResolvedValueOnce({ id: "x", title: "T", ext: "mp3" });
      const startRes = await request(app)
        .post("/api/convert")
        .send({ url: VALID_URL, format: "audio", quality: "320" });
      const { jobId } = startRes.body;

      const doneRes = await request(app).get(`/api/job/${jobId}`);
      expect(doneRes.body.stage).toBe("done");

      await jest.advanceTimersByTimeAsync(6 * 60 * 60 * 1000 - 1000);
      expect((await request(app).get(`/api/job/${jobId}`)).status).toBe(200);
      await jest.advanceTimersByTimeAsync(1000);
      const afterRes = await request(app).get(`/api/job/${jobId}`);
      expect(afterRes.status).toBe(404);
    } finally {
      jest.useRealTimers();
    }
  });

  it("resolves a job to error when download rejects", async () => {
    platform.download.mockRejectedValueOnce(new Error("conversion failed"));
    const startRes = await request(app)
      .post("/api/convert")
      .send({ url: VALID_URL, format: "audio", quality: "320" });
    const { jobId } = startRes.body;

    await waitFor(async () => {
      const res = await request(app).get(`/api/job/${jobId}`);
      expect(res.body.stage).toBe("error");
    });
    const finalRes = await request(app).get(`/api/job/${jobId}`);
    expect(finalRes.body.errorKey).toBe("errors.raw");
    expect(finalRes.body.errorParams).toEqual({ raw: "conversion failed" });
  });
});

describe("GET /api/job/:jobId", () => {
  it("404s for an unknown job id", async () => {
    const res = await request(app).get("/api/job/does-not-exist");
    expect(res.status).toBe(404);
  });

  it("404s for a non-GET method against a path-param route instead of matching it", async () => {
    const res = await request(app).post("/api/job/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorKey: "errors.notFound" });
  });
});

describe("download queue and DELETE /api/job/:jobId", () => {
  interface Running {
    signal: AbortSignal;
    onProgress: (update: unknown) => void;
    resolve: (result: unknown) => void;
    reject: (err: Error) => void;
  }

  let running: Running[];

  beforeEach(() => {
    running = [];
    platform.download.mockImplementation(
      (_format: unknown, _quality: unknown, onProgress: (update: unknown) => void, signal: AbortSignal) =>
        new Promise((resolve, reject) => {
          running.push({ signal, onProgress, resolve, reject });
        })
    );
  });

  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

  // Every started download has to end, otherwise it would keep its slot for the later tests.
  afterEach(async () => {
    for (let index = 0; index < running.length; index++) {
      running[index].reject(new Error("test over"));
      await flush();
    }
  });

  async function convert(): Promise<string> {
    const res = await request(app).post("/api/convert").send({ url: VALID_URL, format: "audio", quality: "320" });
    return res.body.jobId;
  }

  /** Downloads are named after their job. */
  function writeFileOf(jobId: string, ext: string): string {
    fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
    const filePath = path.join(DOWNLOADS_DIR, `${jobId}.${ext}`);
    fs.writeFileSync(filePath, "audio");
    return filePath;
  }

  const act = (jobId: string, action: string) => request(app).post(`/api/job/${jobId}/${action}`);

  it("pauses a download, keeps its file and progress and goes on with the same name", async () => {
    const jobId = await convert();
    const filePath = writeFileOf(jobId, "mp3.part");
    running[0].onProgress({ stage: "downloading", messageKey: "job.downloading", progress: 42, speedMBs: 1, eta: "00:10" });

    const paused = await act(jobId, "pause");
    expect(paused.body).toEqual({ stage: "paused", messageKey: "job.paused", progress: 42 });
    running[0].onProgress({ stage: "downloading", messageKey: "job.downloading", progress: 43 });
    running[0].reject(running[0].signal.reason);
    await flush();
    expect((await request(app).get(`/api/job/${jobId}`)).body.stage).toBe("paused");
    expect(fs.existsSync(filePath)).toBe(true);

    expect((await act(jobId, "resume")).body).toEqual(expect.objectContaining({ stage: "starting", progress: 42 }));
    expect(running).toHaveLength(2);
    expect(platform.download.mock.calls.map((call) => call[4])).toEqual([jobId, jobId]);

    const progressAfter = async (update: object) => {
      running[1].onProgress(update);
      return (await request(app).get(`/api/job/${jobId}`)).body.progress;
    };
    expect(await progressAfter({ stage: "fetching_info", messageKey: "job.fetchingInfo", progress: null })).toBe(42);
    expect(await progressAfter({ stage: "downloading", messageKey: "job.downloadingTitled", progress: 0 })).toBe(42);
    expect(await progressAfter({ stage: "downloading", messageKey: "job.downloading", progress: 0 })).toBe(0);
    expect(await progressAfter({ stage: "converting", messageKey: "job.convertingAudio", progress: null })).toBeNull();
    await request(app).delete(`/api/job/${jobId}`);
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it("deletes what is left of a download that was cancelled while it stopped for a pause", async () => {
    const jobId = await convert();
    await act(jobId, "pause");
    await request(app).delete(`/api/job/${jobId}`);
    const filePath = writeFileOf(jobId, "mp3.part");

    running[0].reject(running[0].signal.reason);
    await flush();

    expect(fs.existsSync(filePath)).toBe(false);
  });

  it("leaves a download alone that can not be paused or resumed", async () => {
    const jobId = await convert();
    expect((await act(jobId, "resume")).body.stage).toBe("starting");
    running[0].onProgress({ stage: "converting", messageKey: "job.convertingAudio", progress: null });
    expect((await act(jobId, "pause")).body.stage).toBe("converting");
    expect(running[0].signal.aborted).toBe(false);
  });

  it("ends the recording of a live stream instead of pausing it", async () => {
    const jobId = await convert();
    running[0].onProgress({ stage: "downloading", messageKey: "job.recording", progress: null, recordingSince: 1 });
    await record(jobId, async (end) => {
      expect((await act(jobId, "pause")).body.stage).toBe("downloading");
      expect(end.aborted).toBe(true);
    });
    expect(running[0].signal.aborted).toBe(false);
  });

  it("starts a download next that was moved to the front", async () => {
    await convert();
    await convert();
    await convert();
    const last = await convert();
    expect((await act(last, "front")).status).toBe(200);

    running[0].resolve({ id: "x", title: "T", ext: "mp3" });
    await flush();

    expect(platform.download.mock.lastCall![4]).toBe(last);
  });

  it.each(["pause", "resume", "front"])("404s for %s of an unknown job", async (action) => {
    const res = await act("does-not-exist", action);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorKey: "errors.jobNotFound" });
  });

  it("runs only two downloads at once and starts the next one when a slot frees up", async () => {
    await convert();
    await convert();
    const third = await convert();
    expect(running).toHaveLength(2);
    expect((await request(app).get(`/api/job/${third}`)).body.stage).toBe("starting");

    running[0].resolve({ id: "x", title: "T", ext: "mp3" });
    await flush();

    expect(running).toHaveLength(3);
  });

  it("404s for an unknown job", async () => {
    const res = await request(app).delete("/api/job/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorKey: "errors.jobNotFound" });
  });

  it("aborts a running job and never lets it reappear", async () => {
    const jobId = await convert();

    const res = await request(app).delete(`/api/job/${jobId}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(running[0].signal.aborted).toBe(true);

    running[0].onProgress({ stage: "downloading", messageKey: "job.downloading", progress: 1 });
    running[0].reject(new Error("aborted"));
    await flush();
    expect((await request(app).get(`/api/job/${jobId}`)).status).toBe(404);
  });

  it("never starts a queued job that was cancelled", async () => {
    await convert();
    await convert();
    const queued = await convert();
    await request(app).delete(`/api/job/${queued}`);

    running[0].resolve({ id: "x", title: "T", ext: "mp3" });
    await flush();

    expect(platform.download).toHaveBeenCalledTimes(2);
  });

  it("deletes the file of a finished job", async () => {
    const jobId = await convert();
    const filePath = writeFileOf(jobId, "mp3");
    running[0].resolve({ id: jobId, title: "T", ext: "mp3" });
    await flush();

    const res = await request(app).delete(`/api/job/${jobId}`);

    expect(res.status).toBe(200);
    expect(running[0].signal.aborted).toBe(false);
    expect(fs.existsSync(filePath)).toBe(false);
    expect((await request(app).get(`/api/job/${jobId}`)).status).toBe(404);
  });
});

describe("/api/zip", () => {
  it("hands finished files out as one ZIP, and leaves out what is not there", async () => {
    const id = "22222222-1111-1111-1111-111111111111";
    fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(DOWNLOADS_DIR, `${id}.mp3`), "audio");
    fs.writeFileSync(path.join(DOWNLOADS_DIR, "33333333-1111-1111-1111-111111111111.mp3.part"), "aud");
    const files = [{ id, name: "So/ng" }, { id: "33333333-1111-1111-1111-111111111111", name: "x" }, { id: "../cookies", name: "y" }];

    const { body } = await request(app).post("/api/zip").send({ files });
    expect(body).toEqual({ id: expect.any(String), count: 1, ids: [id] });
    const res = await request(app).get(`/api/download/${body.id}`).query({ name: "Mix" });
    expect(res.headers["content-type"]).toBe("application/zip");
    expect(res.headers["content-disposition"]).toContain("Mix.zip");
    expect((await request(app).get(`/api/download/${body.id}`)).headers["content-disposition"]).toContain("download.zip");

    for (const nothing of [{ files: files.slice(1) }, {}]) expect((await request(app).post("/api/zip").send(nothing)).status).toBe(404);
  });
});

describe("GET /api/download/:id", () => {
  beforeEach(() => {
    fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  });

  it("400s on a malformed id", async () => {
    const res = await request(app).get("/api/download/not-a-uuid");
    expect(res.status).toBe(400);
  });

  it("404s while there are only files on the way to the finished one", async () => {
    const id = "44444444-1111-1111-1111-111111111111";
    for (const ext of ["mp3.part", "changed.mp3", "en.vtt", "chapters.json"]) fs.writeFileSync(path.join(DOWNLOADS_DIR, `${id}.${ext}`), "x");

    const res = await request(app).get(`/api/download/${id}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorKey: "errors.fileNotFound" });
    expect((await request(app).post("/api/zip").send({ files: [{ id, name: "x" }] })).status).toBe(404);
  });

  it("404s when no matching file exists", async () => {
    const res = await request(app).get("/api/download/00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(404);
  });

  it("streams the file, sanitizes the ?name= query param, and keeps it for a second download", async () => {
    const id = "11111111-1111-1111-1111-111111111111";
    const filePath = path.join(DOWNLOADS_DIR, `${id}.mp3`);
    fs.writeFileSync(filePath, "fake audio content");

    const res = await request(app).get(`/api/download/${id}`).query({ name: 'My<>Song' });
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("MySong.mp3");
    expect(res.headers["content-length"]).toBe("18");
    expect((await request(app).get(`/api/download/${id}`)).status).toBe(200);
    expect(fs.existsSync(filePath)).toBe(true);
  });

  it("falls back to 'audio' when ?name= strips down to nothing but illegal characters", async () => {
    const id = "33333333-3333-3333-3333-333333333333";
    const filePath = path.join(DOWNLOADS_DIR, `${id}.mp3`);
    fs.writeFileSync(filePath, "fake audio content");

    const res = await request(app).get(`/api/download/${id}`).query({ name: "<<<>>>" });
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("audio.mp3");
  });

  it("responds 500 and keeps the file when the transfer errors before headers are sent", async () => {
    const id = "44444444-4444-4444-4444-444444444444";
    const filePath = path.join(DOWNLOADS_DIR, `${id}.mp3`);
    fs.writeFileSync(filePath, "fake audio content");
    // A fake read stream whose pipe() never writes anything before erroring — headers are still unsent.
    const fakeStream = new PassThrough();
    const createReadStreamSpy = jest.spyOn(fs, "createReadStream").mockReturnValue(fakeStream as never);
    fakeStream.pipe = ((dest: NodeJS.WritableStream) => {
      process.nextTick(() => fakeStream.emit("error", new Error("transfer failed")));
      return dest;
    }) as typeof fakeStream.pipe;

    const res = await request(app).get(`/api/download/${id}`);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ errorKey: "errors.unknown" });
    expect(res.headers["content-disposition"]).toBeUndefined();
    expect(fs.existsSync(filePath)).toBe(true);
    createReadStreamSpy.mockRestore();
    fs.unlinkSync(filePath);
  });

  it("drops the connection when the transfer errors after headers were already sent", async () => {
    const id = "55555555-5555-5555-5555-555555555555";
    const filePath = path.join(DOWNLOADS_DIR, `${id}.mp3`);
    fs.writeFileSync(filePath, "fake audio content");
    // A fake read stream whose pipe() writes once (flushing headers) before erroring.
    const fakeStream = new PassThrough();
    const createReadStreamSpy = jest.spyOn(fs, "createReadStream").mockReturnValue(fakeStream as never);
    fakeStream.pipe = ((dest: NodeJS.WritableStream) => {
      dest.write("partial content");
      fakeStream.emit("error", new Error("connection dropped mid-transfer"));
      return dest;
    }) as typeof fakeStream.pipe;

    // The browser has to see a failed download, not a complete but truncated file.
    await expect(request(app).get(`/api/download/${id}`).then()).rejects.toThrow();
    expect(fs.existsSync(filePath)).toBe(true);
    createReadStreamSpy.mockRestore();
    fs.unlinkSync(filePath);
  });

  it("answers HEAD with the same headers and no body", async () => {
    const id = "88888888-8888-8888-8888-888888888888";
    fs.writeFileSync(path.join(DOWNLOADS_DIR, `${id}.mp3`), "fake audio content");
    const createReadStreamSpy = jest.spyOn(fs, "createReadStream");

    const res = await request(app).head(`/api/download/${id}`);

    expect(res.status).toBe(200);
    expect(res.headers["content-length"]).toBe("18");
    expect(res.headers["content-disposition"]).toContain("download.mp3");
    expect(createReadStreamSpy).not.toHaveBeenCalled();
    createReadStreamSpy.mockRestore();
  });

  describe("to be played in the browser", () => {
    const id = "77777777-7777-7777-7777-777777777777";
    const play = (range?: string, ext = "mp3") => {
      fs.writeFileSync(path.join(DOWNLOADS_DIR, `${id}.${ext}`), "0123456789");
      const req = request(app).get(`/api/download/${id}?inline`);
      return range ? req.set("Range", range) : req;
    };
    afterEach(() => ["mp3", "xyz"].forEach((ext) => fs.rmSync(path.join(DOWNLOADS_DIR, `${id}.${ext}`), { force: true })));

    it("names the type and does not ask to save it", async () => {
      const res = await play();
      expect(res.status).toBe(200);
      expect(res.headers).toMatchObject({ "content-type": "audio/mpeg", "accept-ranges": "bytes", "content-length": "10" });
      expect(res.headers["content-disposition"]).toMatch(/^inline/);
    });

    it.each([
      ["bytes=2-4", "bytes 2-4/10", "3"],
      ["bytes=7-", "bytes 7-9/10", "3"],
      ["bytes=-2", "bytes 8-9/10", "2"],
      ["bytes=5-99", "bytes 5-9/10", "5"],
    ])("sends the part a player asks for (%s)", async (range, contentRange, length) => {
      const res = await play(range);
      expect(res.status).toBe(206);
      expect(res.headers).toMatchObject({ "content-range": contentRange, "content-length": length });
    });

    it.each(["bytes=-", "bytes=99-", "lines=1-2"])("sends the whole file for %s", async (range) => {
      expect((await play(range)).status).toBe(200);
    });

    it("serves no file of another type", async () => {
      expect((await play(undefined, "xyz")).status).toBe(404);
    });
  });

  it("404s a HEAD for a file that is gone", async () => {
    const res = await request(app).head("/api/download/00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(404);
  });

  it("closes the read stream when the client disconnects", async () => {
    const id = "99999999-9999-9999-9999-999999999999";
    fs.writeFileSync(path.join(DOWNLOADS_DIR, `${id}.mp3`), "fake audio content");
    const fakeStream = new PassThrough();
    const createReadStreamSpy = jest.spyOn(fs, "createReadStream").mockReturnValue(fakeStream as never);
    const server = http.createServer(app).listen(0);
    const { port } = server.address() as AddressInfo;

    const clientRequest = http.get(`http://127.0.0.1:${port}/api/download/${id}`, (response) => {
      response.once("data", () => clientRequest.destroy());
    });
    clientRequest.on("error", () => {});
    fakeStream.write("part");

    await waitFor(() => expect(fakeStream.destroyed).toBe(true));
    createReadStreamSpy.mockRestore();
    server.close();
  });

  it("streams a non-ASCII title via the RFC 5987 filename* fallback", async () => {
    const id = "66666666-6666-6666-6666-666666666666";
    const filePath = path.join(DOWNLOADS_DIR, `${id}.mp3`);
    fs.writeFileSync(filePath, "fake audio content");

    const res = await request(app).get(`/api/download/${id}`).query({ name: "Zürich Café" });

    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain('filename="Z_rich Caf_.mp3"');
    expect(res.headers["content-disposition"]).toContain("filename*=UTF-8''Z%C3%BCrich%20Caf%C3%A9.mp3");
  });

  it("falls back to 'download' as the filename when ?name= is omitted", async () => {
    const id = "22222222-2222-2222-2222-222222222222";
    const filePath = path.join(DOWNLOADS_DIR, `${id}.mp4`);
    fs.writeFileSync(filePath, "fake video content");

    const res = await request(app).get(`/api/download/${id}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("download.mp4");
  });
});

describe("CORS", () => {
  it("allows a request with no Origin header", async () => {
    const res = await request(app).get("/api/ping");
    expect(res.status).toBe(200);
  });

  it("allows a localhost origin", async () => {
    const res = await request(app).get("/api/ping").set("Origin", "http://localhost:3000");
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
  });

  it("rejects a non-local origin", async () => {
    const res = await request(app).get("/api/ping").set("Origin", "https://evil.example.com");
    expect(res.status).toBe(500);
  });

  it("allows exactly the GitHub Pages origin", async () => {
    const res = await request(app).get("/api/ping").set("Origin", "https://neyu703.github.io");
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("https://neyu703.github.io");
  });

  it.each([
    "https://neyu703.github.io.evil.example",
    "https://evil.neyu703.github.io",
    "http://neyu703.github.io",
    "https://neyu703.github.io:8443",
  ])("rejects the look-alike origin %s before any handler runs", async (origin) => {
    const res = await request(app).delete("/api/cookies").set("Origin", origin);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ errorKey: "errors.corsRejected" });
  });
});

describe("CORS preflight (OPTIONS)", () => {
  it("responds 204 and echoes the requested headers for an allowed origin", async () => {
    const res = await request(app)
      .options("/api/convert")
      .set("Origin", "http://localhost:8081")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Content-Type");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:8081");
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
    expect(res.headers["access-control-allow-headers"]).toBe("Content-Type");
  });

  it("falls back to Content-Type when no Access-Control-Request-Headers was sent", async () => {
    const res = await request(app).options("/api/convert").set("Origin", "http://localhost:8081");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-headers"]).toBe("Content-Type");
  });

  it("answers a private network preflight for an allowed origin", async () => {
    const res = await request(app)
      .options("/api/convert")
      .set("Origin", "https://neyu703.github.io")
      .set("Access-Control-Request-Private-Network", "true");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-private-network"]).toBe("true");
  });

  it("omits the private network header when not requested or without an origin", async () => {
    const notRequested = await request(app).options("/api/convert").set("Origin", "https://neyu703.github.io");
    const noOrigin = await request(app).options("/api/convert").set("Access-Control-Request-Private-Network", "true");
    expect(notRequested.headers["access-control-allow-private-network"]).toBeUndefined();
    expect(noOrigin.headers["access-control-allow-private-network"]).toBeUndefined();
  });

  it("gives no private network header to a disallowed origin", async () => {
    const res = await request(app)
      .options("/api/convert")
      .set("Origin", "https://evil.example.com")
      .set("Access-Control-Request-Private-Network", "true");
    expect(res.headers["access-control-allow-private-network"]).toBeUndefined();
  });

  it("rejects a preflight from a disallowed origin", async () => {
    const res = await request(app).options("/api/convert").set("Origin", "https://evil.example.com");
    expect(res.status).toBe(500);
  });
});

describe("static web build", () => {
  // Never the real folder: `public` next to this package is part of the source.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "static-"));
  const PUBLIC_DIR = path.join(root, "public");

  beforeEach(() => {
    jest.spyOn(process, "cwd").mockReturnValue(root);
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
    fs.writeFileSync(path.join(root, "package.json"), "{}");
    fs.writeFileSync(path.join(PUBLIC_DIR, "index.html"), "<html>shell</html>");
    fs.writeFileSync(path.join(PUBLIC_DIR, "app.js"), "console.log('hi')");
  });

  afterEach(() => {
    jest.mocked(process.cwd).mockRestore();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("serves a known asset with the matching content type", async () => {
    const res = await request(app).get("/app.js");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/javascript");
    expect(res.text).toBe("console.log('hi')");
  });

  it("falls back to application/octet-stream for an unrecognized extension", async () => {
    fs.writeFileSync(path.join(PUBLIC_DIR, "asset.bin"), "raw bytes");
    const res = await request(app).get("/asset.bin");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/octet-stream");
  });

  it("serves index.html for the root path", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.text).toBe("<html>shell</html>");
  });

  it("falls back to index.html for an unknown SPA navigation path", async () => {
    const res = await request(app).get("/settings");
    expect(res.status).toBe(200);
    expect(res.text).toBe("<html>shell</html>");
  });

  it("404s for a missing asset that looks like a file (has an extension)", async () => {
    const res = await request(app).get("/does-not-exist.png");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorKey: "errors.notFound" });
  });

  it("does not let /api/* fall through to the static handler", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorKey: "errors.notFound" });
  });

  it("closes the connection instead of hanging when a handler throws after sending headers", async () => {
    const createReadStreamSpy = jest.spyOn(fs, "createReadStream").mockImplementationOnce(() => {
      throw new Error("disk read failed after headers were already written");
    });

    const res = await request(app).get("/app.js");

    expect(res.status).toBe(200);
    expect(res.text).toBe("");
    createReadStreamSpy.mockRestore();
  });

  it.each(["/%2e%2e/package.json", "/..%2fpackage.json", "/..%5cpackage.json", "/%2e%2e%2fpackage.json"])(
    "only serves files below PUBLIC_DIR: %s",
    async (requestPath) => {
      const statSpy = jest.spyOn(fs, "statSync");
      const res = await request(app).get(requestPath);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ errorKey: "errors.notFound" });
      expect(statSpy).not.toHaveBeenCalledWith(path.join(root, "package.json"));
      statSpy.mockRestore();
    }
  );
});

afterEach(() => {
  jest.clearAllMocks();
  // Clean up any leftover test files under DOWNLOADS_DIR from a failed assertion.
  if (fs.existsSync(DOWNLOADS_DIR)) {
    for (const f of fs.readdirSync(DOWNLOADS_DIR)) fs.rmSync(path.join(DOWNLOADS_DIR, f), { force: true });
  }
});

describe("GET /api/subtitles", () => {
  const get = (language: string) => request(app).get(`/api/subtitles?url=${encodeURIComponent(VALID_URL)}&language=${language}`);
  beforeEach(() => jest.mocked(detectPlatform).mockReturnValue(platform as unknown as Platform));

  it("hands on the subtitles", async () => {
    platform.fetchSubtitles.mockResolvedValueOnce("1\n00:00:01,000 --> 00:00:02,000\nHallo");
    const res = await get("de");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/x-subrip; charset=utf-8");
    expect(platform.fetchSubtitles).toHaveBeenLastCalledWith("de");
  });

  it("says when there are none, and asks for no odd language", async () => {
    platform.fetchSubtitles.mockClear();
    platform.fetchSubtitles.mockResolvedValueOnce(null);
    expect((await get("de")).body).toEqual({ errorKey: "errors.subtitlesFailed" });
    expect((await get("--exec")).status).toBe(502);
    expect(platform.fetchSubtitles).toHaveBeenCalledTimes(1);
  });

  it("describes a failure, and refuses an unsupported link", async () => {
    platform.fetchSubtitles.mockRejectedValueOnce(new Error("boom"));
    platform.describeError.mockReturnValueOnce({ key: "errors.private", params: { raw: "" } });
    expect((await get("de")).body.errorKey).toBe("errors.private");
    jest.mocked(detectPlatform).mockReturnValue(null);
    expect((await get("de")).status).toBe(400);
  });
});

describe("GET /api/thumbnail", () => {
  const realFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.mocked(detectPlatform).mockReturnValue(platform as unknown as Platform);
    platform.lookUpInfo.mockResolvedValue({ thumbnail: "https://i.example/x.jpg" });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = realFetch;
  });

  const get = () => request(app).get(`/api/thumbnail?url=${encodeURIComponent(VALID_URL)}`);

  it("passes the picture on", async () => {
    fetchMock.mockResolvedValue(new Response("png", { headers: { "content-type": "image/png" } }));
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.body.toString()).toBe("png");
  });

  it.each([
    ["an error status", new Response("", { status: 404, headers: { "content-type": "image/png" } })],
    ["no picture", new Response("<html>")],
    ["no content type", new Response(null)],
  ])("answers 502 to %s", async (_name, answer) => {
    fetchMock.mockResolvedValue(answer);
    const res = await get();
    expect(res.status).toBe(502);
    expect(res.body.errorKey).toBe("errors.thumbnailFailed");
  });

  it.each([null, "file:///etc/passwd"])("never fetches %s", async (thumbnail) => {
    platform.lookUpInfo.mockResolvedValue({ thumbnail });
    expect((await get()).status).toBe(502);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a failed lookup", async () => {
    platform.lookUpInfo.mockRejectedValue(new Error("gone"));
    expect((await get()).body.errorKey).toBe("errors.raw");
  });

  it("rejects an unsupported link", async () => {
    jest.mocked(detectPlatform).mockReturnValue(null);
    expect((await get()).status).toBe(400);
  });
});

describe("scheduled downloads over the API", () => {
  const convert = (startAt: unknown) => request(app).post("/api/convert").send({ url: VALID_URL, format: "audio", quality: "320", startAt });
  const schedule = (id: string, body: object) => request(app).post(`/api/job/${id}/schedule`).send(body);
  const inAnHour = () => Date.now() + 3600_000;

  it("keeps a download for later, moves it and cancels it", async () => {
    const startAt = inAnHour();
    const res = await convert(startAt);
    expect(res.body).toEqual({ jobId: expect.any(String), startAt });
    expect(platform.download).not.toHaveBeenCalled();

    const moved = await schedule(res.body.jobId, { startAt: startAt + 60_000 });
    expect(moved.body).toMatchObject({ stage: "scheduled", startAt: startAt + 60_000 });

    expect((await request(app).delete(`/api/job/${res.body.jobId}`)).status).toBe(200);
    expect((await schedule(res.body.jobId, { startAt: null })).status).toBe(404);
  });

  it("starts one at once when asked to", async () => {
    platform.download.mockRejectedValue(new Error("test over"));
    const { body } = await convert(inAnHour());
    await schedule(body.jobId, { startAt: null });
    await waitFor(() => expect(platform.download).toHaveBeenCalled());
  });

  it("treats a past time as now", async () => {
    platform.download.mockRejectedValue(new Error("test over"));
    const res = await convert(Date.now() - 1000);
    expect(res.body).toEqual({ jobId: expect.any(String) });
  });

  it.each(["soon", 1.5, Date.now() + 40 * 24 * 3600_000])("refuses the time %s", async (startAt) => {
    const res = await convert(startAt);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorKey: "errors.invalidStartTime" });
    expect((await schedule("00000000-0000-0000-0000-000000000000", { startAt })).status).toBe(400);
  });
});

describe("/api/subscriptions", () => {
  const body = { url: VALID_URL, format: "audio", quality: "320" };
  const LIST = { folder: "/kept", subscriptions: [], jobs: [] };

  it("lists what is followed and follows a list", async () => {
    expect((await request(app).get("/api/subscriptions")).body).toEqual(LIST);
    jest.mocked(follow).mockResolvedValueOnce(null);
    expect((await request(app).post("/api/subscriptions").send(body)).body).toEqual(LIST);
    expect(follow).toHaveBeenCalledWith(expect.objectContaining({ url: VALID_URL, quality: "320" }), platform);
  });

  it("says why something can't be followed", async () => {
    expect((await request(app).post("/api/subscriptions").send({ ...body, url: "nope" })).body).toEqual({ errorKey: "errors.invalidUrl" });
    jest.mocked(follow).mockResolvedValueOnce("errors.alreadyFollowed");
    expect((await request(app).post("/api/subscriptions").send(body)).body).toEqual({ errorKey: "errors.alreadyFollowed" });
    jest.mocked(follow).mockRejectedValueOnce(new Error("offline"));
    expect((await request(app).post("/api/subscriptions").send(body)).status).toBe(502);
    platform = fakePlatform() as typeof platform;
    expect((await request(app).post("/api/subscriptions").send(body)).body).toEqual({ errorKey: "errors.cannotFollow" });
  });

  it("changes, checks and unfollows", async () => {
    jest.mocked(changeSubscription).mockReturnValueOnce(true).mockReturnValueOnce(true).mockReturnValueOnce(false);
    await request(app).post("/api/subscriptions/a").send({ isPaused: true, format: "video", quality: "nope" }).expect(200);
    expect(changeSubscription).toHaveBeenLastCalledWith("a", { isPaused: true });
    await request(app).post("/api/subscriptions/a").send({ format: "video", quality: "720" }).expect(200);
    expect(changeSubscription).toHaveBeenLastCalledWith("a", { format: "video", quality: "720" });
    await request(app).post("/api/subscriptions/a").expect(404);
    await request(app).post("/api/subscriptions/a/check").expect(200);
    expect(checkSubscription).toHaveBeenCalledWith("a");
    await request(app).delete("/api/subscriptions/a").expect(200);
    expect(unfollow).toHaveBeenCalledWith("a");
  });
});
