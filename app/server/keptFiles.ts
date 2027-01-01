import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findDownloadFile } from "./downloadFiles.js";
import { log } from "./log.js";
import type { ConvertResult } from "./platforms/Platform.js";
import { errorMessage, sanitizeFilename } from "./utils.js";

/** Where the files of followed lists are kept, since the server drops its own copies after some hours. */
export const keptFolder = (): string => process.env.SUBSCRIPTION_DIR || path.join(os.homedir(), "Downloads", "Reaper");

/** Never overwrites: a second file of the same name gets a number. */
async function copyBeside(source: string, folder: string, name: string): Promise<void> {
  const extension = path.extname(source);
  for (let copy = 1; ; copy++) {
    const target = path.join(folder, `${name}${copy > 1 ? ` (${copy})` : ""}${extension}`);
    try {
      return await fs.promises.copyFile(source, target, fs.constants.COPYFILE_EXCL);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
}

/** Copies what a download has made into `folder`; undefined if that did not work, and the files stay where they are. */
export async function keepFiles(result: ConvertResult, folder: string): Promise<{ folder: string } | undefined> {
  try {
    await fs.promises.mkdir(folder, { recursive: true });
    const files = result.tracks ?? [{ id: result.id, title: result.title }];
    for (const { id, title } of files) {
      const source = findDownloadFile(id, (name) => name === `${id}.${result.ext}`);
      if (!source) return undefined;
      await copyBeside(source, folder, sanitizeFilename(title).slice(0, 150));
    }
    return { folder: path.basename(folder) };
  } catch (err) {
    log.warn("follows.keep", "Eine Datei lässt sich nicht in den Ordner kopieren", { folder, error: errorMessage(err) });
    return undefined;
  }
}
