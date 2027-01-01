import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { isZip, prepareZip, sendZip } from "../../server/zip.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "zip-"));
const song = path.join(folder, "1.mp3");
fs.writeFileSync(song, "la la la");
afterAll(() => fs.rmSync(folder, { recursive: true }));

async function download(id: string): Promise<Buffer> {
  const server = http.createServer((_req, res) => sendZip(res, id)).listen(0);
  try {
    return await new Promise((resolve, reject) => {
      const request = http.get({ port: (server.address() as AddressInfo).port }, (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);
      });
      request.on("error", reject);
    });
  } finally {
    server.close();
  }
}

it("packs the files as they are and keeps equal names apart", async () => {
  const names = ["Song.mp3", "song.mp3", "Song (2).mp3", "Song.mp3"];
  const packed = (await download(prepareZip(names.map((name) => ({ filePath: song, name }))))).toString("latin1");
  // Every name stands before its file and once more in the directory at the end.
  const entries = [...packed.matchAll(/PK\x01\x02.{42}([^P]*?\.mp3)/gs)].map((match) => match[1]);
  expect(entries).toEqual(["Song.mp3", "song (2).mp3", "Song (2) (2).mp3", "Song (3).mp3"]);
  expect(packed.split("la la la")).toHaveLength(5);
});

it("breaks the download off if a file is gone", async () => {
  await expect(download(prepareZip([{ filePath: path.join(folder, "gone.mp3"), name: "a.mp3" }]))).rejects.toThrow();
});

it("is there for ten minutes", () => {
  jest.useFakeTimers();
  const id = prepareZip([]);
  expect(isZip(id)).toBe(true);
  jest.advanceTimersByTime(10 * 60 * 1000);
  expect(isZip(id)).toBe(false);
  jest.useRealTimers();
});
