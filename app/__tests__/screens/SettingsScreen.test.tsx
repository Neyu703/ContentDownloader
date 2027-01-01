import type { ContextType } from "react";
import { BackHandler, Platform, ScrollView } from "react-native";
import { NavigationContext } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { loadAppIcon, saveAppIcon } from "../../appIcons/appIcon";
import { saveTextFile } from "../../lib/saveTextFile";
import { useAppInstall } from "../../hooks/useAppInstall";
import { SettingsScreen } from "../../screens/SettingsScreen";
import i18n, { initI18n } from "../../i18n";
import { BackgroundProvider } from "../../backgrounds/BackgroundContext";
import { ThemeProvider } from "../../theme/ThemeContext";

initI18n("de");

jest.mock("../../lib/bookmarklet", () => ({ ...jest.requireActual("../../lib/bookmarklet"), setBookmarklet: jest.fn() }));
jest.mock("../../hooks/useAppInstall", () => ({ useAppInstall: jest.fn(() => null) }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../../appIcons/appIcon", () => ({ loadAppIcon: jest.fn(), saveAppIcon: jest.fn() }));
jest.mock("../../lib/saveTextFile", () => ({ saveTextFile: jest.fn() }));

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// Downloads-folder methods are native-only (see the `downloader.pickDownloadsFolder && (...)`
// guard in SettingsScreen) — default to none present, so most tests render without that section,
// matching the web build. Individual tests below opt in by reassigning mockDownloader.
let mockDownloader: {
  getAutoSave: jest.Mock;
  setAutoSave: jest.Mock;
  getParallelDownloads: jest.Mock;
  setParallelDownloads?: jest.Mock;
  getWifiOnly?: jest.Mock;
  setWifiOnly?: jest.Mock;
  getDownloadsFolderName?: jest.Mock;
  pickDownloadsFolder?: jest.Mock;
  resetDownloadsFolder?: jest.Mock;
  getCookiesStatus?: jest.Mock;
  importCookies?: jest.Mock;
  clearCookies?: jest.Mock;
  getServerKey?: jest.Mock;
  setServerKey?: jest.Mock;
  getServerAccess?: jest.Mock;
  getWifiStatus?: jest.Mock;
  saveDebugLog?: jest.Mock;
  getEngineStatus: jest.Mock;
  getStorage: jest.Mock;
  subscribe: jest.Mock;
};
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

jest.mock("../../backgrounds/registry", () => ({
  backgroundRegistry: [
    { id: "dawn", labelKey: "background.gradient.dawn", component: () => null, Preview: () => null, defaultParams: {} },
  ],
}));

const mockDimensions = jest.fn(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => mockDimensions() }));

function makeDownloader(overrides: Record<string, jest.Mock> = {}) {
  return {
    getAutoSave: jest.fn().mockResolvedValue(false),
    setAutoSave: jest.fn().mockResolvedValue(undefined),
    // As a server before 1.23 answers.
    getParallelDownloads: jest.fn().mockRejectedValue(new Error("not found")),
    subscribe: jest.fn(() => jest.fn()),
    getStorage: jest.fn().mockResolvedValue({ usedMB: 3, freeMB: 4 }),
    getEngineStatus: jest.fn().mockResolvedValue({ version: "2026.12.12", updatedAt: null }),
    ...overrides,
  };
}

