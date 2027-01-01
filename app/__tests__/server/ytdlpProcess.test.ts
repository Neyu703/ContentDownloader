import { EventEmitter } from "node:events";

jest.mock("node:child_process", () => ({ spawn: jest.fn() }));

import { spawn } from "node:child_process";
import { QUERY_TIMEOUT_MS, runYtDlp, runYtDlpQuery, stopAllProcesses, YtDlpTimeoutError } from "../../server/ytdlpProcess.js";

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

  it.each([["linux", "SIGINT"], ["win32", undefined]] as const)("ends a recording on %s and keeps it, whatever the exit code", async (platform, killSignal) => {
    onPlatform(platform);
    const child = createFakeChild();
    mockNextSpawn(child);
    mockNextSpawn(new EventEmitter());
    const end = new AbortController();
    const promise = runYtDlp(["x"], undefined, undefined, end.signal);
    end.abort();
    child.emit("close", 1);
    await expect(promise).resolves.toBe("");
    if (killSignal) expect(child.kill).toHaveBeenCalledWith(killSignal);
    else expect(spawn).toHaveBeenLastCalledWith("taskkill", expect.arrayContaining([String(PID)]), expect.anything());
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

it("stops what still runs along with the server", async () => {
  onPlatform("linux");
  const [running, ended] = [createFakeChild(), createFakeChild()];
  for (const child of [running, ended]) {
    mockNextSpawn(child);
    void runYtDlp(["x"]).catch(() => {});
  }
  ended.emit("close", 0);
  stopAllProcesses();
  expect(running.kill).toHaveBeenCalledWith("SIGINT");
  expect(ended.kill).not.toHaveBeenCalled();
  running.emit("close", 1);
});

describe("runYtDlpQuery", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("resolves with the output when yt-dlp answers in time", async () => {
    const child = createFakeChild();
    mockNextSpawn(child);
    const promise = runYtDlpQuery(["x"]);

    child.stdout.emit("data", Buffer.from("{}"));
    child.emit("close", 0);

    await expect(promise).resolves.toBe("{}");
    expect(jest.getTimerCount()).toBe(0);
  });

  it("gives up after the limit, even if the process never closes, and kills it if it has to", async () => {
    onPlatform("linux");
    const child = createFakeChild();
    mockNextSpawn(child);
    const expectation = expect(runYtDlpQuery(["x"])).rejects.toThrow(YtDlpTimeoutError);

    await jest.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS);
    await expectation;
    expect(child.kill).toHaveBeenLastCalledWith("SIGINT");
    await jest.advanceTimersByTimeAsync(5000);
    expect(child.kill).toHaveBeenLastCalledWith("SIGKILL");
  });

  it("does not kill a process that exits after the interrupt", async () => {
    onPlatform("linux");
    const child = createFakeChild();
    mockNextSpawn(child);
    const expectation = expect(runYtDlpQuery(["x"], 10)).rejects.toThrow("0.01 s");

    await jest.advanceTimersByTimeAsync(10);
    child.emit("close", null);
    await jest.advanceTimersByTimeAsync(5000);

    await expectation;
    expect(child.kill).toHaveBeenCalledTimes(1);
  });
});
