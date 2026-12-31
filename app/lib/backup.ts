import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "../i18n";
import { loadLanguageSetting, resolveLanguage } from "../i18n/languagePreference";
import { isHistoryEntry, type HistoryEntry } from "./downloadHistory";
import { announceRestoredSettings } from "./restoredSettings";

const APP_ID = "reaper";
/** 1 held the history only. */
const FORMAT_VERSION = 2;

export const BACKUP_FILENAME = "reaper-backup.json";

/** Everything that may leave the device. Cookies and the server key are left out on purpose. */
const SETTING_KEYS = {
  theme: "contentdownloader.themeSetting",
  palette: "contentdownloader.palette",
  background: "contentdownloader.backgroundSetting",
  language: "contentdownloader.languageSetting",
  display: "contentdownloader.displayPreferences",
  format: "contentdownloader.formatPreference",
} as const;

type SettingName = keyof typeof SETTING_KEYS;
/** The settings as they are stored; each one's own parser copes with values it does not know. */
export type StoredSettings = Partial<Record<SettingName, string>>;

export interface Backup {
  entries: HistoryEntry[];
  settings: StoredSettings;
  autoSave: boolean | null;
}

const SETTING_NAMES = Object.keys(SETTING_KEYS) as SettingName[];

export async function readSettings(): Promise<StoredSettings> {
  const stored = await Promise.all(SETTING_NAMES.map((name) => AsyncStorage.getItem(SETTING_KEYS[name])));
  return Object.fromEntries(SETTING_NAMES.map((name, index) => [name, stored[index]]).filter(([, value]) => value !== null));
}

/** Replaces the settings the backup holds and shows them right away. */
export async function restoreSettings(settings: StoredSettings): Promise<void> {
  for (const name of SETTING_NAMES) {
    const value = settings[name];
    if (value !== undefined) await AsyncStorage.setItem(SETTING_KEYS[name], value);
  }
  await i18n.changeLanguage(resolveLanguage(await loadLanguageSetting()));
  announceRestoredSettings();
}

/** The backup leaves out `result`: a local path or a server link is worthless on another device. */
export function serialiseBackup({ entries, settings, autoSave }: Backup): string {
  const portable = entries.map((entry) => ({ ...entry, result: null }));
  return JSON.stringify({ app: APP_ID, version: FORMAT_VERSION, entries: portable, settings: { ...settings, autoSave } }, null, 2);
}

/** The valid parts of a backup, or null if the text is none of this app. */
export function parseBackup(text: string): Backup | null {
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return null;
    const { app, version, entries, settings } = data as Record<string, unknown>;
    if (app !== APP_ID || (version !== 1 && version !== FORMAT_VERSION) || !Array.isArray(entries)) return null;
    const { autoSave, ...stored } = (typeof settings === "object" && settings !== null ? settings : {}) as Record<string, unknown>;
    const known = SETTING_NAMES.filter((name) => typeof stored[name] === "string").map((name) => [name, stored[name]]);
    return {
      entries: entries.filter(isHistoryEntry).map((entry) => ({ ...entry, result: null })),
      settings: Object.fromEntries(known),
      autoSave: typeof autoSave === "boolean" ? autoSave : null,
    };
  } catch {
    return null;
  }
}

export function hasSettings({ settings, autoSave }: Backup): boolean {
  return autoSave !== null || Object.keys(settings).length > 0;
}
