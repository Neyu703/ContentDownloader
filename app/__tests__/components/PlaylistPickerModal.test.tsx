import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { PlaylistPickerModal, type PlaylistPickerViewState } from "../../components/PlaylistPickerModal";
import type { PlaylistEntry } from "../../downloader/types";
import { initI18n } from "../../i18n";

// PlaylistPickerModal renders every label via useTranslation()'s translate(), which otherwise returns the raw key.
initI18n("de");

// PlaylistPickerModal renders through useStyles() -> useTheme() -> ThemeContext, which imports
// AsyncStorage (for the persisted theme setting) even when no ThemeProvider is mounted.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const ENTRIES: PlaylistEntry[] = [
  { id: "a", url: "u1", title: "Video A", thumbnail: null, duration: 60 },
  { id: "b", url: "u2", title: "Video B", thumbnail: null, duration: 120 },
];

function makePicker(overrides: Partial<PlaylistPickerViewState> = {}): PlaylistPickerViewState {
  return {
    info: { title: "My Playlist", entries: ENTRIES, totalCount: null },
    selected: new Set([0, 1]),
    isRestSelected: true,
    known: new Set(),
    isSkippingKnown: false,
    isLoadingMore: false,
    hasLoadError: false,
    isConfirming: false,
    noMorePages: false,
    ...overrides,
  };
}

const NOOP_HANDLERS = {
  onToggleEntry: jest.fn(),
  onToggleAll: jest.fn(),
  onToggleSkipKnown: jest.fn(),
  onSelectOnly: jest.fn(),
  onLoadMore: jest.fn(),
  onConfirm: jest.fn(),
  onFollow: jest.fn(() => Promise.resolve()),
  onCancel: jest.fn(),
};

