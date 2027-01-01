import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { BackHandler, Platform, Text } from "react-native";
import { downloader } from "../../downloader";
import { initI18n } from "../../i18n";
import * as DocumentPicker from "expo-document-picker";
import { saveTextFile } from "../../lib/saveTextFile";
import { serialiseBackup } from "../../lib/backup";
import { appendHistoryEntries, loadHistory, removeHistoryEntries, setHistoryEntriesPinned, type HistoryEntry } from "../../lib/downloadHistory";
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
  setHistoryEntriesPinned: jest.fn().mockResolvedValue(undefined),
  isHistoryEntry: jest.fn(() => true),
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../../lib/saveTextFile", () => ({ saveTextFile: jest.fn() }));
jest.mock("../../downloader", () => ({
  downloader: { enqueue: jest.fn(), getAutoSave: jest.fn().mockResolvedValue(false), setAutoSave: jest.fn().mockResolvedValue(undefined) },
}));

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

  it("downloads again with the same extras, and has a live stream looked up anew", async () => {
    const extras = { asGif: true, splitChapters: true, audioLanguage: "de", subtitleLanguage: "en" };
    (loadHistory as jest.Mock).mockResolvedValue([makeEntry({ title: "Foo", uploader: "Band", isLive: true, ...extras })]);
    await renderHistoryScreen();
    await waitFor(() => expect(screen.getByText("Foo")).toBeTruthy());

    await fireEvent.press(screen.getByText("Erneut laden"));

    expect(downloader.enqueue).toHaveBeenCalledWith(expect.objectContaining(extras));
    expect(jest.mocked(downloader.enqueue).mock.calls[0][0].uploader).toBeUndefined();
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

      expect(removeHistoryEntries).toHaveBeenCalledWith(["a", "b"]);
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
    expect(setHistoryEntriesPinned).toHaveBeenCalledWith(["a"], expected);
  });
});

