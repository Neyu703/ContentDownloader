import fs from "node:fs";
import path from "node:path";
import { de } from "../../i18n/locales/de";

const APP_DIR = path.join(__dirname, "../..");
const SOURCES = ["components", "screens", "downloader", "hooks", "lib", "navigation", "server", "settings", "appIcons", "backgrounds", "modules/ytdlp/android/src/main"];
const KEY = new RegExp(`["'\`]((?:${Object.keys(de).join("|")})\\.[A-Za-z0-9_]+)["'\`]`, "g");

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return ["dist", "public"].includes(entry.name) ? [] : sourceFiles(file);
    return /\.(tsx?|kt)$/.test(entry.name) ? [file] : [];
  });
}

function isTranslated(key: string): boolean {
  const [section, name] = key.split(".");
  const texts: Record<string, unknown> = de[section as keyof typeof de];
  return name in texts || `${name}_other` in texts;
}

it("has a text for every translation key the app and the server use", () => {
  const used = SOURCES.flatMap((source) => sourceFiles(path.join(APP_DIR, source))).flatMap((file) =>
    Array.from(fs.readFileSync(file, "utf8").matchAll(KEY), (match) => match[1])
  );

  expect(used.length).toBeGreaterThan(50);
  expect(used.filter((key) => !isTranslated(key))).toEqual([]);
});