describe("PlaylistPickerModal", () => {
  it("renders nothing when picker is null", async () => {
    const { toJSON } = await render(<PlaylistPickerModal picker={null} format="audio" {...NOOP_HANDLERS} />);
    expect(toJSON()).toBeNull();
  });

  it("shows the total count in the title when known", async () => {
    await render(<PlaylistPickerModal picker={makePicker({ info: { ...makePicker().info, totalCount: 42 } })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("My Playlist (42)")).toBeTruthy();
  });

  it("omits the count when totalCount is null", async () => {
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("My Playlist")).toBeTruthy();
  });

  it("shows 'Alle abwählen' when everything is selected", async () => {
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("Alle abwählen")).toBeTruthy();
  });

  it("shows 'Alle auswählen' when not everything is selected", async () => {
    await render(<PlaylistPickerModal picker={makePicker({ selected: new Set([0]) })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("Alle auswählen")).toBeTruthy();
  });

  it("calls onToggleAll when the toggle link is pressed", async () => {
    const onToggleAll = jest.fn();
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} onToggleAll={onToggleAll} />);
    await fireEvent.press(screen.getByText("Alle abwählen"));
    expect(onToggleAll).toHaveBeenCalled();
  });

  it("renders each entry and calls onToggleEntry when one is pressed", async () => {
    const onToggleEntry = jest.fn();
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} onToggleEntry={onToggleEntry} />);
    expect(screen.getByText("Video A")).toBeTruthy();
    expect(screen.getByText("Video B")).toBeTruthy();
    await fireEvent.press(screen.getByText("Video A"));
    expect(onToggleEntry).toHaveBeenCalledWith(0);
  });

  it("calls onLoadMore on end reached", async () => {
    const onLoadMore = jest.fn();
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} onLoadMore={onLoadMore} />);
    fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    expect(onLoadMore).toHaveBeenCalled();
  });

  it("shows the loading footer while isLoadingMore", async () => {
    await render(<PlaylistPickerModal picker={makePicker({ isLoadingMore: true })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("Lädt weitere Videos…")).toBeTruthy();
  });

  it("offers another try after a page failed, and leaves scrolling alone until then", async () => {
    const onLoadMore = jest.fn();
    await render(<PlaylistPickerModal picker={makePicker({ hasLoadError: true })} format="audio" {...NOOP_HANDLERS} onLoadMore={onLoadMore} />);
    expect(screen.getByText("Der Rest der Playlist lädt gerade nicht.")).toBeTruthy();
    expect(screen.getByTestId("playlist-entry-list").props.onEndReached).toBeUndefined();
    await fireEvent.press(screen.getByText("Erneut laden"));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("shows how far the rest has loaded and locks the selection meanwhile", async () => {
    const onToggleEntry = jest.fn();
    const picker = makePicker({ isConfirming: true, info: { ...makePicker().info, totalCount: 300 } });
    await render(<PlaylistPickerModal picker={picker} format="audio" {...NOOP_HANDLERS} onToggleEntry={onToggleEntry} />);
    expect(screen.getByText("Lädt Playlist: 2 von 300")).toBeTruthy();
    await fireEvent.press(screen.getByText("Video A"));
    expect(onToggleEntry).not.toHaveBeenCalled();
  });

  it("shows no loading footer otherwise", async () => {
    await render(<PlaylistPickerModal picker={makePicker({ isLoadingMore: false })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.queryByText("Lädt weitere Videos…")).toBeNull();
  });

  it("disables confirm and shows 'Nichts ausgewählt' when nothing is selected", async () => {
    await render(<PlaylistPickerModal picker={makePicker({ selected: new Set() })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("Nichts ausgewählt")).toBeTruthy();
  });

  it("calls onConfirm when the confirm button is pressed with a selection", async () => {
    const onConfirm = jest.fn();
    await render(<PlaylistPickerModal picker={makePicker()} format="video" {...NOOP_HANDLERS} onConfirm={onConfirm} />);
    await fireEvent.press(screen.getByText("2 Videos herunterladen"));
    expect(onConfirm).toHaveBeenCalled();
  });

  it("calls onCancel on the close button and on the overlay", async () => {
    const onCancel = jest.fn();
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} onCancel={onCancel} />);
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId("sheet-backdrop"));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});

describe("search and range", () => {
  const entries: PlaylistEntry[] = ["Intro", "Café am See", "Regen", "Cafe Nacht", "Ende"].map((title, index) => ({
    id: String(index),
    url: `u${index}`,
    title,
    thumbnail: null,
    duration: 0,
  }));
  const picker = (overrides: Partial<PlaylistPickerViewState> = {}) =>
    makePicker({ info: { title: "Mix", entries, totalCount: 5 }, selected: new Set([0, 1, 2, 3, 4]), ...overrides });

  beforeEach(() => jest.clearAllMocks());

  it("filters by title without touching the selection, and starts empty the next time", async () => {
    const view = await render(<PlaylistPickerModal picker={picker()} format="audio" {...NOOP_HANDLERS} />);
    await fireEvent.changeText(screen.getByPlaceholderText("In der Playlist suchen"), "cafe");
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByText("5 Audios herunterladen")).toBeTruthy();
    expect(NOOP_HANDLERS.onLoadMore).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Cafe Nacht"));
    expect(NOOP_HANDLERS.onToggleEntry).toHaveBeenCalledWith(3);
    await fireEvent.changeText(screen.getByPlaceholderText("In der Playlist suchen"), "xyz");
    expect(screen.getByText("Keine Treffer")).toBeTruthy();

    await view.rerender(<PlaylistPickerModal picker={null} format="audio" {...NOOP_HANDLERS} />);
    await view.rerender(<PlaylistPickerModal picker={picker()} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(5);
  });

  it("loads the rest page by page while a search is on, until one fails", async () => {
    const long = { info: { title: "Mix", entries, totalCount: 30 } };
    const view = await render(<PlaylistPickerModal picker={picker(long)} format="audio" {...NOOP_HANDLERS} />);
    await fireEvent.changeText(screen.getByPlaceholderText("In der Playlist suchen"), "cafe");
    expect(NOOP_HANDLERS.onLoadMore).toHaveBeenCalledTimes(1);
    await view.rerender(<PlaylistPickerModal picker={picker({ ...long, isLoadingMore: true })} format="audio" {...NOOP_HANDLERS} />);
    expect(NOOP_HANDLERS.onLoadMore).toHaveBeenCalledTimes(1);
    await view.rerender(<PlaylistPickerModal picker={picker(long)} format="audio" {...NOOP_HANDLERS} />);
    expect(NOOP_HANDLERS.onLoadMore).toHaveBeenCalledTimes(2);
    await view.rerender(<PlaylistPickerModal picker={picker({ ...long, hasLoadError: true })} format="audio" {...NOOP_HANDLERS} />);
    expect(NOOP_HANDLERS.onLoadMore).toHaveBeenCalledTimes(2);
  });

  it("selects from the first to the last tapped entry, in either order", async () => {
    await render(<PlaylistPickerModal picker={picker()} format="audio" {...NOOP_HANDLERS} />);
    await fireEvent.press(screen.getByText("Bereich wählen"));
    expect(screen.getByText("Tippe den ersten Eintrag an.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Cafe Nacht"));
    expect(screen.getByText("Tippe jetzt den letzten Eintrag an.")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Cafe Nacht" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Intro" })).not.toBeChecked();
    await fireEvent.press(screen.getByText("Café am See"));
    expect(NOOP_HANDLERS.onSelectOnly).toHaveBeenCalledWith([1, 2, 3]);
    expect(NOOP_HANDLERS.onToggleEntry).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Bereich wählen"));
    await fireEvent.press(screen.getByText("Bereich abbrechen"));
    expect(screen.queryByText("Tippe den ersten Eintrag an.")).toBeNull();
  });

  it("marks entries that were downloaded before and leaves them out on request", async () => {
    const view = await render(<PlaylistPickerModal picker={picker({ known: new Set([2]) })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByRole("checkbox", { name: "Regen, Schon geladen" })).toBeTruthy();
    await fireEvent.press(screen.getByText("Schon Geladene auslassen (1)"));
    expect(NOOP_HANDLERS.onToggleSkipKnown).toHaveBeenCalled();
    await view.rerender(<PlaylistPickerModal picker={picker({ known: new Set([2]), isSkippingKnown: true })} format="audio" {...NOOP_HANDLERS} />);
    expect(screen.getByText("Schon Geladene mitnehmen (1)")).toBeTruthy();
  });
});

describe("following the list", () => {
  it("follows once and says so", async () => {
    const onFollow = jest.fn(() => Promise.resolve());
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} onFollow={onFollow} />);
    await act(async () => void (await fireEvent.press(screen.getByText("Neuen Videos folgen"))));
    expect(screen.getByText("Abonniert")).toBeTruthy();
    await fireEvent.press(screen.getByText("Abonniert"));
    expect(onFollow).toHaveBeenCalledTimes(1);
  });

  it("says why it could not", async () => {
    const onFollow = jest.fn(() => Promise.reject(new Error("errors.alreadyFollowed")));
    await render(<PlaylistPickerModal picker={makePicker()} format="audio" {...NOOP_HANDLERS} onFollow={onFollow} />);
    await act(async () => void (await fireEvent.press(screen.getByText("Neuen Videos folgen"))));
    expect(screen.getByText("Dem folgst du schon.")).toBeTruthy();
  });
});
