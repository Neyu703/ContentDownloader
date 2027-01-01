/** Where every setting stands. Each row is described once, in useSettingsRows, and drawn from these lists. */

export type SubPageId = "theme" | "background" | "appIcon" | "display" | "language" | "presets" | "subscriptions" | "fileName" | "segments" | "engine";
export type PageId = SubPageId | "advanced";

export type RowId =
  | "theme"
  | "background"
  | "appIcon"
  | "display"
  | "language"
  | "autoSave"
  | "wifiOnly"
  | "downloadsFolder"
  | "resetFolder"
  | "presets"
  | "subscriptions"
  | "logins"
  | "storage"
  | "advanced"
  | "changelog"
  | "updateStatus"
  | "supportedSites"
  | "version"
  | "playsEverywhere"
  | "segments"
  | "evenLoudness"
  | "fileName"
  | "parallel"
  | "vibration"
  | "bookmarklet"
  | "installApp"
  | "wifiAccess"
  | "serverKey"
  | "statistics"
  | "exportBackup"
  | "importBackup"
  | "updateCheck"
  | "engine"
  | "report";

export interface SettingsGroup {
  id: string;
  titleKey?: string;
  footerKey?: string;
  rows: RowId[];
}

export const MAIN_GROUPS: SettingsGroup[] = [
  { id: "appearance", titleKey: "settings.sectionAppearance", rows: ["theme", "background", "appIcon", "display", "language"] },
  { id: "downloads", titleKey: "settings.sectionDownloads", rows: ["autoSave", "wifiOnly", "downloadsFolder", "resetFolder", "presets", "subscriptions", "logins", "storage"] },
  { id: "more", rows: ["advanced"] },
  { id: "about", titleKey: "settings.sectionAbout", footerKey: "settings.legalNotice", rows: ["changelog", "updateStatus", "supportedSites", "statistics", "version"] },
];

export const ADVANCED_GROUPS: SettingsGroup[] = [
  { id: "videos", titleKey: "settings.sectionVideos", footerKey: "settings.playsEverywhereFooter", rows: ["playsEverywhere", "segments"] },
  { id: "music", titleKey: "settings.sectionMusic", footerKey: "settings.evenLoudnessFooter", rows: ["evenLoudness"] },
  { id: "files", titleKey: "settings.sectionFiles", rows: ["fileName", "parallel", "vibration"] },
  { id: "browser", titleKey: "settings.sectionBrowser", rows: ["bookmarklet", "installApp", "wifiAccess", "serverKey"] },
  { id: "backup", titleKey: "backup.title", footerKey: "backup.footer", rows: ["exportBackup", "importBackup"] },
  { id: "maintenance", titleKey: "settings.sectionMaintenance", rows: ["updateCheck", "engine", "report"] },
];

/** Settings inside a row's page or sheet that the search lists on their own, named by their text keys. */
export const PART_ROWS: Partial<Record<RowId, string[]>> = {
  theme: ["settings.themeMode"],
  display: ["displaySettings.jobCardSizeLabel", "displaySettings.formSizeLabel", "displaySettings.debugFieldsLabel"],
  background: ["background.own.name"],
  storage: ["storage.cleanUp"],
  engine: ["engine.update"],
};
