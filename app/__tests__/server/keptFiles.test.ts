import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "kept-"));
jest.mock("../../server/downloadFiles.js", () => ({ findDownloadFile: jest.fn() }));
jest.mock("../../server/log.js", () => ({ log: { warn: jest.fn() } }));

import { findDownloadFile } from "../../server/downloadFiles.js";
import { keepFiles, keptFolder } from "../../server/keptFiles.js";
import { log } from "../../server/log.js";

const source = path.join(folder, "id.mp3");
const RESULT = { id: "id", title: "A/B", ext: "mp3" as const, uploader: null, uploadDate: null, resolution: null };

beforeAll(() => fs.writeFileSync(source, "sound"));
beforeEach(() => jest.mocked(findDownloadFile).mockImplementation((id, accept) => (accept(`${id}.mp3`) ? source : null)));
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

it("copies the files beside each other, without overwriting", async () => {
  const target = path.join(folder, "Channel");
  expect(await keepFiles(RESULT, target)).toEqual({ folder: "Channel" });
  expect(await keepFiles(RESULT, target)).toEqual({ folder: "Channel" });
  await keepFiles({ ...RESULT, tracks: [{ id: "t", title: "Track", duration: 1 }] }, target);
  expect(fs.readdirSync(target).sort()).toEqual(["AB (2).mp3", "AB.mp3", "Track.mp3"]);
});

it("keeps nothing if a file is gone or the folder can't be made", async () => {
  jest.mocked(findDownloadFile).mockReturnValue(null);
  expect(await keepFiles(RESULT, path.join(folder, "Empty"))).toBeUndefined();
  expect(await keepFiles(RESULT, source)).toBeUndefined();
  jest.mocked(findDownloadFile).mockReturnValue(path.join(folder, "missing"));
  expect(await keepFiles(RESULT, path.join(folder, "Empty"))).toBeUndefined();
  expect(log.warn).toHaveBeenCalledTimes(2);
});

it("lies in the downloads of the user unless set otherwise", () => {
  expect(keptFolder()).toBe(path.join(os.homedir(), "Downloads", "Reaper"));
  process.env.SUBSCRIPTION_DIR = "/kept";
  expect(keptFolder()).toBe("/kept");
  delete process.env.SUBSCRIPTION_DIR;
});
