import { cancelDownload, DownloadPausedError, enqueueDownload, moveDownloadToFront, pauseDownload, resumeDownload } from "../../server/downloadQueue.js";

/** Every start of a download, with what ends it. */
let started: { id: string; signal: AbortSignal; end: () => void; stop: () => void }[];

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const startedIds = () => started.map(({ id }) => id);

function add(id: string): void {
  enqueueDownload(id, (signal) => new Promise((resolve, reject) => started.push({ id, signal, end: resolve, stop: () => reject(signal.reason) })));
}

beforeEach(() => {
  started = [];
});

// Whatever is left over would keep its slot for the later tests.
afterEach(async () => {
  ["a", "b", "c", "d"].forEach(cancelDownload);
  for (const { end } of started) end();
  await flush();
});

it("gives a free slot to the first one that waits", async () => {
  ["a", "b", "c", "d"].forEach(add);
  expect(startedIds()).toEqual(["a", "b"]);

  started[1].end();
  await flush();

  expect(startedIds()).toEqual(["a", "b", "c"]);
});

it("moves a waiting download before the others without stopping a running one", async () => {
  ["a", "b", "c", "d"].forEach(add);

  moveDownloadToFront("d");
  moveDownloadToFront("a");
  moveDownloadToFront("unknown");
  started[0].end();
  await flush();

  expect(startedIds()).toEqual(["a", "b", "d"]);
  expect(started[1].signal.aborted).toBe(false);
});

it("frees the slot of a paused download and runs it again after resuming", async () => {
  ["a", "b", "c"].forEach(add);

  pauseDownload("a");
  expect(started[0].signal.reason).toBeInstanceOf(DownloadPausedError);
  started[0].stop();
  await flush();
  expect(startedIds()).toEqual(["a", "b", "c"]);

  resumeDownload("a");
  expect(started).toHaveLength(3);
  started[1].end();
  await flush();
  expect(startedIds()).toEqual(["a", "b", "c", "a"]);
});

it("runs a download again that was resumed before it had stopped", async () => {
  add("a");
  pauseDownload("a");
  resumeDownload("a");
  expect(started).toHaveLength(1);

  started[0].stop();
  await flush();

  expect(startedIds()).toEqual(["a", "a"]);
});

it("does not start a download that was paused while it waited", async () => {
  ["a", "b", "c"].forEach(add);
  pauseDownload("c");

  started[0].end();
  await flush();

  expect(startedIds()).toEqual(["a", "b"]);
});

it("keeps the slot of a cancelled download until it has stopped", async () => {
  ["a", "b", "c"].forEach(add);

  cancelDownload("a");
  expect(started[0].signal.aborted).toBe(true);
  expect(started).toHaveLength(2);

  started[0].end();
  await flush();
  expect(startedIds()).toEqual(["a", "b", "c"]);
});

it("does not run a download again that was cancelled while it stopped for a pause", async () => {
  add("a");
  pauseDownload("a");
  cancelDownload("a");

  started[0].stop();
  await flush();
  resumeDownload("a");

  expect(started).toHaveLength(1);
});

it("ignores downloads it does not know", () => {
  pauseDownload("unknown");
  resumeDownload("unknown");
  cancelDownload("unknown");
  expect(started).toHaveLength(0);
});
