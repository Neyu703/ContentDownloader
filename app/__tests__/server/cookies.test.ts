jest.mock("node:fs", () => ({
  __esModule: true,
  default: {
    existsSync: jest.fn(),
    mkdirSync: jest.fn(),
    writeFileSync: jest.fn(),
    chmodSync: jest.fn(),
    readdirSync: jest.fn(),
    readFileSync: jest.fn(),
    rmSync: jest.fn(),
    statSync: jest.fn(),
  },
}));

import fs from "node:fs";
import path from "node:path";
import { cachedInfo, clearInfoCache, hasCachedInfo } from "../../server/infoCache.js";
import type { VideoInfo } from "../../server/platforms/Platform.js";
import { cookiesArgs, COOKIES_FILE, deleteCookies, deleteSiteCookies, getCookieSites, getCookiesStatus, saveCookies, withCookiesCopy } from "../../server/cookies.js";

afterEach(() => {
  jest.clearAllMocks();
});

describe("metadata cache", () => {
  beforeEach(async () => {
    clearInfoCache();
    await cachedInfo("u", () => Promise.resolve({} as VideoInfo));
  });

  it.each([
    ["storing", () => saveCookies("# Netscape")],
    ["removing", () => deleteCookies()],
  ])("is cleared by %s cookies", (_action, change) => {
    change();
    expect(hasCachedInfo("u")).toBe(false);
  });
});

describe("saveCookies", () => {
  it("creates the containing directory and writes the cookies file", () => {
    saveCookies("# Netscape HTTP Cookie File\n");
    expect(fs.mkdirSync).toHaveBeenCalledWith(expect.stringContaining("data"), { recursive: true });
    expect(fs.writeFileSync).toHaveBeenCalledWith(COOKIES_FILE, "# Netscape HTTP Cookie File\n", {
      encoding: "utf-8",
      mode: 0o600,
    });
  });

  it("locks the file to owner-only read/write, even when overwriting an existing file", () => {
    saveCookies("# Netscape HTTP Cookie File\n");
    expect(fs.chmodSync).toHaveBeenCalledWith(COOKIES_FILE, 0o600);
  });
});

describe("deleteCookies", () => {
  it("removes the cookies file and leftover copies, nothing else", () => {
    jest.mocked(fs.existsSync).mockReturnValue(true);
    jest.mocked(fs.readdirSync).mockReturnValue(["cookies.txt", "cookies-left.txt", "other.txt"] as never);
    deleteCookies();
    expect(jest.mocked(fs.rmSync).mock.calls.map(([file]) => path.basename(String(file)))).toEqual(["cookies.txt", "cookies-left.txt"]);
  });

  it("does nothing when the data folder does not exist", () => {
    jest.mocked(fs.existsSync).mockReturnValue(false);
    deleteCookies();
    expect(fs.rmSync).not.toHaveBeenCalled();
  });
});