describe("filters", () => {
  async function renderEntries() {
    jest.mocked(loadHistory).mockResolvedValue([
      makeEntry({ id: "a", title: "Song" }),
      makeEntry({ id: "b", title: "Clip", format: "video", completedAt: 2000 }),
      makeEntry({ id: "c", title: "Talk", url: "https://talks.test/1", completedAt: 3000 }),
    ]);
    await renderHistoryScreen();
    await screen.findByText("Song");
    await fireEvent.press(screen.getByLabelText("Sortieren und filtern"));
  }
  const titles = () => screen.getAllByLabelText(/erneut herunterladen/).map((node) => node.props.accessibilityLabel.split("“")[0].slice(1));

  it("narrows by format and site, and each chip takes its filter away", async () => {
    await renderEntries();
    await fireEvent.press(screen.getByRole("radio", { name: "Audio" }));
    await fireEvent.press(screen.getByRole("radio", { name: "talks.test" }));
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(titles()).toEqual(["Talk"]);
    // The next sheet has a close button too.
    await waitFor(() => expect(screen.queryByLabelText("Schließen")).toBeNull());

    await fireEvent.press(screen.getByLabelText("Exportieren, importieren, leeren"));
    expect(screen.queryByText("Verlauf leeren")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schließen"));

    await fireEvent.press(screen.getByLabelText("Filter „talks.test“ entfernen"));
    expect(titles()).toEqual(["Talk", "Song"]);
    await fireEvent.press(screen.getByLabelText("Filter „Audio“ entfernen"));
    expect(titles()).toEqual(["Talk", "Clip", "Song"]);
  });

  it("sorts, and resets everything at once", async () => {
    await renderEntries();
    await fireEvent.press(screen.getByRole("radio", { name: "Titel" }));
    expect(titles()).toEqual(["Clip", "Song", "Talk"]);
    await fireEvent.press(screen.getByRole("radio", { name: "Video" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Alle" }));
    await fireEvent.press(screen.getByRole("radio", { name: "YouTube" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Alle Seiten" }));
    await fireEvent.press(screen.getByText("Zurücksetzen"));
    expect(titles()).toEqual(["Talk", "Clip", "Song"]);
    expect(screen.queryByLabelText(/^Filter „/)).toBeNull();
  });

  it("offers to reset the filters when nothing is left", async () => {
    await renderEntries();
    await fireEvent.press(screen.getByRole("radio", { name: "Video" }));
    await fireEvent.press(screen.getByRole("radio", { name: "talks.test" }));
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.getAllByText("Zurücksetzen")).toHaveLength(1));
    await fireEvent.press(screen.getByText("Zurücksetzen"));
    expect(titles()).toHaveLength(3);
  });
});

describe("selecting entries", () => {
  const first = makeEntry({ id: "a", title: "First", completedAt: 2000 });
  const second = makeEntry({ id: "b", title: "Second", completedAt: 1000, pinned: false });

  async function select(entries = [first, second]) {
    jest.mocked(loadHistory).mockResolvedValue(entries);
    await renderHistoryScreen();
    await fireEvent(await screen.findByLabelText("Mehr zu „First“"), "longPress");
    expect(screen.getByText("1 ausgewählt")).toBeTruthy();
  }

  it("removes the selected ones and offers to undo it", async () => {
    await select();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Second" }));
    expect(screen.getByText("2 ausgewählt")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "First" }));
    await fireEvent.press(screen.getByLabelText("Entfernen"));
    expect(removeHistoryEntries).toHaveBeenCalledWith(["b"]);
    expect(await screen.findByText("Rückgängig")).toBeTruthy();
    expect(screen.getByText("Verlauf")).toBeTruthy();
  });

  it("pins all of them, or unpins them if all are pinned", async () => {
    await select();
    await fireEvent.press(screen.getByText("Alle"));
    await fireEvent.press(screen.getByLabelText("Anheften"));
    expect(setHistoryEntriesPinned).toHaveBeenLastCalledWith(["a", "b"], true);

    jest.mocked(loadHistory).mockResolvedValue([{ ...first, pinned: true }]);
    await fireEvent.press(screen.getByText("Home"));
    await fireEvent.press(screen.getByText("History"));
    await fireEvent(await screen.findByLabelText("„First“ nicht mehr anheften"), "press");
    expect(setHistoryEntriesPinned).toHaveBeenLastCalledWith(["a"], false);
    await fireEvent(screen.getByLabelText("Mehr zu „First“"), "longPress");
    expect(screen.getByLabelText("Lösen")).toBeTruthy();
  });

  it("downloads all of them again, keeping those selected that did not start", async () => {
    jest.mocked(downloader.enqueue).mockResolvedValueOnce("job").mockRejectedValueOnce(new Error("Server weg"));
    await select();
    await fireEvent.press(screen.getByText("Alle"));
    await fireEvent.press(screen.getByLabelText("Erneut laden"));
    expect(await screen.findByText("Server weg")).toBeTruthy();
    expect(screen.getByText("1 ausgewählt")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Second" })).toBeChecked();
  });

  it("starts from the menu or the sheet of an entry and ends without a change", async () => {
    jest.mocked(loadHistory).mockResolvedValue([first, second]);
    await renderHistoryScreen();
    await screen.findByText("First");
    await pressInMenu("Einträge auswählen");
    expect(screen.getByText("0 ausgewählt")).toBeTruthy();
    expect(screen.queryByLabelText("Entfernen")).toBeNull();
    await fireEvent.press(screen.getByText("Alle"));
    await fireEvent.press(screen.getByText("Keine"));
    await fireEvent.press(screen.getByLabelText("Auswahl beenden"));
    await waitFor(() => expect(screen.queryByText("Einträge auswählen")).toBeNull());

    await fireEvent.press(screen.getByLabelText("Mehr zu „Second“"));
    await fireEvent.press(screen.getByText("Auswählen"));
    expect(screen.getByRole("checkbox", { name: "Second" })).toBeChecked();
  });

  it("ends with Android's back button", async () => {
    Platform.OS = "android";
    const listen = jest.spyOn(BackHandler, "addEventListener");
    await select();
    const onBack = listen.mock.calls.filter(([event]) => event === "hardwareBackPress").at(-1)![1];
    await act(async () => void expect(onBack({} as never)).toBe(true));
    expect(screen.queryByText("1 ausgewählt")).toBeNull();
    Platform.OS = "ios";
  });
});

it("goes to Home once another format of an entry is on its way", async () => {
  jest.mocked(loadHistory).mockResolvedValue([makeEntry()]);
  await renderHistoryScreen();
  await fireEvent.press(await screen.findByLabelText("Mehr zu „First“"));
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  await fireEvent.press(screen.getByText("Opus"));
  expect(await screen.findByText("Home Screen Placeholder")).toBeTruthy();
  await fireEvent.press(screen.getByText("History"));
  await fireEvent.press(await screen.findByLabelText("Mehr zu „First“"));
  await fireEvent.press(screen.getAllByLabelText("Schließen").at(-1)!);
});

describe("export and import", () => {
  const pick = jest.mocked(DocumentPicker.getDocumentAsync);
  // Restoring settings also reads the language again, which is the device's if none is stored.
  beforeEach(() => void initI18n("de"));
  const historyOnly = JSON.stringify({ app: "reaper", version: 1, entries: [makeEntry()] });
  function pickText(read: () => Promise<string>) {
    pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///x.json" }] } as never);
    global.fetch = jest.fn().mockResolvedValue({ text: read }) as never;
  }

  async function renderWithEntries(entries: HistoryEntry[]) {
    jest.mocked(loadHistory).mockResolvedValue(entries);
    await renderHistoryScreen();
    await screen.findByText(entries.length > 0 ? "First" : "Importieren");
  }

  it("exports history and settings", async () => {
    await renderWithEntries([makeEntry()]);
    await pressInMenu("Exportieren");
    await waitFor(() =>
      expect(saveTextFile).toHaveBeenCalledWith("reaper-backup.json", serialiseBackup({ entries: [makeEntry()], settings: {}, autoSave: false }))
    );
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
  ])("imports an older export into an empty history (%s new)", async (added, message) => {
    pickText(async () => historyOnly);
    jest.mocked(appendHistoryEntries).mockResolvedValueOnce(added);
    await renderWithEntries([]);
    expect(screen.queryByText("Exportieren")).toBeNull();
    await fireEvent.press(screen.getByText("Importieren"));
    await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
    expect(appendHistoryEntries).toHaveBeenCalledWith([makeEntry({ result: null })]);
  });

  it.each([
    ["Verlauf und Einstellungen", "1 Eintrag importiert. Einstellungen übernommen.", true],
    ["Nur den Verlauf", "1 Eintrag importiert.", false],
    ["Nur die Einstellungen", "Einstellungen übernommen.", true],
  ])("asks what to take from a full backup: %s", async (choice, message, takesSettings) => {
    pickText(async () => serialiseBackup({ entries: [makeEntry()], settings: { palette: "nord" }, autoSave: true }));
    await renderWithEntries([makeEntry()]);
    await pressInMenu("Importieren");
    await fireEvent.press(await screen.findByText(choice));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(jest.mocked(downloader.setAutoSave).mock.calls).toEqual(takesSettings ? [[true]] : []);
  });

  it("takes a backup without history right away", async () => {
    pickText(async () => serialiseBackup({ entries: [], settings: { palette: "nord" }, autoSave: null }));
    await renderWithEntries([]);
    await fireEvent.press(screen.getByText("Importieren"));
    expect(await screen.findByText("Einstellungen übernommen.")).toBeTruthy();
    expect(downloader.setAutoSave).not.toHaveBeenCalled();
  });

  it("changes nothing when the question is closed", async () => {
    pickText(async () => serialiseBackup({ entries: [makeEntry()], settings: {}, autoSave: true }));
    await renderWithEntries([]);
    await fireEvent.press(screen.getByText("Importieren"));
    await screen.findByText("Nur den Verlauf");
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Nur den Verlauf")).toBeNull());
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });

  it.each([
    ["a foreign file", async () => "{}"],
    ["an unreadable file", () => Promise.reject(new Error("gone"))],
  ])("rejects %s", async (_name, read) => {
    pickText(read);
    await renderWithEntries([]);
    await fireEvent.press(screen.getByText("Importieren"));
    await waitFor(() => expect(screen.getByText("Das ist keine Sicherung von Reaper.")).toBeTruthy());
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });

  it("does nothing when no file is picked", async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    await renderWithEntries([]);
    await fireEvent.press(screen.getByText("Importieren"));
    expect(appendHistoryEntries).not.toHaveBeenCalled();
  });
});

describe("a saved file", () => {
  const openSavedFile = jest.fn();
  beforeEach(() => {
    downloader.openSavedFile = openSavedFile.mockResolvedValue(undefined);
    jest.mocked(loadHistory).mockResolvedValue([makeEntry({ savedUri: "content://1" }), makeEntry({ id: "b", title: "Second" })]);
  });
  afterEach(() => {
    delete downloader.openSavedFile;
  });

  it("opens from the menu, and says why if it can't", async () => {
    openSavedFile.mockRejectedValueOnce(new Error("Nicht mehr da"));
    await renderHistoryScreen();
    await fireEvent.press(await screen.findByLabelText("Mehr zu „First“"));
    await fireEvent.press(screen.getByText("Anhören"));
    expect(openSavedFile).toHaveBeenCalledWith("content://1", "mp3");
    expect(await screen.findByText("Nicht mehr da")).toBeTruthy();
  });

  it("is not offered where none is known", async () => {
    await renderHistoryScreen();
    await fireEvent.press(await screen.findByLabelText("Mehr zu „Second“"));
    expect(screen.queryByText("Anhören")).toBeNull();
  });
});
