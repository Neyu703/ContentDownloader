import { EventEmitter } from "node:events";

jest.mock("node:child_process", () => ({ spawn: jest.fn() }));

import { spawn } from "node:child_process";
import { runYtDlp } from "../../server/ytdlpProcess.js";

const PID = 4242;

function createFakeChild() {
  return Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
    pid: PID,
    kill: jest.fn(),
  });
}

function mockNextSpawn(child: EventEmitter): void {
  jest.mocked(spawn).mockReturnValueOnce(child as never);
}

const realPlatform = process.platform;

function onPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", { value: platform });
}

afterEach(() => {
  onPlatform(realPlatform);
  jest.resetAllMocks();
});

describe("runYtDlp with an abort signal", () => {
  it("does not start yt-dlp when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(runYtDlp(["x"], undefined, controller.signal)).rejects.toThrow(/abort/i);
    expect(spawn).not.toHaveBeenCalled();
  });

  it("interrupts the process on POSIX and only rejects once it has closed", async () => {
    onPlatform("linux");
    const child = createFakeChild();
    mockNextSpawn(child);
    const controller = new AbortController();
    const onSettled = jest.fn();
    const promise = runYtDlp(["x"], undefined, controller.signal);
    promise.then(onSettled, onSettled);

    controller.abort();
    await Promise.resolve();
    expect(child.kill).toHaveBeenCalledWith("SIGINT");
    expect(onSettled).not.toHaveBeenCalled();

    // Even a clean exit counts as cancelled.
    child.emit("close", 0);
    await expect(promise).rejects.toThrow(/abort/i);
  });

  it("kills the whole process tree on Windows", async () => {
    onPlatform("win32");
    const child = createFakeChild();
    const killer = new EventEmitter();
    mockNextSpawn(child);
    mockNextSpawn(killer);
    const controller = new AbortController();
    const promise = runYtDlp(["x"], undefined, controller.signal);

    controller.abort();

    expect(spawn).toHaveBeenLastCalledWith("taskkill", ["/pid", String(PID), "/T", "/F"], { windowsHide: true });
    expect(child.kill).not.toHaveBeenCalled();
    killer.emit("error", new Error("taskkill missing"));
    expect(child.kill).toHaveBeenCalledWith();

    child.emit("close", 1);
    await expect(promise).rejects.toThrow(/abort/i);
  });

  it("stops listening once the process has closed", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const controller = new AbortController();
    const promise = runYtDlp(["x"], undefined, controller.signal);

    child.emit("close", 0);
    await promise;
    controller.abort();

    expect(child.kill).not.toHaveBeenCalled();
  });
});
