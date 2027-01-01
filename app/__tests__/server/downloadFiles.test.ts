import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const mockDirectory = path.join(os.tmpdir(), `cd-download-files-${process.pid}`);
jest.mock("../../server/environment.js", () => ({
  get DOWNLOADS_DIR() {
    return mockDirectory;
  },
}));

import { DOWNLOAD_TTL_MS, deleteDownloadFiles, findPartialFiles, getStorage, startDownloadSweeps, sweepExpiredDownloads } from "../../server/downloadFiles.js";

const ID = "11111111-2222-3333-4444-555555555555";
const OTHER_ID = "99999999-2222-3333-4444-555555555555";
const HOUR_MS = 60 * 60 * 1000;

function write(name: string): string {
  const filePath = path.join(mockDirectory, name);
  fs.writeFileSync(filePath, "content");
  return filePath;
}

function listed(): string[] {
  return fs.readdirSync(mockDirectory).sort();
}

/** Moves the clock forward: a file's ctime can't be back-dated, so "old" is simulated from "now". */
function hoursLater(hours: number): void {
  const later = Date.now() + hours * HOUR_MS;
  jest.spyOn(Date, "now").mockReturnValue(later);
}

beforeEach(() => {
  fs.mkdirSync(mockDirectory, { recursive: true });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  fs.rmSync(mockDirectory, { recursive: true, force: true });
});

describe("getStorage", () => {
  it("counts the files of this server only, and skips one that is just being removed", () => {
    write(`${ID}.mp3`);
    write(`${OTHER_ID}.mp3`);
    write("notes.txt");
    const realStat = fs.statSync;
    jest.spyOn(fs, "statSync").mockImplementation((target) => {
      if (String(target).includes(OTHER_ID)) throw new Error("ENOENT");
      return realStat(target);
    });
    const { usedMB, freeMB } = getStorage();
    expect(usedMB * 1024 * 1024).toBeCloseTo("content".length);
    expect(freeMB).toBeGreaterThan(0);
  });
});

describe("findPartialFiles", () => {
  it("finds what was loaded of that download", () => {
    write(`${ID}.mp3`);
    write(`${OTHER_ID}.mp4.part`);
    expect(findPartialFiles(ID)).toEqual([]);
    const part = write(`${ID}.mp4.part`);
    expect(findPartialFiles(ID)).toEqual([part]);
  });

  it("finds picture and sound in order, without the fragments", () => {
    const picture = write(`${ID}.f299.mp4.part`);
    const sound = write(`${ID}.f140.mp4.part`);
    write(`${ID}.f299.mp4.part-Frag7`);
    write(`${ID}.f299.mp4.ytdl`);
    expect(findPartialFiles(ID)).toEqual([sound, picture]);
  });

  it("finds nothing once the folder is gone", () => {
    fs.rmSync(mockDirectory, { recursive: true });
    expect(findPartialFiles(ID)).toEqual([]);
  });
});

describe("deleteDownloadFiles", () => {
  it("removes every file of that id, partial ones included, and nothing else", () => {
    write(`${ID}.mp3`);
    write(`${ID}.f137.mp4.part`);
    write(`${OTHER_ID}.mp3`);

    deleteDownloadFiles(ID);

    expect(listed()).toEqual([`${OTHER_ID}.mp3`]);
  });

  it("carries on past a locked file without throwing", () => {
    write(`${ID}.mp3`);
    write(`${ID}.part`);
    const realUnlink = fs.unlinkSync;
    jest.spyOn(fs, "unlinkSync").mockImplementation((target) => {
      if (String(target).endsWith(".mp3")) throw new Error("EBUSY");
      realUnlink(target);
    });

    expect(() => deleteDownloadFiles(ID)).not.toThrow();
    expect(listed()).toEqual([`${ID}.mp3`]);
  });

  it("does not throw when the downloads folder is missing", () => {
    fs.rmSync(mockDirectory, { recursive: true, force: true });
    expect(() => deleteDownloadFiles(ID)).not.toThrow();
  });
});

describe("sweepExpiredDownloads", () => {
  it("lasts six hours", () => {
    expect(DOWNLOAD_TTL_MS).toBe(6 * HOUR_MS);
  });

  it("keeps files younger than the TTL", () => {
    write(`${ID}.mp3`);
    hoursLater(5);

    sweepExpiredDownloads();

    expect(listed()).toEqual([`${ID}.mp3`]);
  });

  it("removes expired files named after a download id, and leaves other files alone", () => {
    write(`${ID}.mp3`);
    write(`${OTHER_ID}.mp4.part`);
    write("notes.txt");
    hoursLater(7);

    sweepExpiredDownloads();

    expect(listed()).toEqual(["notes.txt"]);
  });

  it("spares the files of downloads that are not finished yet, such as paused ones", () => {
    write(`${ID}.mp4.part`);
    write(`${OTHER_ID}.mp4`);
    hoursLater(7);

    sweepExpiredDownloads(new Set([ID]));

    expect(listed()).toEqual([`${ID}.mp4.part`]);
  });

  it("goes by the change time when yt-dlp set the modification time to the upload date", () => {
    const filePath = write(`${ID}.mp3`);
    fs.utimesSync(filePath, new Date("2020-01-01"), new Date("2020-01-01"));

    sweepExpiredDownloads();

    expect(listed()).toEqual([`${ID}.mp3`]);
  });

  it("tolerates a file that vanishes while it is being looked at", () => {
    write(`${ID}.mp3`);
    jest.spyOn(fs, "statSync").mockImplementation(() => {
      throw new Error("ENOENT");
    });

    expect(() => sweepExpiredDownloads()).not.toThrow();
  });

  it("does not throw when the downloads folder is missing", () => {
    fs.rmSync(mockDirectory, { recursive: true, force: true });
    expect(() => sweepExpiredDownloads()).not.toThrow();
  });
});

describe("startDownloadSweeps", () => {
  it("sweeps at once and then every hour", () => {
    jest.useFakeTimers();
    write(`${ID}.mp3`);
    const stale = Date.now() + 7 * HOUR_MS;
    jest.spyOn(Date, "now").mockReturnValue(stale);

    startDownloadSweeps();
    expect(listed()).toEqual([]);

    write(`${OTHER_ID}.mp3`);
    jest.advanceTimersByTime(HOUR_MS);
    expect(listed()).toEqual([]);
  });

  it("asks before every sweep which downloads to spare", () => {
    jest.useFakeTimers();
    write(`${ID}.mp4.part`);
    jest.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * HOUR_MS);
    let unfinished = new Set([ID]);

    startDownloadSweeps(() => unfinished);
    expect(listed()).toEqual([`${ID}.mp4.part`]);
    unfinished = new Set();
    jest.advanceTimersByTime(HOUR_MS);

    expect(listed()).toEqual([]);
  });
});