function makeDownloaderWithFolderPicker(overrides: Record<string, jest.Mock> = {}) {
  return {
    ...makeDownloader(),
    getDownloadsFolderName: jest.fn().mockResolvedValue(null),
    pickDownloadsFolder: jest.fn().mockResolvedValue(null),
    resetDownloadsFolder: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

/** Renders SettingsScreen under a real ThemeProvider, so theme selection actually persists (not the no-op default context). */
function renderSettings() {
  return render(
    <ThemeProvider>
      <BackgroundProvider>
        <SettingsScreen />
      </BackgroundProvider>
    </ThemeProvider>
  );
}


const openAdvanced = () => fireEvent.press(screen.getByText("Erweitert"));
const back = (to = "Einstellungen") => fireEvent.press(screen.getByRole("button", { name: `Zurück zu ${to}` }));
const search = (query: string) => fireEvent.changeText(screen.getByLabelText("Einstellungen durchsuchen"), query);

beforeEach(async () => {
  await AsyncStorage.clear();
  mockDownloader = makeDownloader();
  jest.mocked(loadAppIcon).mockResolvedValue("scythe_violet");
  jest.mocked(saveAppIcon).mockReset().mockResolvedValue(undefined);
  mockDimensions.mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
});

afterEach(async () => {
  await i18n.changeLanguage("de");
});

describe("SettingsScreen saving without a tap", () => {
  it("shows the stored choice and stores a new one", async () => {
    mockDownloader = makeDownloader({ getAutoSave: jest.fn().mockResolvedValue(true) });
    await render(<SettingsScreen />);
    const row = screen.getByRole("switch", { name: /Automatisch speichern/ });
    await waitFor(() => expect(row).toBeChecked());
    await fireEvent.press(row);
    expect(row).not.toBeChecked();
    expect(mockDownloader.setAutoSave).toHaveBeenCalledWith(false);
  });
});

describe("SettingsScreen Wi-Fi only", () => {
  it("shows the stored choice and stores a new one", async () => {
    mockDownloader = makeDownloader({ getWifiOnly: jest.fn().mockResolvedValue(true), setWifiOnly: jest.fn().mockResolvedValue(undefined) });
    await renderSettings();
    const row = screen.getByRole("switch", { name: /Nur im WLAN/ });
    await waitFor(() => expect(row).toBeChecked());
    await fireEvent.press(row);
    expect(row).not.toBeChecked();
    expect(mockDownloader.setWifiOnly).toHaveBeenCalledWith(false);
  });

  it("is left out where a server loads the files", async () => {
    await renderSettings();
    expect(screen.queryByText(/Nur im WLAN/)).toBeNull();
  });
});

describe("SettingsScreen downloads at once", () => {
  async function openSheet() {
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(await screen.findByLabelText(/Gleichzeitige Downloads/));
  }

  it("shows how many it are and changes that", async () => {
    mockDownloader = makeDownloader({ getParallelDownloads: jest.fn().mockResolvedValue(2), setParallelDownloads: jest.fn().mockResolvedValue(undefined) });
    await openSheet();
    await fireEvent.press(screen.getByText("4"));
    expect(mockDownloader.setParallelDownloads).toHaveBeenCalledWith(4);
    await waitFor(() => expect(screen.getAllByText("4").length).toBe(2));
    await fireEvent.press(screen.getAllByLabelText("Schließen").at(-1)!);
  });

  it("goes back to the old number when the server is gone", async () => {
    mockDownloader = makeDownloader({ getParallelDownloads: jest.fn().mockResolvedValue(2), setParallelDownloads: jest.fn().mockRejectedValue(new Error("gone")) });
    await openSheet();
    await fireEvent.press(screen.getByText("3"));
    await waitFor(() => expect(screen.getAllByText("2").length).toBe(2));
  });

  it("is left out with an older server", async () => {
    await renderSettings();
    await openAdvanced();
    expect(screen.queryByText("Gleichzeitige Downloads")).toBeNull();
  });
});

it("SettingsScreen switches the vibration off on Android", async () => {
  const initialOS = Platform.OS;
  Platform.OS = "android";
  await renderSettings();
  await openAdvanced();
  const row = screen.getByRole("switch", { name: /Vibrieren/ });
  expect(row).toBeChecked();
  await fireEvent.press(row);
  await waitFor(() => expect(row).not.toBeChecked());
  Platform.OS = initialOS;
});

describe("SettingsScreen help", () => {
  it("shows the statistics", async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByText("Statistik"));
    expect(await screen.findByText("Gezählt seit")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Gezählt seit")).toBeNull());
  });

  it("shows the storage", async () => {
    await renderSettings();
    await fireEvent.press(screen.getByText("Speicher"));
    expect(await screen.findByText("3.0 MB")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("3.0 MB")).toBeNull());
  });

  it("shows which yt-dlp is in use", async () => {
    await renderSettings();
    await openAdvanced();
    expect(screen.queryByText("Fehlerbericht")).toBeNull();
    await fireEvent.press(screen.getByText("Download-Engine"));
    expect(await screen.findByText("2026.12.12")).toBeTruthy();
    expect(screen.getByText("Jetzt aktualisieren")).toBeTruthy();
  });

  it("passes on the log on Android", async () => {
    mockDownloader = makeDownloader({ saveDebugLog: jest.fn() });
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(screen.getByText("Fehlerbericht"));
    expect(screen.getByText("Als Datei speichern")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Als Datei speichern")).toBeNull());
  });
});

describe("SettingsScreen app icon", () => {
  const isChosen = (name: string) => screen.queryByRole("radio", { name, checked: true }) !== null;

  const choose = (name: string) => fireEvent.press(screen.getByRole("radio", { name }));

  it("shows the active icon, previews another one and switches only on the button", async () => {
    jest.mocked(loadAppIcon).mockResolvedValue("raven_moon");
    await renderSettings();
    await waitFor(() => expect(screen.getByText("Rabe")).toBeTruthy());
    await fireEvent.press(screen.getByText("App-Icon"));
    expect(isChosen("Rabe")).toBe(true);
    expect(isChosen("Vollmond")).toBe(true);
    expect(screen.getByRole("button", { name: "Wird verwendet" })).toBeDisabled();

    await choose("Kapuze");
    await choose("Play");
    expect(isChosen("Kapuze")).toBe(true);
    expect(screen.getByLabelText(/hellem und dunklem Startbildschirm: Kapuze, Play/)).toBeTruthy();
    expect(saveAppIcon).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Dieses Icon verwenden"));
    await waitFor(() => expect(screen.getByText("Wird verwendet")).toBeTruthy());
    expect(saveAppIcon).toHaveBeenCalledWith("hood_play");
  });

  it("returns to the variation in use with its motif, and keeps the variation if the motif is tapped again", async () => {
    jest.mocked(loadAppIcon).mockResolvedValue("raven_moon");
    await renderSettings();
    await waitFor(() => expect(screen.getByText("Rabe")).toBeTruthy());
    await fireEvent.press(screen.getByText("App-Icon"));
    await choose("Katze");
    expect(isChosen("Schwarz")).toBe(true);
    await choose("Rabe");
    expect(isChosen("Vollmond")).toBe(true);
    await choose("Weiß");
    await choose("Rabe");
    expect(isChosen("Weiß")).toBe(true);
  });

  it("keeps the active icon and says so if switching fails, until another try", async () => {
    jest.mocked(saveAppIcon).mockRejectedValueOnce(new Error("no"));
    await renderSettings();
    await fireEvent.press(screen.getByText("App-Icon"));
    await choose("Kapuze");
    await fireEvent.press(screen.getByText("Dieses Icon verwenden"));
    await waitFor(() => expect(screen.getByText(/ließ sich nicht wechseln/)).toBeTruthy());
    expect(screen.getByText("Dieses Icon verwenden")).toBeTruthy();
    await choose("Sense");
    expect(screen.queryByText(/ließ sich nicht wechseln/)).toBeNull();
    expect(screen.getByText("Wird verwendet")).toBeTruthy();
    expect(saveAppIcon).toHaveBeenCalledTimes(1);
  });

  it("warns about lost shortcuts on Android only", async () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    await renderSettings();
    await fireEvent.press(screen.getByText("App-Icon"));
    expect(screen.getByText(/Verknüpfung/)).toBeTruthy();
    platform.restore();
    await fireEvent.press(screen.getByRole("radio", { name: "Kapuze" }));
    await waitFor(() => expect(screen.queryByText(/Verknüpfung/)).toBeNull());
  });
});

