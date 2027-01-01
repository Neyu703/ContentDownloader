import { NavigationContainer } from "@react-navigation/native";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { RootTabs } from "../../navigation/RootTabs";
import { initI18n } from "../../i18n";

initI18n("de");

// The Settings tab (SettingsScreen -> languagePreference.ts) touches AsyncStorage on mount.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// RootTabs mounts HomeScreen as its initial tab; stub the downloader the same way HomeScreen's own
// tests do so no real (native/web) downloader module runs during a navigation-focused test.
jest.mock("../../downloader", () => ({
  downloader: {
    subscribe: jest.fn((listener: (jobs: unknown[], setup: { phase: string; message: string }) => void) => {
      listener([], { phase: "ready", message: "" });
      return jest.fn();
    }),
    enqueue: jest.fn(),
    cancel: jest.fn(),
    getPlaylistInfo: jest.fn(),
    getAutoSave: jest.fn().mockResolvedValue(false),
    getParallelDownloads: jest.fn().mockResolvedValue(2),
  },
}));

jest.mock("../../appIcons/appIcon", () => ({ loadAppIcon: jest.fn().mockResolvedValue("scythe_violet") }));

// HomeScreen's share-intent prefill: no share pending in these navigation-focused tests.
jest.mock("expo-share-intent", () => ({
  useShareIntent: jest.fn().mockReturnValue({
    shareIntent: { text: null, webUrl: null, files: null, type: null },
    resetShareIntent: jest.fn(),
  }),
}));

// HistoryScreen (History tab) reads the persisted download history on focus.
jest.mock("../../lib/downloadHistory", () => ({ loadHistory: jest.fn().mockResolvedValue([]) }));

describe("RootTabs", () => {
  it("shows the Home tab's content initially", async () => {
    await render(
      <NavigationContainer>
        <RootTabs />
      </NavigationContainer>
    );
    expect(screen.getByPlaceholderText("Link einfügen oder Titel suchen")).toBeTruthy();
  });

  it("labels the three tabs via i18n", async () => {
    await render(
      <NavigationContainer>
        <RootTabs />
      </NavigationContainer>
    );
    expect(screen.getByText("Start")).toBeTruthy();
    expect(screen.getByText("Verlauf")).toBeTruthy();
    expect(screen.getByText("Einstellungen")).toBeTruthy();
  });

  it("switches to the History tab's content when pressed", async () => {
    await render(
      <NavigationContainer>
        <RootTabs />
      </NavigationContainer>
    );
    await fireEvent.press(screen.getByText("Verlauf"));
    expect(await screen.findByText("Noch kein Verlauf")).toBeTruthy();
  });

  it("switches to the Settings tab's content when pressed", async () => {
    await render(
      <NavigationContainer>
        <RootTabs />
      </NavigationContainer>
    );
    await fireEvent.press(screen.getByText("Einstellungen"));
    expect(await screen.findByText("Sprache")).toBeTruthy();
  });

  it("still switches tabs with reduced motion", async () => {
    const [, sendReducedMotion] = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.find(([type]) => String(type) === "reduceMotionChanged") as unknown as [string, (isReduced: boolean) => void];
    sendReducedMotion(true);
    await render(
      <NavigationContainer>
        <RootTabs />
      </NavigationContainer>
    );
    await fireEvent.press(screen.getByText("Einstellungen"));
    expect(await screen.findByText("Sprache")).toBeTruthy();
    await act(async () => sendReducedMotion(false));
  });
});
