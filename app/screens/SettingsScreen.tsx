import { useEffect, useRef, useState, type ReactElement } from "react";
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Notice, Segmented, Sheet, SwitchRow } from "@neyu703/react-lib/native";
import { loadAppIcon, saveAppIcon } from "../appIcons/appIcon";
import { findMotif, STANDARD_APP_ICON_ID, type AppIconId } from "../appIcons/registry";
import { useBackground } from "../backgrounds/BackgroundContext";
import { backgroundRegistry } from "../backgrounds/registry";
import { BackupImportSheet } from "../components/BackupImportSheet";
import { BookmarkletSheet } from "../components/BookmarkletSheet";
import { ChangelogModal } from "../components/ChangelogModal";
import { CookieImportModal } from "../components/CookieImportModal";
import { Icon } from "../components/Icon";
import { ReportSheet } from "../components/ReportSheet";
import { StatisticsSheet } from "../components/StatisticsSheet";
import { StorageSheet } from "../components/StorageSheet";
import { ServerKeyModal } from "../components/ServerKeyModal";
import { SupportedSitesSheet } from "../components/SupportedSitesSheet";
import { WifiAccessModal } from "../components/WifiAccessModal";
import { useServerAccess } from "../hooks/useServerAccess";
import { downloader } from "../downloader";
import { saveDownloadOptions, useDownloadOptions } from "../downloader/downloadOptions";
import { usePresets } from "../downloader/presets";
import { PARALLEL_CHOICES } from "../downloader/types";
import { useAndroidBack } from "../hooks/useAndroidBack";
import { useAppInstall } from "../hooks/useAppInstall";
import { useBackup } from "../hooks/useBackup";
import i18n from "../i18n";
import { loadLanguageSetting, resolveLanguage, saveLanguageSetting, type LanguageSetting } from "../i18n/languagePreference";
import { useStoredSetting } from "../lib/restoredSettings";
import { Enter } from "../motion/Enter";
import { AppIconPage } from "../settings/AppIconPage";
import { BackgroundPage } from "../settings/BackgroundPage";
import { DisplayPage } from "../settings/DisplayPage";
import { EnginePage } from "../settings/EnginePage";
import { FileNamePage } from "../settings/FileNamePage";
import { LanguagePage } from "../settings/LanguagePage";
import { PresetsPage } from "../settings/PresetsPage";
import { SegmentsPage } from "../settings/SegmentsPage";
import { ThemePage } from "../settings/ThemePage";
import { useLanguageNames } from "../settings/useLanguageNames";
import { useUpdateDownload } from "../hooks/useUpdateDownload";
import { useUpdateRows } from "../settings/useUpdateRows";
import { withFeedback } from "../styles/interactive";
import { MAX_TITLE_SCALE } from "../styles/settings";
import { useStyles } from "../styles/useStyles";
import { useTopInset } from "../styles/useInsets";
import { useTheme } from "../theme/ThemeContext";

type PageId = "theme" | "background" | "appIcon" | "display" | "language" | "presets" | "fileName" | "segments" | "engine";

/** From this width on the list and the open page stand side by side. */
const TWO_PANE_MIN_WIDTH = 840;

/** How far an opening page glides; short, so that it only hints at the direction. */
const PAGE_TRAVEL = 40;

const PAGE_TITLE_KEYS: Record<PageId, string> = {
  theme: "settings.theme",
  background: "settings.backgroundButton",
  appIcon: "appIcon.title",
  display: "settings.displayButton",
  language: "settings.language",
  presets: "presets.title",
  fileName: "fileName.title",
  segments: "segments.title",
  engine: "engine.title",
};

/** Fills of the icon tiles; each keeps the white icon on it readable, in light and dark alike. */
const TILE = {
  indigo: "#5459e8",
  teal: "#0f7f8c",
  orange: "#b85c00",
  blue: "#1769d2",
  green: "#1d7f45",
  brown: "#8a5a2b",
  grey: "#62646c",
  violet: "#8a45c4",
  pink: "#b83268",
} as const;

