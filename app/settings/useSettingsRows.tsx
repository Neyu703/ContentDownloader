import { useState, type ReactElement } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { Notice } from "@neyu703/react-lib/native";
import { loadAppIcon, saveAppIcon } from "../appIcons/appIcon";
import { findMotif, STANDARD_APP_ICON_ID, type AppIconId } from "../appIcons/registry";
import { useBackground } from "../backgrounds/BackgroundContext";
import { backgroundRegistry } from "../backgrounds/registry";
import { BackupImportSheet } from "../components/BackupImportSheet";
import { downloader } from "../downloader";
import { saveDownloadOptions, useDownloadOptions, type DownloadOptions } from "../downloader/downloadOptions";
import { usePresets } from "../downloader/presets";
import { useAppInstall } from "../hooks/useAppInstall";
import { useBackup } from "../hooks/useBackup";
import { useServerAccess } from "../hooks/useServerAccess";
import { useUpdateDownload } from "../hooks/useUpdateDownload";
import i18n from "../i18n";
import { loadLanguageSetting, resolveLanguage, saveLanguageSetting, type LanguageSetting } from "../i18n/languagePreference";
import { useStoredSetting } from "../lib/restoredSettings";
import { useTheme } from "../theme/ThemeContext";
import { AppIconPage } from "./AppIconPage";
import { BackgroundPage } from "./BackgroundPage";
import { DisplayPage } from "./DisplayPage";
import { EnginePage } from "./EnginePage";
import { FileNamePage } from "./FileNamePage";
import { LanguagePage } from "./LanguagePage";
import { PresetsPage } from "./PresetsPage";
import { SegmentsPage } from "./SegmentsPage";
import type { PageId, RowId, SubPageId } from "./settingsLayout";
import { TILE, type RowIcon, type RowSpec } from "./SettingsRow";
import { SettingsSheets, type SheetId } from "./SettingsSheets";
import { SubscriptionsPage } from "./SubscriptionsPage";
import { ThemePage } from "./ThemePage";
import { useDownloadSettings } from "./useDownloadSettings";
import { useLanguageNames } from "./useLanguageNames";
import { useUpdateRows } from "./useUpdateRows";

export const PAGE_TITLE_KEYS: Record<PageId, string> = {
  theme: "settings.theme",
  background: "settings.backgroundButton",
  appIcon: "appIcon.title",
  display: "settings.displayButton",
  language: "settings.language",
  presets: "presets.title",
  subscriptions: "subscriptions.title",
  fileName: "fileName.title",
  segments: "segments.title",
  engine: "engine.title",
  advanced: "settings.advanced",
};

/**
 * Every setting as a row, with the pages and sheets the rows open. A row that does not apply on this
 * platform or device is missing.
 */
