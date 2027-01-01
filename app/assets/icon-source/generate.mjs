// Turns icons.mjs into Android vectors and PNGs, the latter with a headless Edge (no dependency).
// Usage: node assets/icon-source/generate.mjs [download-page folder]   (EDGE_PATH overrides the browser)
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { ICONS, monoOwner, toAdaptiveIcon, toColors, toSvg, toVector } from "./icons.mjs";

const EDGE =
  process.env.EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const source = fileURLToPath(new URL(".", import.meta.url));
const assets = join(source, "..");
const windows = join(assets, "..", "windows");
const webRoot = join(assets, "..", "public");
const res = join(assets, "..", "android", "app", "src", "main", "res");
const moduleRes = join(assets, "..", "modules", "ytdlp", "android", "src", "main", "res");
const [standard] = ICONS;

// The part of the 108 canvas a launcher shows of an adaptive icon
const VISIBLE = "18 18 72 72";
// Edge length of the splash tile relative to its canvas, as the previous logo had it
const SPLASH_SHARE = 200 / 288;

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
    context.roundRect(offset, offset, tile, tile, tile * 0.22);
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

/** Packs PNGs of several sizes into one icon for Windows. */
const ico = (pictures) => {
  const directory = Buffer.alloc(6 + pictures.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(pictures.length, 4);
  let offset = directory.length;
  pictures.forEach(({ data, size }, index) => {
    const at = 6 + index * 16;
    // 256 does not fit into the byte and is written as 0.
    directory.set([size % 256, size % 256], at);
    directory.writeUInt16LE(1, at + 4);
    directory.writeUInt16LE(32, at + 6);
    directory.writeUInt32LE(data.length, at + 8);
    directory.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([directory, ...pictures.map(({ data }) => data)]);
};

/** Writes the launcher icons and the splash logo, all of them vectors. */
const writeVectors = () => {
  const write = (folder, name, text, root = res) => {
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, folder, `${name}.xml`), text);
  };
  for (const icon of ICONS) {
    const { id, background, scale, shift, art, mono } = icon;
    const monoId = monoOwner(icon);
    write("drawable", `icon_${id}_foreground`, toVector(art, { scale, shift }));
    if (monoId === id) write("drawable", `icon_${id}_monochrome`, toVector(mono, { scale, shift }));
    write("mipmap-anydpi-v26", `icon_${id}`, toAdaptiveIcon(id, monoId));
    // Android 7 knows no adaptive icons and shows this one as it is.
    write("mipmap-anydpi", `icon_${id}`, toVector(art, { background, scale, shift, size: 48, crop: true }));
  }
  write("values", "icon_colors", toColors(ICONS));
  write("drawable", "splashscreen_logo", toVector(standard.art, { background: standard.background, scale: standard.scale, size: 200, crop: true }));
  write("drawable", "ic_notification", toVector(standard.mono, { scale: 1, size: 24, crop: true }), moduleRes);
};

/** Lists every PNG with its SVG, pixel size and shape. */
const targets = (pages) => {
  const { background, scale, art, mono } = standard;
  const full = toSvg(art, { background, scale, view: VISIBLE });
  const list = [
    { file: join(assets, "icon.png"), markup: full, size: 1024, alpha: false },
    { file: join(assets, "android-icon-foreground.png"), markup: toSvg(art, { scale }), size: 512 },
    { file: join(assets, "android-icon-background.png"), markup: toSvg([], { background, scale }), size: 512 },
    { file: join(assets, "android-icon-monochrome.png"), markup: toSvg(mono, { scale }), size: 432 },
    { file: join(assets, "favicon.png"), markup: full, size: 48, mask: "square" },
    { file: join(assets, "splash-icon.png"), markup: full, size: 1024, mask: "square", share: SPLASH_SHARE },
    // Of the installed web app. Systems cut the maskable one to a shape of their own.
    { file: join(webRoot, "icon-192.png"), markup: full, size: 192, mask: "square" },
    { file: join(webRoot, "icon-512.png"), markup: full, size: 512, mask: "square" },
    { file: join(webRoot, "icon-maskable-512.png"), markup: toSvg(art, { background, scale }), size: 512, alpha: false },
    // Shown in the settings, in the browser also as the icon of the tab.
    ...ICONS.map((icon) => ({
      file: join(assets, "app-icons", `${icon.id}.png`),
      markup: toSvg(icon.art, { background: icon.background, scale: icon.scale, shift: icon.shift, view: VISIBLE }),
      size: 192,
      mask: "square",
    })),
  ];
  if (pages) {
    list.push({ file: join(pages, "icon.png"), markup: full, size: 192 }, { file: join(pages, "favicon.png"), markup: full, size: 48 });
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

mkdirSync(join(assets, "app-icons"), { recursive: true });
writeVectors();
const browser = await startBrowser();
try {
  const list = targets(process.argv[2]);
  const render = async ({ markup, size, mask = "", share = 1, alpha = true }) => {
    const pixels = await browser.evaluate(
      `(${draw})(${JSON.stringify(markup)}, ${size}, ${JSON.stringify(mask)}, ${share})`,
    );
    return png(Buffer.from(pixels, "base64"), size, alpha);
  };
  for (const target of list) writeFileSync(target.file, await render(target));
  const markup = toSvg(standard.art, { background: standard.background, scale: standard.scale, view: VISIBLE });
  const sizes = [];
  for (const size of [16, 24, 32, 48, 64, 256]) sizes.push({ size, data: await render({ markup, size, mask: "square" }) });
  writeFileSync(join(windows, "reaper.ico"), ico(sizes));
  console.log(`${list.length} pictures and ${ICONS.length} launcher icons written`);
} finally {
  await browser.close();
}
