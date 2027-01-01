import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "log-"));
jest.spyOn(process, "cwd").mockReturnValue(folder);

const { log, SERVER_LOG_FILE } = require("../../server/log.js") as typeof import("../../server/log.js");
const print = { log: jest.spyOn(console, "log"), warn: jest.spyOn(console, "warn"), error: jest.spyOn(console, "error") };

beforeEach(() => Object.values(print).forEach((spy) => spy.mockReset()));
afterAll(() => fs.rmSync(folder, { recursive: true }));

const lines = () => fs.readFileSync(SERVER_LOG_FILE, "utf-8").trim().split("\n").map((line) => JSON.parse(line) as unknown);

it("writes to the terminal and one JSON object per line to the file", () => {
  log.info("a.b", "started", { port: 1 });
  log.warn("c", "no luck", { error: "offline" });
  log.error("d", "over");
  expect(lines()).toEqual([
    { time: expect.any(String), level: "info", event: "a.b", message: "started", port: 1 },
    { time: expect.any(String), level: "warn", event: "c", message: "no luck", error: "offline" },
    { time: expect.any(String), level: "error", event: "d", message: "over" },
  ]);
  expect([print.log, print.warn, print.error].map((spy) => spy.mock.calls)).toEqual([[["started"]], [["WARNUNG: no luck: offline"]], [["FEHLER: over"]]]);
});

it("begins a new file once it is full, and keeps the one before", () => {
  fs.writeFileSync(SERVER_LOG_FILE, "x".repeat(1024 * 1024 + 1));
  log.info("a", "fresh");
  expect(lines()).toHaveLength(1);
  expect(fs.readdirSync(path.dirname(SERVER_LOG_FILE)).sort()).toEqual(["server.log", "server.old.log"]);
});

it("carries on if it can not be written", () => {
  jest.spyOn(fs, "appendFileSync").mockImplementationOnce(() => {
    throw new Error("disk full");
  });
  expect(() => log.info("a", "b")).not.toThrow();
});
