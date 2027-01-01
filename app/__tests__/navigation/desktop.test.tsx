import { NavigationContainer } from "@react-navigation/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { RootTabs } from "../../navigation/RootTabs";
import { initI18n } from "../../i18n";
import type { JobState } from "../../downloader/types";
import type { HistoryEntry } from "../../lib/downloadHistory";

// The module has no types of its own.
const Dimensions = require("react-native/Libraries/Utilities/useWindowDimensions") as {
  default: () => { width: number; height: number; scale: number; fontScale: number };
};

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// The real hook asks for a browser, which would also make the navigation render browser elements.
jest.mock("../../hooks/useDesktop", () => ({
  ...jest.requireActual("../../hooks/useDesktop"),
  useDesktop: () => ({ isDesktop: true, sidebarWidth: 232, contentWidth: 1688, fontScale: 1 }),
}));

let mockJobs: JobState[] = [];
let mockHistory: HistoryEntry[] = [];

jest.mock("../../downloader", () => ({
  downloader: {
    subscribe: jest.fn((listener: (jobs: unknown[], setup: { phase: string; message: string }) => void) => {
      listener(mockJobs, { phase: "ready", message: "" });
      return jest.fn();
    }),
    getAutoSave: jest.fn().mockResolvedValue(false),
    getParallelDownloads: jest.fn().mockResolvedValue(2),
  },
}));
jest.mock("../../appIcons/appIcon", () => ({ loadAppIcon: jest.fn().mockResolvedValue("scythe_violet") }));
jest.mock("expo-share-intent", () => ({
  useShareIntent: jest.fn().mockReturnValue({
    shareIntent: { text: null, webUrl: null, files: null, type: null },
    resetShareIntent: jest.fn(),
  }),
}));
jest.mock("../../lib/downloadHistory", () => ({ loadHistory: jest.fn(() => Promise.resolve(mockHistory)) }));

const entry = (id: string): HistoryEntry => ({
  id,
  url: `https://example.com/${id}`,
  format: "audio",
  quality: "320",
  title: `Titel ${id}`,
  thumbnail: null,
  result: null,
  ext: "mp3",
  createdAt: 1,
  completedAt: 1,
});

beforeEach(() => {
  mockJobs = [];
  mockHistory = [];
  jest.spyOn(Dimensions, "default").mockReturnValue({ width: 1920, height: 1080, scale: 1, fontScale: 1 });
});

const renderApp = () =>
  render(
    <NavigationContainer>
      <RootTabs />
    </NavigationContainer>
  );

describe("the desktop layout", () => {
  it("offers a place to drop a link while there is nothing to show", async () => {
    await renderApp();
    expect(screen.getByText("Noch keine Downloads")).toBeTruthy();
  });

  it("says in the middle of the window that there is no history", async () => {
    await renderApp();
    await fireEvent.press(screen.getByText("Verlauf"));
    expect(await screen.findByText("Noch kein Verlauf")).toBeTruthy();
  });

  it("shows history entries as tiles, and keeps them selectable", async () => {
    mockHistory = [entry("a"), entry("b")];
    await renderApp();
    await fireEvent.press(screen.getByText("Verlauf"));
    expect(await screen.findByText("Titel a")).toBeTruthy();
    await fireEvent(screen.getByLabelText("Mehr zu „Titel a“"), "longPress");
    expect(screen.getByRole("checkbox", { name: "Titel b" })).toBeTruthy();
  });

  it("opens the settings next to their list", async () => {
    await renderApp();
    await fireEvent.press(screen.getByText("Einstellungen"));
    expect(screen.getAllByText("Farbthema").length).toBeGreaterThan(1);
  });
});
