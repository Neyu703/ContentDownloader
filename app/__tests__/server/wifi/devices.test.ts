import fs from "node:fs";
import type { IncomingMessage } from "node:http";

jest.mock("node:fs", () => ({
  __esModule: true,
  default: { readFileSync: jest.fn(), writeFileSync: jest.fn(), mkdirSync: jest.fn() },
}));

type Devices = typeof import("../../../server/wifi/devices.js");

const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36";
let stored: string | null;

/** A freshly started server with what is stored on disk. */
function start(): Devices {
  let devices!: Devices;
  jest.isolateModules(() => {
    devices = require("../../../server/wifi/devices.js");
  });
  return devices;
}

function request(cookie?: string) {
  return { headers: { cookie } } as IncomingMessage;
}

/** What the browser sends back of a Set-Cookie header. */
function pair(devices: Devices, userAgent?: string): string {
  const result = devices.pairDevice(devices.pairingCode(), userAgent);
  if (!("cookie" in result)) throw new Error(result.errorKey);
  return result.cookie.split(";")[0];
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-31T12:00:00Z") });
  stored = null;
  jest.mocked(fs.readFileSync).mockImplementation(() => {
    if (stored === null) throw new Error("ENOENT");
    return stored;
  });
  jest.mocked(fs.writeFileSync).mockReset().mockImplementation((_file, text) => {
    stored = String(text);
  });
});

afterEach(() => jest.useRealTimers());

describe("switch", () => {
  it("is off at first and remembered afterwards", () => {
    const devices = start();
    expect(devices.isWifiAccessOn()).toBe(false);
    devices.saveWifiAccess(true);
    expect(start().isWifiAccessOn()).toBe(true);
  });

  it("is off when the file is damaged", () => {
    stored = "{";
    expect(start().isWifiAccessOn()).toBe(false);
    stored = '{"isOn":"yes","devices":3}';
    const devices = start();
    expect(devices.isWifiAccessOn()).toBe(false);
    expect(devices.pairedDevices()).toEqual([]);
  });
});

describe("pairing", () => {
  it("lets a device in with the code, however it is written, and uses the code up", () => {
    const devices = start();
    const code = devices.pairingCode();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    const result = devices.pairDevice(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `, ANDROID);
    expect(result).toEqual({ cookie: expect.stringMatching(/^reaper_device=[\w-]{43}; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Strict$/) });
    expect(devices.pairDevice(code)).toEqual({ errorKey: "errors.wrongCode" });
    expect(devices.pairingCode()).not.toBe(code);
  });

  it("recognises the device after a restart and keeps no token in the file", () => {
    const cookie = pair(start(), ANDROID);
    expect(stored).not.toContain(cookie.split("=")[1]);
    const devices = start();
    expect(devices.isPaired(request(`other=1; ${cookie}`))).toBe(true);
    expect(devices.pairedDevices()).toEqual([
      { id: expect.any(String), name: "Android · Chrome", pairedAt: "2026-12-31T12:00:00.000Z", lastSeenAt: "2026-12-31T12:00:00.000Z" },
    ]);
  });

  it("refuses unknown devices", () => {
    const devices = start();
    pair(devices);
    expect(devices.isPaired(request())).toBe(false);
    expect(devices.isPaired(request("reaper_device="))).toBe(false);
    expect(devices.isPaired(request("reaper_device=guess"))).toBe(false);
  });

  it("accepts not even the right code for a while after five wrong ones", () => {
    const devices = start();
    for (let i = 0; i < 5; i++) expect(devices.pairDevice("AAAA")).toEqual({ errorKey: "errors.wrongCode" });
    expect(devices.pairDevice(devices.pairingCode())).toEqual({ errorKey: "errors.tooManyCodes" });
    jest.advanceTimersByTime(60_000);
    expect(devices.pairDevice(devices.pairingCode())).toHaveProperty("cookie");
  });

  it("names a device it can't make out with a question mark", () => {
    const devices = start();
    pair(devices);
    pair(devices, "Mozilla/5.0 (iPhone) Safari/600");
    expect(devices.pairedDevices().map(({ name }) => name)).toEqual(["?", "iPhone · Safari"]);
  });
});

describe("devices", () => {
  it("shuts out a removed one at once and leaves the others in", () => {
    const devices = start();
    const [first, second] = [pair(devices), pair(devices)];
    expect(devices.removeDevice(devices.pairedDevices()[0].id)).toBe(true);
    expect(devices.isPaired(request(first))).toBe(false);
    expect(devices.isPaired(request(second))).toBe(true);
    expect(devices.removeDevice("gone")).toBe(false);
  });

  it("notes when one was last there, at most once an hour", () => {
    const devices = start();
    pair(devices);
    const cookie = pair(devices);
    const writes = jest.mocked(fs.writeFileSync).mock.calls.length;
    devices.isPaired(request(cookie));
    expect(fs.writeFileSync).toHaveBeenCalledTimes(writes);
    jest.advanceTimersByTime(2 * 60 * 60 * 1000);
    devices.isPaired(request(cookie));
    expect(devices.pairedDevices().map(({ lastSeenAt }) => lastSeenAt)).toEqual(["2026-12-31T12:00:00.000Z", "2026-12-31T14:00:00.000Z"]);
  });
});

describe("the end of a pairing", () => {
  const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

  it("comes on the server too, when the browser's cookie has run out", () => {
    const devices = start();
    const cookie = pair(devices);
    jest.advanceTimersByTime(MAX_AGE_MS - 1000);
    expect(devices.isPaired(request(cookie))).toBe(true);
    jest.advanceTimersByTime(1000);
    expect(devices.isPaired(request(cookie))).toBe(false);
    expect(devices.pairedDevices()).toEqual([]);
    expect(JSON.parse(stored!).devices).toEqual([]);
  });

  it("has come for a device without a date", () => {
    stored = JSON.stringify({ isOn: true, devices: [{ id: "a", name: "?", tokenHash: "x" }, null] });
    expect(start().pairedDevices()).toEqual([]);
  });
});
