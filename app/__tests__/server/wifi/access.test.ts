import fs from "node:fs";
import http from "node:http";
import { homeNetworkAddresses } from "../../../server/wifi/addresses.js";
import * as devices from "../../../server/wifi/devices.js";

jest.mock("../../../server/wifi/addresses.js", () => ({ homeNetworkAddresses: jest.fn() }));
// The real one writes to a file that a running server uses too.
jest.mock("../../../server/wifi/devices.js", () => {
  let isOn = false;
  return {
    isWifiAccessOn: () => isOn,
    saveWifiAccess: (next: boolean) => {
      isOn = next;
    },
    pairedDevices: () => [],
    pairingCode: () => "ABCDEFGH",
  };
});

type Access = typeof import("../../../server/wifi/access.js");
let access: Access;
let port: number;
const log = jest.spyOn(console, "log").mockImplementation(() => {});
const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
const tick = jest.fn();

/** Stands in for the home network, so that no test opens anything to it: every 127.x.x.x is this computer. */
const HOME = "127.0.0.2";
const statusOf = (address: string) =>
  new Promise<number | string>((resolve) => {
    http.get({ host: address, port, agent: false }, (res) => resolve(res.resume().statusCode!)).on("error", () => resolve("refused"));
  });

async function freePort(): Promise<number> {
  const server = http.createServer();
  await new Promise<void>((resolve) => server.listen(0, HOME, resolve));
  const { port: free } = server.address() as { port: number };
  await new Promise((resolve) => server.close(resolve));
  return free;
}

beforeEach(async () => {
  jest.mocked(homeNetworkAddresses).mockReturnValue([HOME]);
  jest.spyOn(global, "setInterval").mockImplementation((callback) => {
    tick.mockImplementation(callback as () => void);
    return { unref: jest.fn() } as never;
  });
  devices.saveWifiAccess(false);
  jest.isolateModules(() => {
    access = require("../../../server/wifi/access.js");
  });
  port = await freePort();
});

afterEach(async () => {
  await access.setWifiAccess(false);
  jest.mocked(global.setInterval).mockRestore();
  jest.clearAllMocks();
});

const start = () => access.startWifiAccess((_req, res) => res.writeHead(204).end(), port);

it("opens nothing before the access is switched on, and closes it again", async () => {
  expect(access.isWifiAccessAvailable()).toBe(false);
  await access.setWifiAccess(false);
  await start();
  expect(access.isWifiAccessAvailable()).toBe(true);
  expect(await statusOf(HOME)).toBe("refused");

  await access.setWifiAccess(true);
  expect(await statusOf(HOME)).toBe(204);
  await access.setWifiAccess(false);
  expect(await statusOf(HOME)).toBe("refused");
});

it("is open after a restart when it was before, and prints how to get in", async () => {
  devices.saveWifiAccess(true);
  await start();
  await new Promise(setImmediate);
  expect(await statusOf(HOME)).toBe(204);
  expect(log).toHaveBeenCalledWith(`WLAN-Zugriff: http://${HOME}:${port}, Code ABCDEFGH`);
});

it("follows the computer to another address", async () => {
  await start();
  await access.setWifiAccess(true);
  jest.mocked(homeNetworkAddresses).mockReturnValue(["127.0.0.3"]);
  tick();
  await access.getWifiStatus();
  expect(await statusOf(HOME)).toBe("refused");
  expect(await statusOf("127.0.0.3")).toBe(204);
});

it("describes itself with a QR code of address and code", async () => {
  jest.spyOn(fs, "existsSync").mockReturnValueOnce(true);
  await start();
  await access.setWifiAccess(true);
  await expect(access.getWifiStatus()).resolves.toEqual({
    isOn: true,
    hasWebApp: expect.any(Boolean),
    urls: [`http://${HOME}:${port}`],
    code: "ABCDEFGH",
    qrCode: expect.stringMatching(/^<svg/),
    devices: [],
  });
});

it("says so when there is no home network", async () => {
  jest.mocked(homeNetworkAddresses).mockReturnValue([]);
  await start();
  await access.setWifiAccess(true);
  await new Promise(setImmediate);
  expect(warn).toHaveBeenCalledWith("WARNUNG: WLAN-Zugriff an, aber dieser Computer ist in keinem Heimnetz.");
  await expect(access.getWifiStatus()).resolves.toMatchObject({ urls: [], qrCode: null });
});

it("leaves out an address that can't be opened", async () => {
  // Reserved for documentation, so no computer has it.
  jest.mocked(homeNetworkAddresses).mockReturnValue(["192.0.2.1"]);
  await start();
  await access.setWifiAccess(true);
  await expect(access.getWifiStatus()).resolves.toMatchObject({ urls: [] });
  expect(warn).toHaveBeenCalled();
});
