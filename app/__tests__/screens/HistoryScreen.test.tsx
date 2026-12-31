import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { downloader } from "../../downloader";
import { initI18n } from "../../i18n";
import * as DocumentPicker from "expo-document-picker";
import { saveTextFile } from "../../lib/saveTextFile";
import { serialiseHistory } from "../../lib/historyTransfer";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, setHistoryEntryPinned, type HistoryEntry } from "../../lib/downloadHistory";
import type { RootTabParamList } from "../../navigation/types";
import { HistoryScreen } from "../../screens/HistoryScreen";

initI18n("de");

// HistoryScreen -> useStyles -> ThemeContext -> themePreference touches AsyncStorage on mount.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../lib/downloadHistory", () => ({
  loadHistory: jest.fn(),
  removeHistoryEntries: jest.fn().mockResolvedValue(undefined),
  appendHistoryEntries: jest.fn().mockResolvedValue(1),
  setHistoryEntryPinned: jest.fn().mockResolvedValue(undefined),
  isHistoryEntry: jest.fn(() => true),
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../../lib/saveTextFile", () => ({ saveTextFile: jest.fn() }));
jest.mock("../../downloader", () => ({ downloader: { enqueue: jest.fn() } }));

const Tab = createBottomTabNavigator<RootTabParamList>();

function HomePlaceholder() {
  return <Text>Home Screen Placeholder</Text>;
}