export function useSettingsRows({
  onOpenPage,
  currentPages,
}: {
  onOpenPage: (id: PageId, isNested: boolean) => void;
  /** The pages open next to the list, whose rows are marked. */
  currentPages: PageId[];
}) {
  const { palette } = useTheme();
  const { backgroundId } = useBackground();
  const { t: translate } = useTranslation();
  const languageNames = useLanguageNames();
  const [languageSetting, setLanguageSetting] = useState<LanguageSetting>("system");
  const [appIconId, setAppIconId] = useState<AppIconId>(STANDARD_APP_ICON_ID);
  const [openSheet, setOpenSheet] = useState<SheetId | null>(null);
  const downloads = useDownloadSettings();
  const downloadOptions = useDownloadOptions();
  const presetCount = usePresets().list.length;
  const access = useServerAccess();
  // Another device in the home network: it downloads, the computer with the server is managed there.
  const isPairedDevice = access === "paired" || access === "pairingRequired";
  const backup = useBackup();
  const updateRows = useUpdateRows();
  const updateDownload = useUpdateDownload();
  const installApp = useAppInstall();

  useStoredSetting(loadLanguageSetting, setLanguageSetting);
  useStoredSetting(loadAppIcon, setAppIconId);

  async function handleAppIconChange(next: AppIconId) {
    await saveAppIcon(next);
    setAppIconId(next);
  }

  async function handleLanguageChange(next: LanguageSetting) {
    setLanguageSetting(next);
    await saveLanguageSetting(next);
    i18n.changeLanguage(resolveLanguage(next));
  }

  const action = (labelKey: string, icon: RowIcon, iconColor: string, onClick: () => void): Extract<RowSpec, { kind: "action" }> => ({
    kind: "action",
    label: translate(labelKey),
    icon,
    iconColor,
    onClick,
  });
  const sheetRow = (labelKey: string, icon: RowIcon, iconColor: string, sheet: SheetId, value?: string): RowSpec => ({
    ...action(labelKey, icon, iconColor, () => setOpenSheet(sheet)),
    value,
    trailing: "page",
  });
  const pageRow = (id: PageId, icon: RowIcon, iconColor: string, value?: string): RowSpec => ({
    kind: "action",
    label: translate(PAGE_TITLE_KEYS[id]),
    value,
    icon,
    iconColor,
    trailing: "page",
    current: currentPages.includes(id),
    onClick: (isNested) => onOpenPage(id, isNested),
  });
  const switchRow = (labelKey: string, icon: RowIcon, iconColor: string, checked: boolean, onChange: (checked: boolean) => void): RowSpec => ({
    kind: "switch",
    label: translate(labelKey),
    icon,
    iconColor,
    checked,
    onChange,
  });

  const changeOptions = (change: Partial<DownloadOptions>) => void saveDownloadOptions({ ...downloadOptions, ...change });

  const chosenBackground = backgroundRegistry.find((entry) => entry.id === backgroundId);
  const { downloadsFolderName, isPickingFolder, parallelCount } = downloads;

  const rows: Partial<Record<RowId, RowSpec>> = {
    theme: pageRow("theme", "color-palette", TILE.indigo, palette.name),
    background: pageRow("background", "image", TILE.teal, translate(chosenBackground?.labelKey ?? "background.none")),
    appIcon: pageRow("appIcon", "apps", TILE.pink, translate(`appIcon.motif.${findMotif(appIconId).id}`)),
    display: pageRow("display", "text", TILE.orange),
    language: pageRow("language", "language", TILE.blue, languageNames[languageSetting]),
    autoSave: switchRow("settings.autoSave", "download", TILE.blue, downloads.isAutoSaveOn, downloads.changeAutoSave),
    presets: pageRow("presets", "options", TILE.indigo, presetCount > 0 ? String(presetCount) : undefined),
    storage: sheetRow("storage.title", "pie-chart", TILE.orange, "storage"),
    advanced: pageRow("advanced", "settings", TILE.grey),
    changelog: sheetRow("settings.showChangelog", "newspaper", TILE.violet, "changelog"),
    supportedSites: sheetRow("settings.supportedSites", "globe", TILE.blue, "sites"),
    version: { kind: "action", label: translate("settings.version"), value: Constants.expoConfig?.version ?? "" },
    playsEverywhere: switchRow("settings.playsEverywhere", "tv", TILE.indigo, downloadOptions.playsEverywhere, (playsEverywhere) =>
      changeOptions({ playsEverywhere })
    ),
    segments: pageRow("segments", "cut", TILE.pink, translate(downloadOptions.isSkippingSegments ? "segments.on" : "segments.off")),
    evenLoudness: switchRow("settings.evenLoudness", "volume-medium", TILE.pink, downloadOptions.isLoudnessEven, (isLoudnessEven) =>
      changeOptions({ isLoudnessEven })
    ),
    fileName: pageRow("fileName", "pricetag", TILE.violet, downloadOptions.nameParts.map((part) => translate(`fileName.part.${part}`)).join(", ")),
    statistics: sheetRow("statistics.title", "stats-chart", TILE.green, "statistics"),
    exportBackup: action("backup.export", "share-outline", TILE.blue, () => void backup.exportBackup()),
    importBackup: action("backup.import", "document-outline", TILE.green, () => void backup.pickBackup()),
    engine: pageRow("engine", "construct", TILE.brown),
  };

  if (downloader.setWifiOnly) rows.wifiOnly = switchRow("settings.wifiOnly", "wifi", TILE.blue, downloads.isWifiOnly, downloads.changeWifiOnly);
  if (downloader.pickDownloadsFolder) {
    rows.downloadsFolder = {
      kind: "action",
      label: translate("settings.downloadsFolder"),
      value: isPickingFolder ? translate("settings.choosingFolder") : (downloadsFolderName ?? translate("settings.downloadsFolderDefault")),
      icon: "folder",
      iconColor: TILE.green,
      trailing: "page",
      onClick: () => void downloads.pickDownloadsFolder(),
      disabled: isPickingFolder,
    };
  }
  if (downloadsFolderName) {
    rows.resetFolder = { kind: "action", label: translate("settings.resetFolderButton"), onClick: () => void downloads.resetDownloadsFolder() };
  }
  // The computer with the server manages them.
  if (!isPairedDevice) rows.subscriptions = pageRow("subscriptions", "repeat", TILE.green);
  if (!isPairedDevice) rows.logins = sheetRow("settings.cookieImportButton", "key", TILE.brown, "cookies");
  if (parallelCount !== null && !isPairedDevice) {
    rows.parallel = sheetRow("settings.parallelDownloads", "layers", TILE.indigo, "parallel", String(parallelCount));
  }
  if (Platform.OS === "android") {
    rows.vibration = switchRow("settings.vibration", "phone-portrait", TILE.grey, downloadOptions.isVibrating, (isVibrating) =>
      changeOptions({ isVibrating })
    );
  }
  if (Platform.OS === "web") rows.bookmarklet = sheetRow("bookmarklet.title", "bookmark", TILE.violet, "bookmarklet");
  if (installApp) rows.installApp = action("settings.installApp", "desktop", TILE.green, installApp);
  if (access === "local") rows.wifiAccess = sheetRow("wifi.title", "wifi", TILE.teal, "wifi");
  if (downloader.setServerKey && !isPairedDevice) rows.serverKey = sheetRow("settings.serverKeyButton", "lock-closed", TILE.grey, "serverKey");
  if (updateDownload) Object.assign(rows, updateRows);
  if (downloader.saveDebugLog) rows.report = sheetRow("report.title", "bug", TILE.pink, "report");

  const pages: Record<SubPageId, ReactElement> = {
    theme: <ThemePage />,
    background: <BackgroundPage />,
    appIcon: <AppIconPage value={appIconId} onChange={handleAppIconChange} />,
    display: <DisplayPage />,
    language: <LanguagePage value={languageSetting} onChange={handleLanguageChange} />,
    presets: <PresetsPage />,
    subscriptions: <SubscriptionsPage />,
    fileName: <FileNamePage />,
    segments: <SegmentsPage />,
    engine: <EnginePage canUpdate={!isPairedDevice} />,
  };

  const sheets = (
    <>
      <BackupImportSheet backup={backup.picked} onClose={backup.dismissPicked} onImport={backup.importBackup} />
      <SettingsSheets
        openSheet={openSheet}
        onClose={() => setOpenSheet(null)}
        parallelCount={parallelCount}
        onParallelChange={(count) => void downloads.changeParallelCount(count)}
      />
    </>
  );

  const notice = backup.message && <Notice tone={backup.message.isError ? "error" : "info"}>{backup.message.text}</Notice>;

  return {
    rows,
    pages,
    sheets,
    notice,
    clearNotice: backup.clearMessage,
    /** The device is not the one with the server, which alone can update yt-dlp. */
    isPairedDevice,
  };
}
