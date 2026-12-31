import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n, { initI18n } from "../../i18n";
import { hasSettings, parseBackup, readSettings, restoreSettings, serialiseBackup, type Backup } from "../../lib/backup";
import type { HistoryEntry } from "../../lib/downloadHistory";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

initI18n("de");

const entry: HistoryEntry = {
  id: "a",
  url: "https://youtu.be/a",
  format: "audio",
  quality: "opus",
  title: "Song",
  thumbnail: null,
  result: "/cache/a.opus",
  ext: "opus",
  createdAt: 1,
  completedAt: 2,
  pinned: true,
};
const full: Backup = { entries: [entry], settings: { theme: "dark", palette: "nord" }, autoSave: true };

beforeEach(() => AsyncStorage.clear());

it("round-trips history and settings, but not the local result", () => {
  expect(parseBackup(serialiseBackup(full))).toEqual({ ...full, entries: [{ ...entry, result: null }] });
});

it("reads exports of the history only", () => {
  const backup = parseBackup(JSON.stringify({ app: "reaper", version: 1, entries: [entry, { id: 3 }] }))!;
  expect(backup).toEqual({ entries: [{ ...entry, result: null }], settings: {}, autoSave: null });
  expect(hasSettings(backup)).toBe(false);
});

it("ignores settings it does not know or that are no text", () => {
  const settings = { theme: 3, serverKey: "secret", language: "en", autoSave: "yes" };
  const backup = parseBackup(JSON.stringify({ app: "reaper", version: 2, entries: [], settings }))!;
  expect(backup.settings).toEqual({ language: "en" });
  expect(backup.autoSave).toBeNull();
  expect(hasSettings(backup)).toBe(true);
  expect(hasSettings({ ...backup, settings: {}, autoSave: false })).toBe(true);
});

it.each([
  "not json",
  "null",
  "7",
  JSON.stringify({ app: "other", version: 1, entries: [] }),
  JSON.stringify({ app: "reaper", version: 3, entries: [] }),
  JSON.stringify({ app: "reaper", version: 1, entries: {} }),
])("rejects %s", (text) => {
  expect(parseBackup(text)).toBeNull();
});

it("never reads cookies or the server key", async () => {
  await AsyncStorage.setItem("contentdownloader.serverKey", "secret");
  await AsyncStorage.setItem("contentdownloader.palette", "nord");
  expect(await readSettings()).toEqual({ palette: "nord" });
});

it("restores what the backup holds, leaves the rest and switches the language", async () => {
  await AsyncStorage.setItem("contentdownloader.palette", "nord");
  await restoreSettings({ language: "en", theme: "light" });
  expect(await readSettings()).toEqual({ palette: "nord", language: "en", theme: "light" });
  expect(i18n.language).toBe("en");
});
