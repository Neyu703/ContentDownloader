import fs from "node:fs";
import http, { type RequestListener, type Server } from "node:http";
import path from "node:path";
import qrcode from "qrcode-generator";
import { log } from "../log.js";
import { homeNetworkAddresses } from "./addresses.js";
import { isWifiAccessOn, pairedDevices, pairingCode, saveWifiAccess, type PairedDevice } from "./devices.js";

/** The computer can get another address, for example after it slept. */
const ADDRESS_CHECK_MS = 60_000;

export interface WifiStatus {
  isOn: boolean;
  /** Without the exported web app there is nothing to open on the other device. */
  hasWebApp: boolean;
  /** Where the server can be reached right now, the likeliest first. */
  urls: string[];
  code: string;
  /** An SVG picture of the first url together with the code. */
  qrCode: string | null;
  devices: PairedDevice[];
}

interface Setup {
  handler: RequestListener;
  port: number;
}

let setup: Setup | null = null;
const servers = new Map<string, Server>();

function listen({ handler, port }: Setup, address: string): Promise<void> {
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.once("error", (err) => {
      log.warn("network.address", `WLAN-Zugriff über ${address} nicht möglich`, { error: err.message });
      resolve();
    });
    server.listen(port, address, () => {
      servers.set(address, server);
      resolve();
    });
  });
}

function close(address: string, server: Server): void {
  servers.delete(address);
  server.close();
  server.closeAllConnections();
}

let lastSync = Promise.resolve();

/** Opens and closes servers until there is exactly one for each address, or none while the access is off. */
function syncServers(): Promise<void> {
  // One after another, or two of them would both open the same address.
  lastSync = lastSync.then(openAndClose);
  return lastSync;
}

async function openAndClose(): Promise<void> {
  if (!setup) return;
  const wanted = isWifiAccessOn() ? homeNetworkAddresses() : [];
  [...servers].filter(([address]) => !wanted.includes(address)).forEach(([address, server]) => close(address, server));
  for (const address of wanted) if (!servers.has(address)) await listen(setup, address);
}

/**
 * Prepares the access from the home network. It has servers of its own, bound to the addresses there, so a
 * request can't pretend to come from this computer.
 */
export async function startWifiAccess(handler: RequestListener, port: number): Promise<void> {
  setup = { handler, port };
  await syncServers();
  setInterval(() => void syncServers(), ADDRESS_CHECK_MS).unref();
  if (isWifiAccessOn()) printAccess();
}

/** False while the server listens for other computers by itself (HOST), which this can't add anything to. */
export function isWifiAccessAvailable(): boolean {
  return setup !== null;
}

export async function setWifiAccess(isOn: boolean): Promise<void> {
  saveWifiAccess(isOn);
  await syncServers();
  if (isOn) printAccess();
}

/** The code follows "#", which browsers keep to themselves, so it ends up in no log. */
function pairingUrl(url: string): string {
  return `${url}/#code=${pairingCode()}`;
}

function qrCodeOf(text: string): ReturnType<typeof qrcode> {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  return code;
}

/** Where the server listens right now, the likeliest first. */
function currentUrls(): string[] {
  return homeNetworkAddresses().filter((address) => servers.has(address)).map((address) => `http://${address}:${setup?.port}`);
}

export async function getWifiStatus(): Promise<WifiStatus> {
  await syncServers();
  const urls = currentUrls();
  return {
    isOn: isWifiAccessOn(),
    hasWebApp: fs.existsSync(path.join(process.cwd(), "public", "index.html")),
    urls,
    code: pairingCode(),
    qrCode: urls.length > 0 ? qrCodeOf(pairingUrl(urls[0])).createSvgTag({ scalable: true, margin: 2 }) : null,
    devices: pairedDevices(),
  };
}

function printAccess(): void {
  void syncServers().then(() => {
    const urls = currentUrls();
    if (urls.length === 0) {
      log.warn("network.missing", "WLAN-Zugriff an, aber dieser Computer ist in keinem Heimnetz.");
      return;
    }
    console.log(`WLAN-Zugriff: ${urls.join(" oder ")}, Code ${pairingCode()}`);
    console.log(qrCodeOf(pairingUrl(urls[0])).createASCII(1, 2));
  });
}