export function SettingsScreen() {
  const styles = useStyles();
  const { colors, palette } = useTheme();
  const { backgroundId, isActive: isBackgroundActive } = useBackground();
  const { t: translate } = useTranslation();
  const languageNames = useLanguageNames();
  const isTwoPane = useWindowDimensions().width >= TWO_PANE_MIN_WIDTH;
  const [openPage, setOpenPage] = useState<PageId | null>(null);
  const [languageSetting, setLanguageSetting] = useState<LanguageSetting>("system");
  const [appIconId, setAppIconId] = useState<AppIconId>(STANDARD_APP_ICON_ID);
  const [isChangelogVisible, setIsChangelogVisible] = useState(false);
  const [isCookieImportVisible, setIsCookieImportVisible] = useState(false);
  const downloadOptions = useDownloadOptions();
  const presetCount = usePresets().list.length;
  const access = useServerAccess();
  // Another device in the home network: it downloads, the computer with the server is managed there.
  const isPairedDevice = access === "paired" || access === "pairingRequired";
  const [isWifiVisible, setIsWifiVisible] = useState(false);
  const [isReportVisible, setIsReportVisible] = useState(false);
  const [isStorageVisible, setIsStorageVisible] = useState(false);
  const [isStatisticsOpen, setIsStatisticsOpen] = useState(false);
  const [isServerKeyVisible, setIsServerKeyVisible] = useState(false);
  const [downloadsFolderName, setDownloadsFolderName] = useState<string | null>(null);
  const [isPickingFolder, setIsPickingFolder] = useState(false);
  /** null while it is not known, and with a server that always runs two. */
  const [parallelCount, setParallelCount] = useState<number | null>(null);
  const [isSitesOpen, setIsSitesOpen] = useState(false);
  const [isBookmarkletOpen, setIsBookmarkletOpen] = useState(false);
  const [isParallelOpen, setIsParallelOpen] = useState(false);
  const [isAutoSaveOn, setIsAutoSaveOn] = useState(false);
  const [isWifiOnly, setIsWifiOnly] = useState(false);

  // Side by side there is always a page next to the list.
  const page = openPage ?? (isTwoPane ? "theme" : null);
  const isPageOnly = page !== null && !isTwoPane;
  const topInset = useTopInset();
  // The list slides back in from the left, but does not move when the tab is first opened.
  const hasLeftList = useRef(false);
  if (isPageOnly) hasLeftList.current = true;
  const hasWindow = page === "background" && isBackgroundActive;

  useStoredSetting(loadLanguageSetting, setLanguageSetting);
  useStoredSetting(loadAppIcon, setAppIconId);
  useStoredSetting(downloader.getAutoSave, setIsAutoSaveOn);

  useEffect(() => {
    downloader.getDownloadsFolderName?.().then(setDownloadsFolderName);
    downloader.getWifiOnly?.().then(setIsWifiOnly);
    downloader.getParallelDownloads().then(setParallelCount, () => {});
  }, []);

  // Android's back button leaves the open page first.
  useAndroidBack(isPageOnly, () => setOpenPage(null));

  async function handlePickDownloadsFolder() {
    setIsPickingFolder(true);
    try {
      // Only reachable from the row that is rendered for downloaders with a folder picker.
      const name = await downloader.pickDownloadsFolder!();
      // A null result means the user cancelled the picker — keep showing whatever was picked before.
      if (name !== null) setDownloadsFolderName(name);
    } finally {
      setIsPickingFolder(false);
    }
  }

  function handleAutoSaveChange(next: boolean) {
    setIsAutoSaveOn(next);
    downloader.setAutoSave(next);
  }

  function handleWifiOnlyChange(next: boolean) {
    setIsWifiOnly(next);
    // Only reachable from the row that is rendered for downloaders with that setting.
    void downloader.setWifiOnly!(next);
  }

  async function handleParallelChange(count: number) {
    setParallelCount(count);
    // Shows what really applies, should the server be gone.
    await downloader.setParallelDownloads(count).catch(() => setParallelCount(parallelCount));
  }

  async function handleAppIconChange(next: AppIconId) {
    await saveAppIcon(next);
    setAppIconId(next);
  }

  async function handleResetDownloadsFolder() {
    await downloader.resetDownloadsFolder!();
    setDownloadsFolderName(null);
  }

  async function handleLanguageChange(next: LanguageSetting) {
    setLanguageSetting(next);
    await saveLanguageSetting(next);
    i18n.changeLanguage(resolveLanguage(next));
  }

  const backup = useBackup();
  const updateRows = useUpdateRows();
  const updateDownload = useUpdateDownload();
  const installApp = useAppInstall();

  const chosenBackground = backgroundRegistry.find((entry) => entry.id === backgroundId);

  const pageRow = (id: PageId) => ({
    label: translate(PAGE_TITLE_KEYS[id]),
    trailing: "page" as const,
    current: isTwoPane && page === id,
    onClick: () => setOpenPage(id),
  });

  const pages: Record<PageId, ReactElement> = {
    theme: <ThemePage />,
    background: <BackgroundPage />,
    appIcon: <AppIconPage value={appIconId} onChange={handleAppIconChange} />,
    display: <DisplayPage />,
    language: <LanguagePage value={languageSetting} onChange={handleLanguageChange} />,
    presets: <PresetsPage />,
    fileName: <FileNamePage />,
    segments: <SegmentsPage />,
    engine: <EnginePage canUpdate={!isPairedDevice} />,
  };

  const list = (
    <ScrollView style={[styles.settingsColumn, isTwoPane && styles.settingsColumnList]} contentContainerStyle={[styles.settingsColumnScroll, styles.settingsColumnContent, { paddingTop: 24 + topInset }]}>
      <Text style={styles.settingsTitle} maxFontSizeMultiplier={MAX_TITLE_SCALE} accessibilityRole="header">
        {translate("settings.title")}
      </Text>

      <ListGroup title={translate("settings.sectionAppearance")}>
        <ListRow {...pageRow("theme")} icon="color-palette" iconColor={TILE.indigo} value={palette.name} />
        <ListRow
          {...pageRow("background")}
          icon="image"
          iconColor={TILE.teal}
          value={translate(chosenBackground?.labelKey ?? "background.none")}
        />
        <ListRow {...pageRow("appIcon")} icon="apps" iconColor={TILE.pink} value={translate(`appIcon.motif.${findMotif(appIconId).id}`)} />
        <ListRow {...pageRow("display")} icon="text" iconColor={TILE.orange} />
      </ListGroup>

      <ListGroup title={translate("settings.sectionGeneral")}>
        <ListRow {...pageRow("language")} icon="language" iconColor={TILE.blue} value={languageNames[languageSetting]} />
      </ListGroup>

      <ListGroup title={translate("settings.sectionDownloads")}>
        <SwitchRow
          label={translate("settings.autoSave")}
          icon="download"
          iconColor={TILE.blue}
          checked={isAutoSaveOn}
          onChange={handleAutoSaveChange}
        />
        {downloader.setWifiOnly && (
          <SwitchRow
            label={translate("settings.wifiOnly")}
            icon="wifi"
            iconColor={TILE.blue}
            checked={isWifiOnly}
            onChange={handleWifiOnlyChange}
          />
        )}
        {downloader.pickDownloadsFolder && (
          <ListRow
            label={translate("settings.downloadsFolder")}
            value={isPickingFolder ? translate("settings.choosingFolder") : (downloadsFolderName ?? translate("settings.downloadsFolderDefault"))}
            icon="folder"
            iconColor={TILE.green}
            trailing="page"
            onClick={handlePickDownloadsFolder}
            disabled={isPickingFolder}
          />
        )}
        {parallelCount !== null && !isPairedDevice && (
          <ListRow
            label={translate("settings.parallelDownloads")}
            value={String(parallelCount)}
            icon="layers"
            iconColor={TILE.indigo}
            trailing="page"
            onClick={() => setIsParallelOpen(true)}
          />
        )}
        {Platform.OS === "android" && (
          <SwitchRow
            label={translate("settings.vibration")}
            icon="phone-portrait"
            iconColor={TILE.grey}
            checked={downloadOptions.isVibrating}
            onChange={(isVibrating) => void saveDownloadOptions({ ...downloadOptions, isVibrating })}
          />
        )}
        {downloadsFolderName && <ListRow label={translate("settings.resetFolderButton")} onClick={handleResetDownloadsFolder} />}
        <ListRow {...pageRow("presets")} icon="options" iconColor={TILE.indigo} value={presetCount > 0 ? String(presetCount) : undefined} />
        <ListRow
          {...pageRow("fileName")}
          icon="pricetag"
          iconColor={TILE.violet}
          value={downloadOptions.nameParts.map((part) => translate(`fileName.part.${part}`)).join(", ")}
        />
        <ListRow
          {...pageRow("segments")}
          icon="cut"
          iconColor={TILE.pink}
          value={translate(downloadOptions.isSkippingSegments ? "segments.on" : "segments.off")}
        />
        <ListRow label={translate("storage.title")} icon="pie-chart" iconColor={TILE.orange} trailing="page" onClick={() => setIsStorageVisible(true)} />
        <ListRow label={translate("statistics.title")} icon="stats-chart" iconColor={TILE.green} trailing="page" onClick={() => setIsStatisticsOpen(true)} />
        {!isPairedDevice && (
          <ListRow
            label={translate("settings.cookieImportButton")}
            icon="key"
            iconColor={TILE.brown}
            trailing="page"
            onClick={() => setIsCookieImportVisible(true)}
          />
        )}
        {Platform.OS === "web" && (
          <ListRow label={translate("bookmarklet.title")} icon="bookmark" iconColor={TILE.violet} trailing="page" onClick={() => setIsBookmarkletOpen(true)} />
        )}
        {access === "local" && (
          <ListRow label={translate("wifi.title")} icon="wifi" iconColor={TILE.teal} trailing="page" onClick={() => setIsWifiVisible(true)} />
        )}
        {downloader.setServerKey && !isPairedDevice && (
          <ListRow
            label={translate("settings.serverKeyButton")}
            icon="lock-closed"
            iconColor={TILE.grey}
            trailing="page"
            onClick={() => setIsServerKeyVisible(true)}
          />
        )}
      </ListGroup>

      <ListGroup title={translate("settings.sectionVideos")} footer={translate("settings.playsEverywhereFooter")}>
        <SwitchRow
          label={translate("settings.playsEverywhere")}
          icon="tv"
          iconColor={TILE.indigo}
          checked={downloadOptions.playsEverywhere}
          onChange={(playsEverywhere) => void saveDownloadOptions({ ...downloadOptions, playsEverywhere })}
        />
      </ListGroup>

      <ListGroup title={translate("settings.sectionMusic")} footer={translate("settings.evenLoudnessFooter")}>
        <SwitchRow
          label={translate("settings.evenLoudness")}
          icon="volume-medium"
          iconColor={TILE.pink}
          checked={downloadOptions.isLoudnessEven}
          onChange={(isLoudnessEven) => void saveDownloadOptions({ ...downloadOptions, isLoudnessEven })}
        />
      </ListGroup>

      <ListGroup title={translate("backup.title")} footer={translate("backup.footer")}>
        <ListRow label={translate("backup.export")} icon="share-outline" iconColor={TILE.blue} onClick={() => void backup.exportBackup()} />
        <ListRow label={translate("backup.import")} icon="document-outline" iconColor={TILE.green} onClick={() => void backup.pickBackup()} />
      </ListGroup>
      {backup.message && <Notice tone={backup.message.isError ? "error" : "info"}>{backup.message.text}</Notice>}

      <ListGroup title={translate("settings.sectionAbout")} footer={translate("settings.legalNotice")}>
        <ListRow
          label={translate("settings.showChangelog")}
          icon="newspaper"
          iconColor={TILE.violet}
          trailing="page"
          onClick={() => setIsChangelogVisible(true)}
        />
        {updateDownload && updateRows}
        {installApp && <ListRow label={translate("settings.installApp")} icon="desktop" iconColor={TILE.green} onClick={installApp} />}
        <ListRow label={translate("settings.supportedSites")} icon="globe" iconColor={TILE.blue} trailing="page" onClick={() => setIsSitesOpen(true)} />
        <ListRow {...pageRow("engine")} icon="construct" iconColor={TILE.brown} />
        {downloader.saveDebugLog && (
          <ListRow label={translate("report.title")} icon="bug" iconColor={TILE.pink} trailing="page" onClick={() => setIsReportVisible(true)} />
        )}
        <ListRow label={translate("settings.version")} value={Constants.expoConfig?.version ?? ""} />
      </ListGroup>
    </ScrollView>
  );

  return (
    <View style={styles.settingsPage}>
      {!isPageOnly &&
        (isTwoPane ? (
          list
        ) : (
          <Enter key="list" fromX={hasLeftList.current ? -PAGE_TRAVEL : 0} style={styles.settingsColumn}>
            {list}
          </Enter>
        ))}
      {page && (
        // Keyed so every page starts at its top instead of where the previous one was scrolled to.
        <Enter key={page} fromX={isTwoPane ? 0 : PAGE_TRAVEL} style={styles.settingsColumn}>
          <ScrollView contentContainerStyle={styles.settingsColumnScroll}>
            <View style={[styles.settingsColumnContent, { paddingTop: 24 + topInset }]}>
              {isPageOnly && (
                <Pressable
                  style={withFeedback(styles, styles.settingsBack)}
                  onPress={() => setOpenPage(null)}
                  accessibilityRole="button"
                  accessibilityLabel={translate("settings.backToSettings")}
                >
                  <Icon name="chevron-back" size={24} color={colors.accentText} />
                  <Text style={styles.settingsBackText}>{translate("settings.title")}</Text>
                </Pressable>
              )}
              <Text style={styles.settingsTitle} maxFontSizeMultiplier={MAX_TITLE_SCALE} accessibilityRole="header">
                {translate(PAGE_TITLE_KEYS[page])}
              </Text>
            </View>
            {hasWindow && <View style={styles.settingsWindow} />}
            <View style={[styles.settingsColumnContent, styles.settingsColumnFill, !hasWindow && styles.settingsColumnJoined]}>{pages[page]}</View>
          </ScrollView>
        </Enter>
      )}
      <BackupImportSheet backup={backup.picked} onClose={backup.dismissPicked} onImport={backup.importBackup} />
      <Sheet open={isParallelOpen} onClose={() => setIsParallelOpen(false)} title={translate("settings.parallelDownloads")}>
        {parallelCount !== null && (
          <Segmented
            id="parallel-downloads"
            label={translate("settings.parallelDownloads")}
            options={PARALLEL_CHOICES.map((count) => [String(count), String(count)] as const)}
            value={String(parallelCount)}
            onPick={(count) => void handleParallelChange(Number(count))}
          />
        )}
        <Notice tone="info">{translate("settings.parallelHint")}</Notice>
      </Sheet>
      {Platform.OS === "web" && <BookmarkletSheet isOpen={isBookmarkletOpen} onClose={() => setIsBookmarkletOpen(false)} />}
      <SupportedSitesSheet isOpen={isSitesOpen} onClose={() => setIsSitesOpen(false)} />
      <ChangelogModal visible={isChangelogVisible} onClose={() => setIsChangelogVisible(false)} />
      <CookieImportModal visible={isCookieImportVisible} onClose={() => setIsCookieImportVisible(false)} />
      <WifiAccessModal visible={isWifiVisible} onClose={() => setIsWifiVisible(false)} />
      <StatisticsSheet isOpen={isStatisticsOpen} onClose={() => setIsStatisticsOpen(false)} />
      <StorageSheet isOpen={isStorageVisible} onClose={() => setIsStorageVisible(false)} />
      <ReportSheet isOpen={isReportVisible} onClose={() => setIsReportVisible(false)} />
      <ServerKeyModal visible={isServerKeyVisible} onClose={() => setIsServerKeyVisible(false)} />
    </View>
  );
}
