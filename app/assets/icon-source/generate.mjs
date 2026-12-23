// Rasterises the SVGs next to this file into every app icon, using a headless Edge (no dependency).
// Usage: node assets/icon-source/generate.mjs [download-page folder]   (EDGE_PATH overrides the browser)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const EDGE =
  process.env.EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const source = fileURLToPath(new URL(".", import.meta.url));
const assets = join(source, "..");
const res = join(assets, "..", "android", "app", "src", "main", "res");
const svg = (name) => readFileSync(join(source, `${name}.svg`), "utf8");

// The part of the 108 canvas a launcher shows of an adaptive icon
const VISIBLE = "18 18 72 72";
// Edge length of the splash tile relative to its canvas, as the previous logo had it
const SPLASH_SHARE = 200 / 288;
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

/** Draws one SVG inside the browser and returns the raw RGBA pixels as base64. */
const draw = `async (markup, size, mask, share) => {
  const tile = Math.round(size * share);
  const offset = (size - tile) / 2;
  const image = new Image();
  image.src = "data:image/svg+xml;base64," + btoa(markup.replace("<svg ", '<svg width="' + tile + '" height="' + tile + '" '));
  await image.decode();
  const context = new OffscreenCanvas(size, size).getContext("2d");
  context.drawImage(image, offset, offset, tile, tile);
  if (mask) {
    // Compositing keeps the edge smooth, a clip path would leave it jagged
    context.globalCompositeOperation = "destination-in";
    context.beginPath();
    context.roundRect(offset, offset, tile, tile, tile * (mask === "circle" ? 0.5 : 0.22));
    context.fill();
  }
  const data = context.getImageData(0, 0, size, size).data;
  let binary = "";
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
}`;

/** Encodes RGBA pixels as PNG; without alpha it writes a true RGB file. */
const png = (rgba, size, alpha) => {
  const channels = alpha ? 4 : 3;
  const rows = Buffer.alloc((size * channels + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      rgba.copy(rows, y * (size * channels + 1) + 1 + x * channels, from, from + channels);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, alpha ? 6 : 2], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

/** Lists every output file with its SVG, pixel size and shape. */
const targets = (pages) => {
  const full = svg("full");
  const small = svg("small");
  const foreground = svg("foreground");
  const cropped = (markup) => markup.replace('viewBox="0 0 108 108"', `viewBox="${VISIBLE}"`);
  const background = full.replace(/<g[\s\S]*<\/g>/, "");
  const list = [
    { file: join(assets, "icon.png"), markup: cropped(full), size: 1024, alpha: false },
    { file: join(assets, "android-icon-foreground.png"), markup: foreground, size: 512 },
    { file: join(assets, "android-icon-background.png"), markup: background, size: 512 },
    { file: join(assets, "android-icon-monochrome.png"), markup: foreground, size: 432 },
    { file: join(assets, "favicon.png"), markup: cropped(small), size: 48, mask: "square" },
    { file: join(assets, "splash-icon.png"), markup: cropped(full), size: 1024, mask: "square", share: SPLASH_SHARE },
  ];
  for (const [density, factor] of Object.entries(DENSITIES)) {
    // The launcher files are PNG data with a .webp name; Android reads the content, not the suffix
    const mipmap = (name) => join(res, `mipmap-${density}`, `${name}.webp`);
    const legacy = cropped(48 * factor <= 48 ? small : full);
    list.push(
      { file: mipmap("ic_launcher"), markup: legacy, size: 48 * factor, mask: "square" },
      { file: mipmap("ic_launcher_round"), markup: legacy, size: 48 * factor, mask: "circle" },
      { file: mipmap("ic_launcher_foreground"), markup: foreground, size: 108 * factor },
      { file: mipmap("ic_launcher_background"), markup: background, size: 108 * factor },
      { file: mipmap("ic_launcher_monochrome"), markup: foreground, size: 108 * factor },
      {
        file: join(res, `drawable-${density}`, "splashscreen_logo.png"),
        markup: cropped(full),
        size: 288 * factor,
        mask: "square",
        share: SPLASH_SHARE,
      },
    );
  }
  if (pages) {
    list.push(
      { file: join(pages, "icon.png"), markup: cropped(full), size: 192 },
      { file: join(pages, "favicon.png"), markup: cropped(small), size: 48 },
    );
  }
  return list;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Starts a headless Edge and returns a function that evaluates an expression in its blank page. */
const startBrowser = async () => {
  const profile = mkdtempSync(join(tmpdir(), "icons-"));
  const child = spawn(
    EDGE,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
    { stdio: "ignore", windowsHide: true },
  );
  let port = "";
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(200);
    try {
      port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
    } catch {
      // not written yet
    }
  }
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  let id = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    pending.get(message.id)?.(message);
  };
  const send = (method, params) =>
    new Promise((resolve) => {
      pending.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  return {
    evaluate: async (expression) => {
      const { result } = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    },
    close: async () => {
      await send("Browser.close", {});
      socket.close();
      child.kill();
    },
  };
};

const browser = await startBrowser();
try {
  const list = targets(process.argv[2]);
  for (const { file, markup, size, mask = "", share = 1, alpha = true } of list) {
    const pixels = await browser.evaluate(
      `(${draw})(${JSON.stringify(markup)}, ${size}, ${JSON.stringify(mask)}, ${share})`,
    );
    writeFileSync(file, png(Buffer.from(pixels, "base64"), size, alpha));
  }
  console.log(`${list.length} files written`);
} finally {
  await browser.close();
}
