import path from "node:path";

jest.mock("node:child_process", () => ({ spawn: jest.fn() }));
jest.mock("../../server/utils.js", () => ({ delay: jest.fn(async () => {}) }));

import { spawn } from "node:child_process";
import { EXIT_PORT_TAKEN, launch } from "../../server/launcher.js";

const REAPER = { json: async () => ({ service: "content-downloader-server" }) };
const OTHER = { json: async () => ({}) };
const refused = () => new TypeError("fetch failed");

const fetchMock = jest.fn();
const startServer = jest.fn(async () => {});
const originalFetch = global.fetch;
const originalPath = process.env.PATH;

beforeEach(() => {
  jest.resetAllMocks();
  startServer.mockResolvedValue(undefined);
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = originalFetch;
  process.env.PATH = originalPath;
  delete process.env.REAPER_PACKAGED;
});

it("starts the server with its own tools and then opens the page", async () => {
  fetchMock.mockRejectedValueOnce(refused()).mockRejectedValueOnce(refused()).mockResolvedValue(REAPER);
  expect(await launch([], startServer)).toBeNull();
  expect(startServer).toHaveBeenCalledTimes(1);
  expect(process.env.PATH?.split(path.delimiter)[0]).toBe(path.join(process.cwd(), "tools"));
  expect(process.env.REAPER_PACKAGED).toBe("1");
  expect(spawn).toHaveBeenCalledWith("rundll32", ["url.dll,FileProtocolHandler", "http://localhost:3001"], { windowsHide: true });
});

it("opens no page when it starts together with Windows", async () => {
  fetchMock.mockRejectedValueOnce(refused()).mockResolvedValue(REAPER);
  expect(await launch(["--background"], startServer)).toBeNull();
  expect(spawn).not.toHaveBeenCalled();
});

it("only opens the page if the server runs already", async () => {
  fetchMock.mockResolvedValue(REAPER);
  expect(await launch([], startServer)).toBe(0);
  expect(startServer).not.toHaveBeenCalled();
  expect(spawn).toHaveBeenCalledTimes(1);
});

it.each([
  ["answers", () => fetchMock.mockResolvedValue(OTHER)],
  ["never answers", () => fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"))],
])("says so if another program has the port and %s", async (_case, answer) => {
  answer();
  expect(await launch([], startServer)).toBe(EXIT_PORT_TAKEN);
  expect(startServer).not.toHaveBeenCalled();
});

it("fails if the server never comes up", async () => {
  fetchMock.mockRejectedValue(refused());
  expect(await launch([], startServer)).toBe(1);
  expect(spawn).not.toHaveBeenCalled();
});

it("ends a running server and waits until it is gone", async () => {
  fetchMock.mockResolvedValueOnce(REAPER).mockResolvedValueOnce({}).mockResolvedValueOnce(REAPER).mockRejectedValue(refused());
  expect(await launch(["--quit"], startServer)).toBe(0);
  expect(fetchMock).toHaveBeenCalledWith("http://localhost:3001/api/quit", { method: "POST" });
});

it("has nothing to end without a server, and reports one that stays", async () => {
  fetchMock.mockRejectedValueOnce(refused());
  expect(await launch(["--quit"], startServer)).toBe(0);
  fetchMock.mockResolvedValue(REAPER);
  expect(await launch(["--quit"], startServer)).toBe(1);
});
