import type { IncomingMessage, ServerResponse } from "node:http";
import http from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";

jest.mock("../../../server/platforms/registry.js", () => ({ detectPlatform: jest.fn(() => null) }));
jest.mock("../../../server/cookies.js", () => ({
  saveCookies: jest.fn(),
  deleteCookies: jest.fn(),
  deleteSiteCookies: jest.fn(),
  getCookieSites: jest.fn(() => ["x.com"]),
  getCookiesStatus: jest.fn(() => ({ present: true, updatedAt: null })),
}));
const mockStatus = { isOn: true, urls: [], devices: [] };
jest.mock("../../../server/wifi/access.js", () => ({
  getWifiStatus: jest.fn(() => Promise.resolve(mockStatus)),
  isWifiAccessAvailable: jest.fn(() => true),
  setWifiAccess: jest.fn(),
}));
jest.mock("../../../server/wifi/devices.js", () => ({
  isPaired: (req: IncomingMessage) => req.headers.cookie === "reaper_device=known",
  pairDevice: jest.fn(),
  removeDevice: jest.fn(),
}));

import { app, wifiApp } from "../../../server/app.js";
import { deleteCookies, saveCookies } from "../../../server/cookies.js";
import { isWifiAccessAvailable, setWifiAccess } from "../../../server/wifi/access.js";
import { pairDevice, removeDevice } from "../../../server/wifi/devices.js";

const KNOWN = "reaper_device=known";
let server: http.Server;
let host: string;

beforeAll(async () => {
  server = http.createServer(wifiApp as (req: IncomingMessage, res: ServerResponse) => void);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
afterEach(() => jest.clearAllMocks());

describe("from the home network", () => {
  it.each([
    ["get", "/api/info?url=x"],
    ["get", "/api/thumbnail?url=x"],
    ["get", "/api/playlist-info?url=x"],
    ["post", "/api/convert"],
    ["get", "/api/job/1"],
    ["delete", "/api/job/1"],
    ["get", "/api/download/00000000-0000-0000-0000-000000000000"],
    ["get", "/api/cookies"],
    ["post", "/api/cookies"],
    ["get", "/api/wifi"],
    ["post", "/api/wifi"],
    ["get", "/api/anything"],
  ] as const)("refuses %s %s to an unknown device", async (method, path) => {
    const res = await request(server)[method](path);
    expect([res.status, res.body]).toEqual([401, { errorKey: "errors.pairingRequired" }]);
  });

  it("tells whether the device is known", async () => {
    expect((await request(server).get("/api/ping")).body.access).toBe("pairingRequired");
    expect((await request(server).get("/api/ping").set("Cookie", KNOWN)).body.access).toBe("paired");
  });

  it("lets a paired device download, and see but not touch the stored login", async () => {
    const known = (method: "get" | "post" | "delete", path: string) => request(server)[method](path).set("Cookie", KNOWN);
    expect((await known("get", "/api/info?url=x")).body).toEqual({ errorKey: "errors.invalidUrl" });
    expect((await known("get", "/api/subscriptions")).status).toBe(200);
    expect((await known("get", "/api/cookies")).body).toEqual({ present: true, updatedAt: null });
    for (const [method, path] of [["post", "/api/cookies"], ["delete", "/api/cookies"], ["post", "/api/engine"], ["get", "/api/wifi"], ["post", "/api/wifi"], ["delete", "/api/wifi/devices/1"], ["post", "/api/subscriptions"], ["delete", "/api/subscriptions/1"]] as const) {
      const res = await known(method, path);
      expect([path, res.status, res.body]).toEqual([path, 403, { errorKey: "errors.localOnly" }]);
    }
    expect(saveCookies).not.toHaveBeenCalled();
    expect(deleteCookies).not.toHaveBeenCalled();
    expect(setWifiAccess).not.toHaveBeenCalled();
  });

  it("trades the code for a cookie", async () => {
    jest.mocked(pairDevice).mockReturnValueOnce({ cookie: "reaper_device=new" });
    const res = await request(server).post("/api/pair").set("User-Agent", "Phone").set("Origin", `http://${host}`).send({ code: "ABCD" });
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toEqual(["reaper_device=new"]);
    expect(pairDevice).toHaveBeenCalledWith("ABCD", "Phone");
  });

  it.each([
    ["errors.wrongCode", 403],
    ["errors.tooManyCodes", 429],
  ] as const)("answers %s with %s", async (errorKey, status) => {
    jest.mocked(pairDevice).mockReturnValueOnce({ errorKey });
    const res = await request(server).post("/api/pair");
    expect([res.status, res.body, res.headers["set-cookie"]]).toEqual([status, { errorKey }, undefined]);
    expect(pairDevice).toHaveBeenCalledWith("", undefined);
  });

  it("refuses other sites, even with a known device", async () => {
    for (const [header, value] of [["Origin", "https://neyu703.github.io"], ["Origin", "http://localhost:3001"], ["Host", "evil.example"]]) {
      const res = await request(server).get("/api/info").set("Cookie", KNOWN).set(header, value);
      expect([res.status, res.body]).toEqual([403, { errorKey: "errors.corsRejected" }]);
    }
  });
});

describe("from this computer", () => {
  it("manages the access", async () => {
    expect((await request(app).get("/api/ping")).body.access).toBe("local");
    expect((await request(app).get("/api/wifi")).body).toEqual(mockStatus);
    expect((await request(app).post("/api/wifi").send({ isOn: true })).body).toEqual(mockStatus);
    expect(setWifiAccess).toHaveBeenCalledWith(true);
    await request(app).post("/api/wifi").send({ isOn: "true" });
    expect(setWifiAccess).toHaveBeenLastCalledWith(false);
    expect((await request(app).delete("/api/wifi/devices/a%20b")).body).toEqual(mockStatus);
    expect(removeDevice).toHaveBeenCalledWith("a b");
  });

  it("has nothing to manage while the server listens for others by itself", async () => {
    jest.mocked(isWifiAccessAvailable).mockReturnValue(false);
    expect((await request(app).get("/api/ping")).body.access).toBe("unmanaged");
    expect((await request(app).get("/api/wifi")).status).toBe(404);
    jest.mocked(isWifiAccessAvailable).mockReturnValue(true);
  });

  it("refuses a foreign name for this computer unless HOST is set", async () => {
    const foreign = () => request(app).get("/api/ping").set("Host", "evil.example");
    expect((await foreign()).status).toBe(403);
    process.env.HOST = "0.0.0.0";
    expect((await foreign()).status).toBe(200);
    delete process.env.HOST;
  });
});
