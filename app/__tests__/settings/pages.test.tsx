import { Platform, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { BackgroundProvider } from "../../backgrounds/BackgroundContext";
import { DisplayPreferencesProvider } from "../../display/DisplayPreferencesContext";
import { downloader } from "../../downloader";
import { initI18n } from "../../i18n";
import { BackgroundPage } from "../../settings/BackgroundPage";
import { DisplayPage } from "../../settings/DisplayPage";
import { FileNamePage } from "../../settings/FileNamePage";
import { SegmentsPage } from "../../settings/SegmentsPage";
import { ThemePage } from "../../settings/ThemePage";
import { ThemeProvider } from "../../theme/ThemeContext";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

function mockPanel({ params, onChange }: { params: { speed: number }; onChange: (params: { speed: number }) => void }) {
  return <Text onPress={() => onChange({ speed: 2 })}>{`speed ${params.speed}`}</Text>;
}

jest.mock("../../backgrounds/registry", () => ({
  backgroundRegistry: [
    {
      id: "aurora",
      labelKey: "background.scene.aurora",
      component: () => null,
      Preview: () => null,
      ParamsPanel: mockPanel,
      defaultParams: { speed: 1 },
    },
    { id: "dawn", labelKey: "background.gradient.dawn", component: () => null, Preview: () => null, defaultParams: {} },
  ],
}));

jest.mock("../../downloader", () => ({ downloader: {} }));

const chosen = (name: string) => screen.getByRole("radio", { name, checked: true });
const stored = async (key: string) => JSON.parse((await AsyncStorage.getItem(`contentdownloader.${key}`))!);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("ThemePage", () => {
  const renderPage = () =>
    render(
      <ThemeProvider>
        <ThemePage />
      </ThemeProvider>
    );

  it("starts with the app's own palette and saves another one when chosen", async () => {
    await renderPage();
    expect(chosen("Reaper")).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Nord" }));
    expect(chosen("Nord")).toBeTruthy();
    expect(await AsyncStorage.getItem("contentdownloader.palette")).toBe("nord");
  });

  it("says which palettes have no light side", async () => {
    await renderPage();
    expect(screen.getByRole("radio", { name: "Dracula, nur dunkel" })).toBeTruthy();
  });

  it("switches between system, light and dark", async () => {
    await renderPage();
    expect(chosen("System")).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Hell" }));
    expect(chosen("Hell")).toBeTruthy();
    expect(await AsyncStorage.getItem("contentdownloader.themeSetting")).toBe("light");
  });
});

describe("BackgroundPage", () => {
  const renderPage = () =>
    render(
      <BackgroundProvider>
        <BackgroundPage />
      </BackgroundProvider>
    );

  it("starts without a background and offers nothing to adjust", async () => {
    await renderPage();
    expect(chosen("Kein Hintergrund")).toBeTruthy();
    expect(screen.queryByText(/anpassen/)).toBeNull();
  });

  it("chooses a background with its default values and lets them be adjusted", async () => {
    await renderPage();
    await fireEvent.press(screen.getByRole("radio", { name: "Polarlicht" }));
    expect(screen.getByText("Polarlicht anpassen")).toBeTruthy();
    await fireEvent.press(screen.getByText("speed 1"));
    expect(screen.getByText("speed 2")).toBeTruthy();
    expect(await stored("backgroundSetting")).toEqual({ backgroundId: "aurora", params: { speed: 2 } });
  });

  it("keeps the adjusted values when the chosen background is pressed again", async () => {
    await renderPage();
    await fireEvent.press(screen.getByRole("radio", { name: "Polarlicht" }));
    await fireEvent.press(screen.getByText("speed 1"));
    await fireEvent.press(screen.getByRole("radio", { name: "Polarlicht" }));
    expect(screen.getByText("speed 2")).toBeTruthy();
  });

  it("shows no panel for a background without settings, and goes back to none", async () => {
    await renderPage();
    await fireEvent.press(screen.getByRole("radio", { name: "Morgenlicht" }));
    expect(chosen("Morgenlicht")).toBeTruthy();
    expect(screen.queryByText(/anpassen/)).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Kein Hintergrund" }));
    expect(chosen("Kein Hintergrund")).toBeTruthy();
  });
});

describe("DisplayPage", () => {
  const renderPage = () =>
    render(
      <DisplayPreferencesProvider>
        <DisplayPage />
      </DisplayPreferencesProvider>
    );

  it("changes job card and form size separately", async () => {
    await renderPage();
    const [jobCardSize, formSize] = screen.getAllByRole("radio", { name: "Geräumig" });
    await fireEvent.press(jobCardSize);
    expect(await stored("displayPreferences")).toMatchObject({ jobCardSize: "spacious", formSize: "original" });
    await fireEvent.press(formSize);
    expect(await stored("displayPreferences")).toMatchObject({ jobCardSize: "spacious", formSize: "spacious" });
  });

  it("switches a single detail off and on", async () => {
    await renderPage();
    await fireEvent.press(screen.getByRole("switch", { name: "Laufzeit" }));
    expect(screen.getByRole("switch", { name: "Laufzeit", checked: false })).toBeTruthy();
    await fireEvent.press(screen.getByRole("switch", { name: "Laufzeit" }));
    expect(screen.getByRole("switch", { name: "Laufzeit", checked: true })).toBeTruthy();
  });

  it("switches all details at once", async () => {
    await renderPage();
    await fireEvent.press(screen.getByText("Alle abwählen"));
    await waitFor(() => expect(screen.queryAllByRole("switch", { checked: true })).toHaveLength(0));
    await fireEvent.press(screen.getByText("Alle auswählen"));
    await waitFor(() => expect(screen.queryAllByRole("switch", { checked: false })).toHaveLength(0));
  });

  it("animates without the native driver on the web, which has none", async () => {
    const original = Platform.OS;
    Platform.OS = "web";
    try {
      await renderPage();
      expect(screen.getAllByRole("switch").length).toBeGreaterThan(0);
    } finally {
      Platform.OS = original;
    }
  });
});

describe("FileNamePage", () => {
  const press = (name: string) => fireEvent.press(screen.getByRole("switch", { name }));

  it("puts the parts in the order they are switched on and shows an example", async () => {
    await render(<FileNamePage />);
    expect(screen.getByTestId("file-name-example")).toHaveTextContent("Sonnenaufgang am Meer.mp4");
    await press("Qualität");
    await press("Kanal");
    expect(screen.getByTestId("file-name-example")).toHaveTextContent("Sonnenaufgang am Meer - 1080p - Reisekanal.mp4");
    await press("Titel");
    expect((await stored("downloadOptions")).nameParts).toEqual(["quality", "channel"]);
  });

  it("keeps at least one part", async () => {
    await render(<FileNamePage />);
    expect(screen.getByRole("switch", { name: "Titel" })).toBeDisabled();
    await press("Datum");
    expect(screen.getByRole("switch", { name: "Titel" })).toBeEnabled();
  });

  it("numbers playlists and, where files are saved into folders, gives each its own", async () => {
    const { rerender } = await render(<FileNamePage />);
    await press("Nummer voranstellen");
    expect(await stored("downloadOptions")).toMatchObject({ isNumberingPlaylists: true, hasPlaylistFolders: false });
    expect(screen.queryByRole("switch", { name: "Eigener Ordner je Playlist" })).toBeNull();

    const original = downloader.pickDownloadsFolder;
    downloader.pickDownloadsFolder = jest.fn();
    try {
      await rerender(<FileNamePage />);
      await press("Eigener Ordner je Playlist");
      expect(await stored("downloadOptions")).toMatchObject({ isNumberingPlaylists: true, hasPlaylistFolders: true });
    } finally {
      downloader.pickDownloadsFolder = original;
    }
  });
});

it("SegmentsPage offers the kinds once skipping is on", async () => {
  await render(<SegmentsPage />);
  expect(screen.queryByText("Vorspann")).toBeNull();
  await fireEvent.press(screen.getByRole("switch", { name: "Werbung im Video entfernen" }));
  await fireEvent.press(screen.getByRole("switch", { name: "Vorspann" }));
  await fireEvent.press(screen.getByRole("switch", { name: "Eigenwerbung" }));
  expect(await stored("downloadOptions")).toMatchObject({ isSkippingSegments: true, segmentKinds: ["sponsor", "outro", "selfpromo"] });
});