function renderHistoryScreen() {
  return render(
    <NavigationContainer>
      <Tab.Navigator>
        <Tab.Screen name="History" component={HistoryScreen} />
        <Tab.Screen name="Home" component={HomePlaceholder} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

async function pressInMenu(action: string) {
  await fireEvent.press(await screen.findByLabelText("Exportieren, importieren, leeren"));
  await fireEvent.press(screen.getByText(action));
}

function makeEntry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: "a",
    url: "https://youtube.com/watch?v=a",
    format: "audio",
    quality: "320",
    title: "First",
    thumbnail: null,
    result: "/cache/a.mp3",
    ext: "mp3",
    createdAt: 1000,
    completedAt: 1000,
    ...overrides,
  };
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("HistoryScreen", () => {
  it("shows the empty state when there is no history", async () => {
    (loadHistory as jest.Mock).mockResolvedValue([]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Noch kein Verlauf")).toBeTruthy());
  });

  it("offers a way to start a first download from the empty state, switching to Home", async () => {
    (loadHistory as jest.Mock).mockResolvedValue([]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Ersten Download starten")).toBeTruthy());
    await fireEvent.press(screen.getByText("Ersten Download starten"));
    await waitFor(() => expect(screen.getByText("Home Screen Placeholder")).toBeTruthy());
  });

  it("renders entries newest first, falling back to the url when a title is missing", async () => {
    (loadHistory as jest.Mock).mockResolvedValue([
      makeEntry({ id: "a", title: null, ext: "mp3" }),
      makeEntry({
        id: "b",
        title: "Second",
        thumbnail: "https://example.com/thumb.jpg",
        ext: "mp4",
        url: "https://youtube.com/watch?v=b",
      }),
      makeEntry({ id: "c", title: "Third", ext: null, url: "https://youtube.com/watch?v=c" }),
    ]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Third")).toBeTruthy());
    expect(screen.getByText("Second")).toBeTruthy();
    expect(screen.getByText("https://youtube.com/watch?v=a")).toBeTruthy();
    expect(screen.getByText(/MP4$/)).toBeTruthy();
    expect(screen.getByText(/MP3$/)).toBeTruthy();
    expect(screen.getAllByTestId("history-thumbnail")).toHaveLength(1);
  });

  it("re-downloads an entry via enqueue and navigates to the Home tab", async () => {
    (loadHistory as jest.Mock).mockResolvedValue([
      makeEntry({ title: "Foo", format: "video", quality: "720", url: "https://youtube.com/watch?v=foo" }),
    ]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Foo")).toBeTruthy());

    await fireEvent.press(screen.getByText("Erneut laden"));

    expect(downloader.enqueue).toHaveBeenCalledWith({
      url: "https://youtube.com/watch?v=foo",
      format: "video",
      quality: "720",
      title: "Foo",
      thumbnail: null,
    });
    await waitFor(() => expect(screen.getByText("Home Screen Placeholder")).toBeTruthy());
  });

  describe("downloading again", () => {
    async function renderWithEntry() {
      (loadHistory as jest.Mock).mockResolvedValue([makeEntry({ title: "Foo" })]);
      await renderHistoryScreen();
      await waitFor(() => expect(screen.getByText("Foo")).toBeTruthy());
    }

    it("stays on the tab and shows why when the server is unreachable", async () => {
      (downloader.enqueue as jest.Mock).mockRejectedValueOnce(new Error("Server weg"));
      await renderWithEntry();

      await fireEvent.press(screen.getByText("Erneut laden"));

      await waitFor(() => expect(screen.getByRole("alert").props.children).toBe("Server weg"));
      expect(screen.queryByText("Home Screen Placeholder")).toBeNull();
      expect(screen.getByText("Erneut laden")).toBeTruthy();
    });

    it("falls back to a generic message for a non-Error rejection", async () => {
      (downloader.enqueue as jest.Mock).mockRejectedValueOnce("boom");
      await renderWithEntry();

      await fireEvent.press(screen.getByText("Erneut laden"));

      await waitFor(() => expect(screen.getByText("Herunterladen fehlgeschlagen.")).toBeTruthy());
    });

    it("disables the button while the request is in flight and only then switches to Home", async () => {
      let accept!: (id: string) => void;
      (downloader.enqueue as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => (accept = resolve)));
      await renderWithEntry();

      // Not awaited: the press only settles once the pending request below does.
      fireEvent.press(screen.getByText("Erneut laden"));
      await fireEvent.press(await screen.findByText("Wird gestartet…"));

      expect(downloader.enqueue).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Home Screen Placeholder")).toBeNull();
      await act(async () => accept("job-1"));
      await waitFor(() => expect(screen.getByText("Home Screen Placeholder")).toBeTruthy());
    });

    it("forgets the error once the tab is left and revisited", async () => {
      (downloader.enqueue as jest.Mock).mockRejectedValueOnce(new Error("Server weg"));
      await renderWithEntry();
      await fireEvent.press(screen.getByText("Erneut laden"));
      await waitFor(() => expect(screen.getByText("Server weg")).toBeTruthy());

      await fireEvent.press(screen.getByText("Home"));
      await fireEvent.press(screen.getByText("History"));

      await waitFor(() => expect(screen.queryByText("Server weg")).toBeNull());
    });
  });

  describe("removing entries", () => {
    const first = makeEntry({ id: "a", title: "First", completedAt: 1000 });
    const second = makeEntry({ id: "b", title: "Second", completedAt: 2000 });

    it("removes a single entry and offers to undo it", async () => {
      (loadHistory as jest.Mock).mockResolvedValueOnce([first, second]).mockResolvedValue([second]);
      await renderHistoryScreen();
      await waitFor(() => expect(screen.getByText("First")).toBeTruthy());

      await fireEvent.press(screen.getByLabelText("„First“ aus dem Verlauf entfernen"));

      await waitFor(() => expect(removeHistoryEntries).toHaveBeenCalledWith(["a"]));
      await waitFor(() => expect(screen.queryByText("First")).toBeNull());
      expect(screen.getByText("1 Eintrag entfernt")).toBeTruthy();
    });

    it("restores the removed entries on undo and hides the undo bar", async () => {
      (loadHistory as jest.Mock).mockResolvedValueOnce([first, second]).mockResolvedValueOnce([second]).mockResolvedValue([first, second]);
      await renderHistoryScreen();
      await waitFor(() => expect(screen.getByText("First")).toBeTruthy());
      await fireEvent.press(screen.getByLabelText("„First“ aus dem Verlauf entfernen"));
      await waitFor(() => expect(screen.getByText("Rückgängig")).toBeTruthy());

      await fireEvent.press(screen.getByText("Rückgängig"));

      expect(appendHistoryEntries).toHaveBeenCalledWith([first]);
      await waitFor(() => expect(screen.getByText("First")).toBeTruthy());
      expect(screen.queryByText("Rückgängig")).toBeNull();
    });

    it("clears the whole history by id, landing on the empty state with an undo offer", async () => {
      (loadHistory as jest.Mock).mockResolvedValueOnce([first, second]).mockResolvedValue([]);
      await renderHistoryScreen();

      await pressInMenu("Verlauf leeren");

      expect(removeHistoryEntries).toHaveBeenCalledWith(["b", "a"]);
      await waitFor(() => expect(screen.getByText("Noch kein Verlauf")).toBeTruthy());
      expect(screen.getByText("2 Einträge entfernt")).toBeTruthy();
    });

    it("drops a pending undo once the tab is left and revisited", async () => {
      (loadHistory as jest.Mock).mockResolvedValueOnce([first, second]).mockResolvedValue([second]);
      await renderHistoryScreen();
      await waitFor(() => expect(screen.getByText("First")).toBeTruthy());
      await fireEvent.press(screen.getByLabelText("„First“ aus dem Verlauf entfernen"));
      await waitFor(() => expect(screen.getByText("Rückgängig")).toBeTruthy());

      await fireEvent.press(screen.getByText("Erneut laden"));
      await waitFor(() => expect(screen.getByText("Home Screen Placeholder")).toBeTruthy());
      await fireEvent.press(screen.getByText("History"));

      await waitFor(() => expect(screen.queryByText("Rückgängig")).toBeNull());
    });
  });
});

describe("HistoryScreen search", () => {
  it("filters by title and channel, and offers to clear the search instead of the history", async () => {
    (loadHistory as jest.Mock).mockResolvedValue([
      makeEntry({ id: "a", title: "Halo", uploader: "Beyoncé" }),
      makeEntry({ id: "b", title: "Other" }),
    ]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Halo")).toBeTruthy());
    const field = screen.getByPlaceholderText("Titel oder Kanal suchen");
    await fireEvent(field, "focus");
    await fireEvent(field, "blur");

    await fireEvent.changeText(field, "beyonce");
    expect(screen.queryByText("Other")).toBeNull();
    expect(screen.getByText("Halo")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Exportieren, importieren, leeren"));
    expect(screen.queryByText("Verlauf leeren")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schließen"));

    await fireEvent.changeText(field, "nothing at all");
    expect(screen.getByText("Keine Treffer")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Suche zurücksetzen"));
    expect(screen.getByText("Other")).toBeTruthy();
    expect(removeHistoryEntries).not.toHaveBeenCalled();
  });
});

describe("favourites", () => {
  it("lists pinned entries first and keeps them when the history is cleared", async () => {
    jest.mocked(loadHistory).mockResolvedValue([
      makeEntry({ id: "old", title: "Old favourite", pinned: true }),
      makeEntry({ id: "new", title: "Newer" }),
    ]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Old favourite")).toBeTruthy());

    const labels = screen.getAllByLabelText(/erneut herunterladen/).map((node) => node.props.accessibilityLabel);
    expect(labels[0]).toContain("Old favourite");

    await pressInMenu("Verlauf leeren");
    expect(removeHistoryEntries).toHaveBeenCalledWith(["new"]);
  });

  it("does not offer to clear a history of favourites only", async () => {
    jest.mocked(loadHistory).mockResolvedValue([makeEntry({ pinned: true })]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("First")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Exportieren, importieren, leeren"));
    expect(screen.getByText("Exportieren")).toBeTruthy();
    expect(screen.queryByText("Verlauf leeren")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Exportieren")).toBeNull());
  });

  it.each([
    [false, "„First“ anheften", true],
    [true, "„First“ nicht mehr anheften", false],
  ])("toggles the pin of an entry (pinned: %s)", async (pinned, button, expected) => {
    jest.mocked(loadHistory).mockResolvedValue([makeEntry({ pinned })]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByLabelText(button)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(button));
    expect(setHistoryEntryPinned).toHaveBeenCalledWith("a", expected);
  });
});

describe("export and import", () => {
  const pick = jest.mocked(DocumentPicker.getDocumentAsync);
  function pickText(read: () => Promise<string>) {
    pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///x.json" }] } as never);
    global.fetch = jest.fn().mockResolvedValue({ text: read }) as never;
  }

  async function renderWithEntries(entries: HistoryEntry[]) {
    jest.mocked(loadHistory).mockResolvedValue(entries);
    await renderHistoryScreen();
    await screen.findByText(entries.length > 0 ? "First" : "Importieren");
  }

  it("exports the history without the local result paths", async () => {
    await renderWithEntries([makeEntry()]);
    await pressInMenu("Exportieren");
    expect(saveTextFile).toHaveBeenCalledWith("reaper-history.json", serialiseHistory([makeEntry()]));
  });

  it("says when the export fails", async () => {
    jest.mocked(saveTextFile).mockRejectedValueOnce(new Error("no share sheet"));
    await renderWithEntries([makeEntry()]);
    await pressInMenu("Exportieren");
    await waitFor(() => expect(screen.getByText("Export fehlgeschlagen.")).toBeTruthy());
  });

  it.each([
    [2, "2 Einträge importiert."],
    [0, "Die Datei enthält keine neuen Einträge."],
  ])("imports into an empty history (%s new)", async (added, message) => {
    pickText(async () => serialiseHistory([makeEntry()]));
    jest.mocked(appendHistoryEntries).mockResolvedValueOnce(added);
    await renderWithEntries([]);
    expect(screen.queryByText("Exportieren")).toBeNull();
    await fireEvent.press(screen.getByText("Importieren"));
    await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
    expect(appendHistoryEntries).toHaveBeenCalledWith([makeEntry({ result: null })]);
  });

  it.each([
    ["a foreign file", async () => "{}"],
    ["an unreadable file", () => Promise.reject(new Error("gone"))],
  ])("rejects %s", async (_name, read) => {
    pickText(read);
    await renderWithEntries([]);
    await fireEvent.press(screen.getByText("Importieren"));
    await waitFor(() => expect(screen.getByText("Das ist kein Verlauf-Export von Reaper.")).toBeTruthy());
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });

  it("imports from the menu of a history that already has entries", async () => {
    pickText(async () => serialiseHistory([makeEntry()]));
    jest.mocked(appendHistoryEntries).mockResolvedValueOnce(1);
    await renderWithEntries([makeEntry()]);
    await pressInMenu("Importieren");
    expect(await screen.findByText("1 Eintrag importiert.")).toBeTruthy();
  });

  it("does nothing when no file is picked", async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    await renderWithEntries([]);
    await fireEvent.press(screen.getByText("Importieren"));
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });
});