describe("withCookiesCopy", () => {
  const files = new Map<string, string>();

  beforeEach(() => {
    files.clear();
    files.set(COOKIES_FILE, "stored");
    jest.mocked(fs.existsSync).mockImplementation((file) => files.has(String(file)));
    jest.mocked(fs.readFileSync).mockImplementation((file) => files.get(String(file)) as string);
    jest.mocked(fs.writeFileSync).mockImplementation((file, text) => void files.set(String(file), String(text)));
    jest.mocked(fs.rmSync).mockImplementation((file) => void files.delete(String(file)));
  });

  /** Runs with cookies while `run` plays yt-dlp, which gets the path of the cookies file it was handed. */
  function runWithCookies(run: (copy: string) => void): Promise<void> {
    return withCookiesCopy(["--cookies", COOKIES_FILE, "url"], async ([, copy]) => run(copy));
  }

  it("leaves arguments without cookies alone", async () => {
    await expect(withCookiesCopy(["url"], async (args) => args)).resolves.toEqual(["url"]);
    expect(fs.writeFileSync).not.toHaveBeenCalled();
  });

  it("hands out an owner-only copy, keeps what was refreshed and removes the copy", async () => {
    await runWithCookies((copy) => {
      expect(copy).not.toBe(COOKIES_FILE);
      expect(files.get(copy)).toBe("stored");
      expect(fs.writeFileSync).toHaveBeenCalledWith(copy, "stored", { encoding: "utf-8", mode: 0o600 });
      files.set(copy, "refreshed");
    });
    expect([...files]).toEqual([[COOKIES_FILE, "refreshed"]]);
  });

  it("does not bring back cookies removed during the run", async () => {
    await runWithCookies((copy) => {
      files.delete(COOKIES_FILE);
      files.set(copy, "refreshed");
    });
    expect([...files]).toEqual([]);
  });

  it("does not overwrite cookies replaced during the run", async () => {
    await runWithCookies((copy) => {
      files.set(copy, "refreshed");
      files.set(COOKIES_FILE, "new login");
    });
    expect([...files]).toEqual([[COOKIES_FILE, "new login"]]);
  });

  it("stores nothing when the cookies were gone before the run", async () => {
    files.clear();
    await runWithCookies((copy) => void files.set(copy, "fresh"));
    expect([...files]).toEqual([]);
  });

  it("keeps the stored cookies and removes the copy when the run fails", async () => {
    const run = runWithCookies((copy) => {
      files.set(copy, "half");
      throw new Error("boom");
    });
    await expect(run).rejects.toThrow("boom");
    expect([...files]).toEqual([[COOKIES_FILE, "stored"]]);
  });
});

describe("logins of single sites", () => {
  const youtube = ".youtube.com\tTRUE\t/\tTRUE\t0\tNAME\ta";
  const tiktok = ".tiktok.com\tTRUE\t/\tTRUE\t0\tNAME\tb";
  const store = (text: string) => {
    jest.mocked(fs.existsSync).mockReturnValue(true);
    jest.mocked(fs.readFileSync).mockReturnValue(text);
    jest.mocked(fs.writeFileSync).mockReset();
  };
  const written = () => jest.mocked(fs.writeFileSync).mock.calls.at(-1)?.[1];

  it("lists them, and adds one to those that are there", () => {
    store(youtube);
    expect(getCookieSites()).toEqual(["youtube.com"]);
    saveCookies(tiktok);
    expect(written()).toBe(`${tiktok}\n${youtube}\n`);
  });

  it("removes one, and the file with the last one", () => {
    store(`${youtube}\n${tiktok}`);
    deleteSiteCookies("youtube.com");
    expect(written()).toBe(tiktok);
    store(tiktok);
    jest.mocked(fs.readdirSync).mockReturnValue(["cookies.txt"] as never);
    jest.mocked(fs.rmSync).mockReset();
    deleteSiteCookies("tiktok.com");
    expect(fs.writeFileSync).not.toHaveBeenCalled();
    expect(fs.rmSync).toHaveBeenCalledWith(COOKIES_FILE, { force: true });
  });

  it("there are none without a file", () => {
    jest.mocked(fs.existsSync).mockReturnValue(false);
    expect(getCookieSites()).toEqual([]);
    deleteSiteCookies("x.com");
    expect(fs.writeFileSync).not.toHaveBeenCalled();
  });
});

describe("getCookiesStatus", () => {
  it("reports absence when no cookies file exists", () => {
    jest.mocked(fs.existsSync).mockReturnValue(false);
    expect(getCookiesStatus()).toEqual({ present: false, updatedAt: null });
  });

  it("reports presence and last-modified time when a cookies file exists", () => {
    jest.mocked(fs.existsSync).mockReturnValue(true);
    const mtime = new Date("2026-09-07T12:00:00.000Z");
    jest.mocked(fs.statSync).mockReturnValue({ mtime } as never);
    expect(getCookiesStatus()).toEqual({ present: true, updatedAt: mtime.toISOString() });
  });
});

describe("cookiesArgs", () => {
  it("returns an empty array when no cookies file exists", () => {
    jest.mocked(fs.existsSync).mockReturnValue(false);
    expect(cookiesArgs()).toEqual([]);
  });

  it("returns the --cookies flag when a cookies file exists", () => {
    jest.mocked(fs.existsSync).mockReturnValue(true);
    expect(cookiesArgs()).toEqual(["--cookies", COOKIES_FILE]);
  });
});
