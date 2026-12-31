import os from "node:os";
import { homeNetworkAddresses } from "../../../server/wifi/addresses.js";

const entry = (address: string, overrides: Partial<os.NetworkInterfaceInfo> = {}) =>
  ({ address, family: "IPv4", internal: false, ...overrides }) as os.NetworkInterfaceInfo;

afterEach(() => jest.restoreAllMocks());

it("lists the addresses at home, the likeliest first, and nothing else", () => {
  jest.spyOn(os, "networkInterfaces").mockReturnValue({
    Ethernet: [entry("172.20.10.2"), entry("10.0.0.5"), entry("fe80::1", { family: "IPv6" as never })],
    WLAN: [entry("192.168.0.7")],
    Mobile: [entry("84.112.3.4"), entry("172.15.0.1")],
    Loopback: [entry("127.0.0.1", { internal: true })],
    "vEthernet (WSL)": [entry("172.18.0.1")],
    Empty: undefined,
  });
  expect(homeNetworkAddresses()).toEqual(["192.168.0.7", "10.0.0.5", "172.20.10.2"]);
});
