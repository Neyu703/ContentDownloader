import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { ServerResponse } from "node:http";
import path from "node:path";
import yazl from "yazl";

interface ZipFile {
  filePath: string;
  /** With its extension. */
  name: string;
}

/** Long enough for the browser to ask for it, and for another try. */
const LIFETIME_MS = 10 * 60 * 1000;

const zips = new Map<string, ZipFile[]>();

/** Two entries of a playlist may have the same title. */
function withUniqueNames(files: ZipFile[]): ZipFile[] {
  const taken = new Set<string>();
  return files.map(({ filePath, name }) => {
    const { name: base, ext } = path.parse(name);
    let unique = name;
    // Windows does not tell upper from lower case.
    for (let count = 2; taken.has(unique.toLowerCase()); count++) unique = `${base} (${count})${ext}`;
    taken.add(unique.toLowerCase());
    return { filePath, name: unique };
  });
}

/** Notes down what goes into a ZIP and returns the id it can be downloaded under for a while. */
export function prepareZip(files: ZipFile[]): string {
  const id = randomUUID();
  zips.set(id, withUniqueNames(files));
  setTimeout(() => zips.delete(id), LIFETIME_MS).unref();
  return id;
}

export const isZip = (id: string): boolean => zips.has(id);

/** Packs while it sends, so that nothing takes up space on the disk. The media files would hardly get smaller by compressing them. */
export function sendZip(res: ServerResponse, id: string): void {
  const zip = new yazl.ZipFile();
  let current: fs.ReadStream | null = null;
  for (const { filePath, name } of zips.get(id)!) {
    zip.addReadStreamLazy(name, { compress: false }, (done) => {
      // Only a broken connection tells the browser that the ZIP is incomplete.
      current = fs.createReadStream(filePath).on("error", () => res.destroy());
      done(null, current);
    });
  }
  // Otherwise the file that is just being read would stay open.
  res.on("close", () => current?.destroy());
  zip.outputStream.pipe(res);
  zip.end();
}