describe("SettingsScreen", () => {
  it("lists every page with what is currently chosen there", async () => {
    await AsyncStorage.setItem("contentdownloader.palette", "nord");
    await AsyncStorage.setItem("contentdownloader.backgroundSetting", JSON.stringify({ backgroundId: "dawn", params: {} }));
    await renderSettings();
    expect(screen.getByText("Einstellungen")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Nord")).toBeTruthy());
    expect(screen.getByText("Morgenlicht")).toBeTruthy();
    expect(screen.getByText("Systemsprache")).toBeTruthy();
  });

  it("loads a previously saved language setting on mount", async () => {
    await AsyncStorage.setItem("contentdownloader.languageSetting", "en");
    await renderSettings();
    await waitFor(() => expect(screen.getByText("English")).toBeTruthy());
  });

  it("saves a chosen language and switches i18next to it", async () => {
    await renderSettings();
    await fireEvent.press(screen.getByText("Sprache"));
    expect(screen.getByRole("radio", { name: "Systemsprache", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "English" }));

    await waitFor(() => expect(i18n.language).toBe("en"));
    expect(await AsyncStorage.getItem("contentdownloader.languageSetting")).toBe("en");
  });

  it("opens each page in place of the list and leads back", async () => {
    await renderSettings();
    for (const page of ["Farbthema", "Hintergrund", "App-Icon", "Größen und Infos", "Sprache"]) {
      await fireEvent.press(screen.getByText(page));
      expect(screen.queryByText("Darstellung")).toBeNull();
      expect(screen.getByText(page)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Zurück zu Einstellungen" }));
      expect(screen.getByText("Darstellung")).toBeTruthy();
    }
  });

  it("opens the background page with a view of the running background", async () => {
    await renderSettings();
    await fireEvent.press(screen.getByText("Hintergrund"));
    await fireEvent.press(screen.getByRole("radio", { name: "Morgenlicht" }));
    expect(screen.getByRole("radio", { name: "Morgenlicht", checked: true })).toBeTruthy();
  });

  it("puts list and page side by side in a wide window, starting with the theme", async () => {
    mockDimensions.mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
    await renderSettings();
    expect(screen.getByText("Darstellung")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Dracula, nur dunkel" })).toBeTruthy();

    await fireEvent.press(screen.getByText("Größen und Infos"));
    expect(screen.getByText("Darstellung")).toBeTruthy();
    expect(screen.getByText("Formular-Größe")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Zurück zu Einstellungen" })).toBeNull();
  });

  it("hides the downloads-folder section when the downloader doesn't support it (web)", async () => {
    await renderSettings();
    expect(screen.queryByText("Downloads-Ordner")).toBeNull();
  });

  it("shows the default folder text on mount when the downloader supports folder picking", async () => {
    mockDownloader = makeDownloaderWithFolderPicker();
    await renderSettings();
    expect(screen.getByText("Downloads-Ordner")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Standard")).toBeTruthy());
  });

  it("shows a previously picked folder's name on mount", async () => {
    mockDownloader = makeDownloaderWithFolderPicker({
      getDownloadsFolderName: jest.fn().mockResolvedValue("MyDownloads"),
    });
    await renderSettings();
    await waitFor(() => expect(screen.getByText("MyDownloads")).toBeTruthy());
  });

  it("updates the shown folder name after picking one", async () => {
    mockDownloader = makeDownloaderWithFolderPicker({
      pickDownloadsFolder: jest.fn().mockResolvedValue("NewFolder"),
    });
    await renderSettings();
    await waitFor(() => expect(screen.getByText("Standard")).toBeTruthy());

    await fireEvent.press(screen.getByText("Downloads-Ordner"));

    await waitFor(() => expect(screen.getByText("NewFolder")).toBeTruthy());
    expect(mockDownloader.pickDownloadsFolder).toHaveBeenCalled();
  });

  it("shows a busy label on the button while the picker is open", async () => {
    let resolvePick!: (name: string | null) => void;
    mockDownloader = makeDownloaderWithFolderPicker({
      pickDownloadsFolder: jest.fn(() => new Promise((resolve) => { resolvePick = resolve; })),
    });
    await renderSettings();
    await waitFor(() => expect(screen.getByText("Standard")).toBeTruthy());

    fireEvent.press(screen.getByText("Downloads-Ordner"));

    await waitFor(() => expect(screen.getByText("Ordner wird gewählt…")).toBeTruthy());
    resolvePick("MyDownloads");
    await waitFor(() => expect(screen.getByText("Downloads-Ordner")).toBeTruthy());
  });

  it("keeps the previous folder name when the user cancels the picker", async () => {
    mockDownloader = makeDownloaderWithFolderPicker({
      getDownloadsFolderName: jest.fn().mockResolvedValue("MyDownloads"),
      pickDownloadsFolder: jest.fn().mockResolvedValue(null),
    });
    await renderSettings();
    await waitFor(() => expect(screen.getByText("MyDownloads")).toBeTruthy());

    await fireEvent.press(screen.getByText("Downloads-Ordner"));

    expect(screen.getByText("MyDownloads")).toBeTruthy();
  });

  it("only shows the reset button once a custom folder is picked", async () => {
    mockDownloader = makeDownloaderWithFolderPicker();
    await renderSettings();
    await waitFor(() => expect(screen.getByText("Standard")).toBeTruthy());
    expect(screen.queryByText("Standardordner verwenden")).toBeNull();

    mockDownloader.pickDownloadsFolder!.mockResolvedValueOnce("MyDownloads");
    await fireEvent.press(screen.getByText("Downloads-Ordner"));
    await waitFor(() => expect(screen.getByText("Standardordner verwenden")).toBeTruthy());
  });

  it("resets to the default folder when the user presses reset", async () => {
    mockDownloader = makeDownloaderWithFolderPicker({
      getDownloadsFolderName: jest.fn().mockResolvedValue("MyDownloads"),
    });
    await renderSettings();
    await waitFor(() => expect(screen.getByText("Standardordner verwenden")).toBeTruthy());

    await fireEvent.press(screen.getByText("Standardordner verwenden"));

    expect(mockDownloader.resetDownloadsFolder).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText("Standard")).toBeTruthy());
    expect(screen.queryByText("Standardordner verwenden")).toBeNull();
  });

  it("groups its entries under section headers", async () => {
    await renderSettings();
    for (const header of ["Darstellung", "Downloads", "Info"]) {
      expect(screen.getByText(header)).toBeTruthy();
    }
  });

  it("shows the legal notice about content rights", async () => {
    await renderSettings();
    expect(
      screen.getByText("Bitte lade nur Inhalte herunter, an denen du die Rechte besitzt oder eine Nutzungserlaubnis hast.")
    ).toBeTruthy();
  });

  it("opens and closes the changelog modal", async () => {
    await renderSettings();
    expect(screen.queryByTestId("changelog-entry-list")).toBeNull();
    await fireEvent.press(screen.getByText("Änderungsprotokoll"));
    expect(screen.getByTestId("changelog-entry-list")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByTestId("changelog-entry-list")).toBeNull());
  });

  it("opens and closes the cookie import modal", async () => {
    mockDownloader = { ...makeDownloader(), getCookiesStatus: jest.fn().mockResolvedValue({ present: false, updatedAt: null }) };
    await renderSettings();
    expect(screen.queryByText("Keine Cookies hinterlegt")).toBeNull();

    await fireEvent.press(screen.getByText("Logins für Seiten"));

    await waitFor(() => expect(screen.getByText("Keine Cookies hinterlegt")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Schließen"));

    await waitFor(() => expect(screen.queryByText("Keine Cookies hinterlegt")).toBeNull());
  });
});

describe("SettingsScreen on Android", () => {
  const originalPlatform = Platform.OS;
  let pressBack: () => boolean | null | undefined;
  const remove = jest.fn();

  beforeEach(() => {
    Platform.OS = "android";
    remove.mockClear();
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      pressBack = handler as typeof pressBack;
      return { remove };
    });
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
    jest.restoreAllMocks();
  });

  it("goes from a page back to the list with the back button", async () => {
    await renderSettings();
    expect(BackHandler.addEventListener).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Sprache"));

    let isHandled: boolean | null | undefined;
    await act(async () => {
      isHandled = pressBack();
    });

    expect(isHandled).toBe(true);
    expect(screen.getByText("Darstellung")).toBeTruthy();
    expect(remove).toHaveBeenCalled();
  });

  it("leaves the back button alone while another tab is open", async () => {
    const navigation = { isFocused: () => false } as unknown as ContextType<typeof NavigationContext>;
    await render(
      <NavigationContext.Provider value={navigation}>
        <SettingsScreen />
      </NavigationContext.Provider>
    );
    await fireEvent.press(screen.getByText("Sprache"));
    expect(pressBack()).toBe(false);
  });
});

describe("SettingsScreen server key", () => {
  it("explains the bookmark and offers the installation in a browser", async () => {
    Platform.OS = "web";
    const install = jest.fn();
    jest.mocked(useAppInstall).mockReturnValue(install);
    Object.assign(globalThis, { window: Object.assign(globalThis.window ?? {}, { location: { origin: "https://example.com", pathname: "/" } }) });
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(await screen.findByLabelText("Link aus dem Browser senden"));
    expect(screen.getByText("An Reaper senden")).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText("Schließen").at(-1)!);
    await fireEvent.press(screen.getByText("Als App installieren"));
    expect(install).toHaveBeenCalled();
    jest.mocked(useAppInstall).mockReturnValue(null);
    Platform.OS = "ios";
  });

  it("opens the access for the home network on the computer itself", async () => {
    mockDownloader = makeDownloader({ getServerAccess: jest.fn().mockResolvedValue("local"), getWifiStatus: jest.fn(() => new Promise(() => {})) });
    await render(<SettingsScreen />);
    await openAdvanced();
    await fireEvent.press(await screen.findByLabelText("Zugriff im WLAN"));
    expect(mockDownloader.getWifiStatus).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Andere Geräte zulassen")).toBeNull());
  });

  it("leaves managing the server out on another device", async () => {
    mockDownloader = makeDownloader({ getServerAccess: jest.fn().mockResolvedValue("paired"), setServerKey: jest.fn() });
    await render(<SettingsScreen />);
    await waitFor(() => expect(screen.queryByText("Logins für Seiten")).toBeNull());
    await openAdvanced();
    expect(screen.queryByText("Server-Schlüssel")).toBeNull();
    expect(screen.queryByText("Zugriff im WLAN")).toBeNull();
  });

  it("is offered only where the downloader takes a key, and opens its dialog", async () => {
    mockDownloader = { ...makeDownloader(), getServerKey: jest.fn().mockResolvedValue(""), setServerKey: jest.fn() };
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>
    );

    await openAdvanced();
    await fireEvent.press(screen.getByText("Server-Schlüssel"));
    await waitFor(() => expect(screen.getByText("Kein Schlüssel gespeichert.")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Kein Schlüssel gespeichert.")).toBeNull());
  });
});

describe("SettingsScreen backup", () => {
  const pick = jest.mocked(DocumentPicker.getDocumentAsync);

  it("exports and says when that fails", async () => {
    jest.mocked(saveTextFile).mockRejectedValueOnce(new Error("no share sheet"));
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(screen.getByText("Exportieren"));
    expect(await screen.findByText("Export fehlgeschlagen.")).toBeTruthy();
  });

  it("shows restored settings right away", async () => {
    pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///x.json" }] } as never);
    const text = JSON.stringify({ app: "reaper", version: 2, entries: [], settings: { palette: "nord", language: "en" } });
    global.fetch = jest.fn().mockResolvedValue({ text: async () => text }) as never;
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(screen.getByText("Importieren"));
    expect(await screen.findByText("Einstellungen übernommen.")).toBeTruthy();
    // The restored language is English by now.
    await fireEvent.press(screen.getByRole("button", { name: "Back to Settings" }));
    expect(await screen.findByText("Nord")).toBeTruthy();
    expect(await screen.findByText("English")).toBeTruthy();
  });
});

describe("files", () => {
  it("shows the chosen options in the list and opens their pages", async () => {
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(screen.getByRole("switch", { name: "Überall abspielbar" }));
    expect(JSON.parse((await AsyncStorage.getItem("contentdownloader.downloadOptions"))!)).toMatchObject({ playsEverywhere: true });
    await fireEvent.press(screen.getByRole("switch", { name: "Gleiche Lautstärke" }));
    expect(JSON.parse((await AsyncStorage.getItem("contentdownloader.downloadOptions"))!)).toMatchObject({ isLoudnessEven: true });
    await fireEvent.press(screen.getByText("Werbung im Video entfernen"));
    await fireEvent.press(screen.getByRole("switch", { name: "Werbung im Video entfernen" }));
    await back("Erweitert");
    expect(screen.getByText("An")).toBeTruthy();
    await fireEvent.press(screen.getByText("Dateinamen"));
    expect(screen.getByTestId("file-name-example")).toBeTruthy();
  });
});

it("lists the tested sites", async () => {
  mockDownloader = makeDownloader();
  await renderSettings();
  await fireEvent.press(screen.getByText("Unterstützte Seiten"));
  expect(screen.getByText("Bandcamp")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Schließen"));
  await waitFor(() => expect(screen.queryByText("Bandcamp")).toBeNull());
});

describe("presets", () => {
  const stored = async () => JSON.parse((await AsyncStorage.getItem("contentdownloader.presets"))!).list;

  it("makes, changes and deletes one", async () => {
    mockDownloader = makeDownloaderWithFolderPicker();
    await renderSettings();
    await fireEvent.press(screen.getByText("Voreinstellungen"));
    await fireEvent.press(screen.getByText("Neue Voreinstellung"));
    await fireEvent.press(screen.getByText("Speichern"));
    await fireEvent.changeText(screen.getByLabelText("Name"), " Auto ");
    await fireEvent.changeText(screen.getByLabelText("Unterordner"), "Auto");
    await fireEvent.press(screen.getByText("Video (MP4)"));
    await fireEvent.press(screen.getByText("Beste verfügbare Qualität"));
    await fireEvent.press(screen.getByText("720p"));
    await fireEvent.press(screen.getByText("Speichern"));
    expect(await stored()).toEqual([{ id: expect.any(String), name: "Auto", format: "video", quality: "720", folder: "Auto" }]);

    await waitFor(() => expect(screen.getByText("720p · Auto")).toBeTruthy());
    await fireEvent.press(screen.getByText("720p · Auto"));
    expect(screen.getByText("Voreinstellung bearbeiten")).toBeTruthy();
    for (const button of screen.getAllByLabelText("Schließen")) await fireEvent.press(button);
    await waitFor(() => expect(screen.queryByText("Voreinstellung bearbeiten")).toBeNull());
    await fireEvent.press(screen.getByText("720p · Auto"));
    await fireEvent.press(screen.getByText("Löschen"));
    expect(await stored()).toEqual([]);
  });

  it("offers no folder where files are not saved by the app", async () => {
    await renderSettings();
    await fireEvent.press(screen.getByText("Voreinstellungen"));
    await fireEvent.press(screen.getByText("Neue Voreinstellung"));
    expect(screen.queryByLabelText("Unterordner")).toBeNull();
  });
});

describe("SettingsScreen search", () => {
  const switchNamed = (name: string) => screen.getByRole("switch", { name });

  it("shows the hits with where they belong, and switches right there", async () => {
    await renderSettings();
    await search("abspielbar");
    expect(screen.getByText("1 Treffer")).toBeTruthy();
    expect(screen.getByText("Erweitert › Videos")).toBeTruthy();
    expect(screen.getByText(/„Überall abspielbar“ lädt Videos/)).toBeTruthy();
    expect(screen.queryByText("Darstellung")).toBeNull();
    await fireEvent.press(switchNamed("Überall abspielbar"));
    await waitFor(() => expect(switchNamed("Überall abspielbar")).toBeChecked());
  });

  it("finds by keyword and by a choice's name, without the footers of the groups", async () => {
    await renderSettings();
    await search("sponsorblock");
    expect(screen.getByText("Werbung im Video entfernen")).toBeTruthy();
    expect(screen.queryByText(/lädt Videos mit H.264/)).toBeNull();
    await search("dracula");
    expect(screen.getByText("Farbthema")).toBeTruthy();
    await search("erweitert");
    expect(screen.getByRole("button", { name: "Erweitert" })).toBeTruthy();
    await search("version");
    expect(screen.getByText("Info")).toBeTruthy();
  });

  it("lists the parts of a page, which open it", async () => {
    await renderSettings();
    await search("hell oder dunkel");
    expect(screen.getByText("Darstellung › Farbthema")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Hell oder dunkel" }));
    expect(screen.getByRole("radio", { name: "Dracula, nur dunkel" })).toBeTruthy();
    await back();
    expect(screen.getByText("Darstellung › Farbthema")).toBeTruthy();
    expect(screen.getByLabelText("Einstellungen durchsuchen").props.value).toBe("hell oder dunkel");
  });

  it("opens a sheet from its part", async () => {
    mockDownloader = makeDownloader({ getKeepDays: jest.fn().mockResolvedValue(0) });
    await renderSettings();
    await search("automatisch löschen");
    expect(screen.getByText("Downloads › Speicher")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Beendete Downloads automatisch löschen" }));
    expect(await screen.findByText("3.0 MB")).toBeTruthy();
  });

  it("leaves out what does not apply here", async () => {
    mockDownloader = makeDownloader({ getServerAccess: jest.fn().mockResolvedValue("paired"), setServerKey: jest.fn() });
    await renderSettings();
    await search("vibrieren");
    expect(screen.queryByRole("switch")).toBeNull();
    await search("server");
    expect(screen.queryByText("Server-Schlüssel")).toBeNull();
    await search("automatisch löschen");
    expect(screen.queryByText("Beendete Downloads automatisch löschen")).toBeNull();
    await search("aktualisieren");
    expect(screen.queryByText("Jetzt aktualisieren")).toBeNull();
  });

  it("offers the engine's update and the own picture where there are any", async () => {
    await renderSettings();
    await search("aktualisieren");
    expect(screen.getByText("Erweitert › Download-Engine")).toBeTruthy();
    await search("eigenes bild");
    expect(screen.queryByRole("button", { name: "Eigenes Bild" })).toBeNull();
  });

  it("says when nothing matches and empties the search", async () => {
    await renderSettings();
    await search("xylophon");
    expect(screen.getByText("Nichts zu „xylophon“ gefunden")).toBeTruthy();
    await fireEvent.press(screen.getByText("Suche leeren"));
    expect(screen.getByText("Darstellung")).toBeTruthy();
  });

  it("shows how the export went, also among the results and when they change to none", async () => {
    jest.mocked(saveTextFile).mockRejectedValueOnce(new Error("no share sheet"));
    await renderSettings();
    await search("exportieren");
    await fireEvent.press(screen.getByRole("button", { name: "Exportieren" }));
    expect(await screen.findByText("Export fehlgeschlagen.")).toBeTruthy();
    await search("xylophon");
    expect(screen.queryByText("Export fehlgeschlagen.")).toBeNull();
  });

  it("shows the message of an import started from the results", async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///x.json" }] } as never);
    const text = JSON.stringify({ app: "reaper", version: 2, entries: [], settings: { palette: "nord" } });
    global.fetch = jest.fn().mockResolvedValue({ text: async () => text }) as never;
    await renderSettings();
    await search("importieren");
    await fireEvent.press(screen.getByRole("button", { name: "Importieren" }));
    expect(await screen.findByText("Einstellungen übernommen.")).toBeTruthy();

    // A restored language leaves the typed words without a hit; the message stays all the same.
    await act(async () => void (await i18n.changeLanguage("en")));
    expect(screen.getByText("Nothing found for “importieren”")).toBeTruthy();
    expect(screen.getByText("Einstellungen übernommen.")).toBeTruthy();
  });
});

describe("SettingsScreen trail", () => {
  it("leads back from a page of the advanced page to it, then to the list", async () => {
    await renderSettings();
    await openAdvanced();
    await fireEvent.press(screen.getByText("Dateinamen"));
    await back("Erweitert");
    expect(screen.getByText("Dateien und Ablauf")).toBeTruthy();
    await back();
    expect(screen.getByText("Darstellung")).toBeTruthy();
  });

  it("keeps list and page side by side, with a way back only from a page below another", async () => {
    mockDimensions.mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
    await renderSettings();
    expect(screen.getByRole("button", { name: /Farbthema/ }).props["aria-current"]).toBe("page");
    await openAdvanced();
    expect(screen.queryByRole("button", { name: /^Zurück/ })).toBeNull();
    await fireEvent.press(screen.getByText("Dateinamen"));
    expect(screen.getByRole("button", { name: "Erweitert" }).props["aria-current"]).toBe("page");
    await back("Erweitert");
    expect(screen.getByText("Dateien und Ablauf")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Zurück/ })).toBeNull();
  });

  it("comes back to where the list and the advanced page were left, and opens pages at their top", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo" as never).mockImplementation((() => {}) as never);
    const scrollViews = () => screen.root!.queryAll((node) => node.props.onContentSizeChange !== undefined);
    const scroll = (y: number) => fireEvent.scroll(scrollViews()[0], { nativeEvent: { contentOffset: { y } } });
    const resize = () => act(async () => scrollViews()[0].props.onContentSizeChange(390, 2000));

    await renderSettings();
    await resize();
    await scroll(120);
    await openAdvanced();
    await resize();
    await scroll(300);
    await fireEvent.press(screen.getByText("Dateinamen"));
    await scroll(50);
    expect(scrollTo).not.toHaveBeenCalled();

    await back("Erweitert");
    await resize();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 300, animated: false });
    await resize();
    expect(scrollTo).toHaveBeenCalledTimes(1);

    await back();
    await resize();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 120, animated: false });

    await openAdvanced();
    await resize();
    expect(scrollTo).toHaveBeenCalledTimes(2);
    scrollTo.mockRestore();
  });
});

describe("SettingsScreen back on Android with a search", () => {
  let handlers: (() => boolean | null | undefined)[] = [];

  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      handlers.push(handler as () => boolean);
      return { remove: () => void (handlers = handlers.filter((other) => other !== handler)) };
    });
  });

  afterEach(() => jest.restoreAllMocks());

  const pressBack = () => act(async () => void handlers.at(-1)!());

  it("leaves the open page first and then empties the search", async () => {
    await renderSettings();
    await search("dateinamen");
    await fireEvent.press(screen.getByRole("button", { name: /Dateinamen/ }));
    await pressBack();
    expect(screen.getByLabelText("Einstellungen durchsuchen").props.value).toBe("dateinamen");
    await pressBack();
    expect(screen.getByLabelText("Einstellungen durchsuchen").props.value).toBe("");
    expect(handlers).toEqual([]);
  });
});
