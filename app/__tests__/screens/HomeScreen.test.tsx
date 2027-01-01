import { Animated, AppState, Dimensions, PanResponder, Platform, StyleSheet, type PanResponderCallbacks } from "react-native";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import { useShareIntent } from "expo-share-intent";
import * as Sharing from "expo-sharing";
import { savePresets } from "../../downloader/presets";
import { DEFAULT_DOWNLOAD_OPTIONS, saveDownloadOptions } from "../../downloader/downloadOptions";
import { useIncomingLink } from "../../hooks/useIncomingLink";
import { useWidgetLink } from "../../hooks/useWidgetLink";
import { HomeScreen } from "../../screens/HomeScreen";
import { initI18n } from "../../i18n";
import type { JobState, PlaylistInfo, SetupState } from "../../downloader/types";
import { darkColors } from "../../theme/colors";

// HomeScreen renders every label via useTranslation()'s translate(), which otherwise returns the raw key.
initI18n("de");

jest.mock("../../hooks/useIncomingLink", () => ({ useIncomingLink: jest.fn() }));
jest.mock("../../hooks/useWidgetLink", () => ({ useWidgetLink: jest.fn() }));
jest.mock("expo-clipboard", () => ({ getStringAsync: jest.fn() }));
jest.mock("expo-share-intent", () => ({ useShareIntent: jest.fn() }));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

let mockIsFocused = true;
const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => mockIsFocused,
  useNavigation: () => ({ navigate: mockNavigate }),
}));

// The tests run without a DOM; this is the little of it that pasting and dropping need.
const listeners = new Map<string, (event: unknown) => void>();
let mockDialog: object | null = null;
beforeEach(() => {
  mockIsFocused = true;
  mockDialog = null;
  listeners.clear();
  (globalThis as { document?: unknown }).document = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
    querySelector: () => mockDialog,
  };
});
afterAll(() => {
  delete (globalThis as { document?: unknown }).document;
});

let mockDownloader: ReturnType<typeof makeDownloader>;
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

function setWindowWidth(width: number, height = 800, fontScale = 1) {
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height, scale: 1, fontScale });
}

function makeDownloader(overrides: Record<string, unknown> = {}) {
  let listener: ((jobs: JobState[], setup: SetupState) => void) | null = null;
  const unsubscribe = jest.fn();
  const subscribe = jest.fn((l: (jobs: JobState[], setup: SetupState) => void) => {
    listener = l;
    l([], { phase: "ready", message: "" });
    return unsubscribe;
  });
  return {
    subscribe,
    unsubscribe,
    getEngineStatus: jest.fn().mockResolvedValue({ version: null, updatedAt: null }),
    async push(jobs: JobState[], setup: SetupState = { phase: "ready", message: "" }) {
      await act(() => {
        listener?.(jobs, setup);
      });
    },
    enqueue: jest.fn().mockResolvedValue("job-1"),
    cancel: jest.fn(),
    pause: jest.fn().mockResolvedValue(undefined),
    resume: jest.fn().mockResolvedValue(undefined),
    moveToFront: jest.fn().mockResolvedValue(undefined),
    schedule: jest.fn().mockResolvedValue(undefined),
    allowMobileData: jest.fn().mockResolvedValue(undefined),
    removeJob: jest.fn(),
    getPlaylistInfo: jest.fn(),
    getStorage: jest.fn().mockResolvedValue({ usedMB: 0, freeMB: 50_000 }),
    openFile: jest.fn().mockResolvedValue(undefined),
    saveAll: jest.fn().mockResolvedValue(undefined),
    getLanguageName: jest.fn((tag: string) => `Sprache ${tag}`),
    ...overrides,
  };
}

describe("server notice", () => {
  it("appears on Home when the downloader can check an unreachable server", async () => {
    mockDownloader = makeDownloader({ checkServer: jest.fn().mockResolvedValue(false) });
    await render(<HomeScreen />);
    expect(await screen.findByText("Server nicht erreichbar")).toBeTruthy();
  });
});

function makeJob(overrides: Partial<JobState> = {}): JobState {
  return {
    id: "j1",
    url: "https://youtube.com/watch?v=x",
    format: "audio",
    quality: "320",
    phase: "downloading",
    title: "My Song",
    progress: 10,
    etaSeconds: null,
    lastLine: "",
    result: null,
    ext: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

const URL_PLACEHOLDER = "Link einfügen oder Titel suchen";

/** Sets what expo-share-intent's hook reports for the next render; defaults to "nothing shared". */
function mockShareIntent(webUrl: string | null = null, title?: string) {
  const resetShareIntent = jest.fn();
  (useShareIntent as jest.Mock).mockReturnValue({
    shareIntent: { text: webUrl, webUrl, files: null, type: webUrl ? "weburl" : null, meta: title ? { title } : null },
    resetShareIntent,
  });
  return resetShareIntent;
}

function makePlaylistInfo(overrides: Partial<PlaylistInfo> = {}): PlaylistInfo {
  return {
    title: "My Playlist",
    entries: [
      { id: "e1", url: "https://youtube.com/watch?v=e1", title: "Video 1", thumbnail: null, duration: 60 },
      { id: "e2", url: "https://youtube.com/watch?v=e2", title: "Video 2", thumbnail: null, duration: 120 },
    ],
    totalCount: 2,
    ...overrides,
  };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockDownloader = makeDownloader();
  mockShareIntent();
  setWindowWidth(400);
  Platform.OS = "ios";
  // JobCard's own expand/collapse animation is already covered by JobCard.test.tsx; stubbing it
  // here avoids a real 220ms setTimeout outliving a fast test and firing during a later one.
  jest
    .spyOn(Animated, "timing")
    .mockReturnValue({ start: (cb?: (result: { finished: boolean }) => void) => cb?.({ finished: true }) } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete (globalThis as { window?: { location?: unknown } }).window?.location;
});

describe("format/quality selection", () => {
  it("resets quality to the format's default when the format changes", async () => {
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByText("Nur Audio"));
    await fireEvent.press(screen.getByText("Video (MP4)"));
    expect(screen.getByText("Beste verfügbare Qualität")).toBeTruthy();
  });

  it("lets the user pick a specific quality", async () => {
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByText("MP3 320 kbps · Beste"));
    await fireEvent.press(screen.getByText("MP3 192 kbps · Gut"));
    expect(screen.getByText("MP3 192 kbps · Gut")).toBeTruthy();
  });

  it("restores a saved format/quality preference on mount instead of the hardcoded default", async () => {
    await AsyncStorage.setItem("contentdownloader.formatPreference", JSON.stringify({ format: "video", quality: "720" }));
    await render(<HomeScreen />);
    await waitFor(() => expect(screen.getByText("Video (MP4)")).toBeTruthy());
    expect(screen.getByText("720p")).toBeTruthy();
  });

  it("ignores an invalid saved preference and keeps the hardcoded default", async () => {
    await AsyncStorage.setItem("contentdownloader.formatPreference", JSON.stringify({ format: "audio", quality: "not-a-real-quality" }));
    await render(<HomeScreen />);
    await waitFor(() => expect(screen.getByText("MP3 320 kbps · Beste")).toBeTruthy());
  });

  it("persists a format change for the next launch", async () => {
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByText("Nur Audio"));
    await fireEvent.press(screen.getByText("Video (MP4)"));
    await waitFor(async () => {
      const stored = await AsyncStorage.getItem("contentdownloader.formatPreference");
      expect(stored && JSON.parse(stored)).toEqual({ format: "video", qualities: { audio: "320", video: "best" } });
    });
  });

  it("persists a quality change for the next launch", async () => {
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByText("MP3 320 kbps · Beste"));
    await fireEvent.press(screen.getByText("MP3 192 kbps · Gut"));
    await waitFor(async () => {
      const stored = await AsyncStorage.getItem("contentdownloader.formatPreference");
      expect(stored && JSON.parse(stored)).toEqual({ format: "audio", qualities: { audio: "192", video: "best" } });
    });
  });
});

describe("paste", () => {
  it("fills the url field with trimmed clipboard text", async () => {
    (Clipboard.getStringAsync as jest.Mock).mockResolvedValueOnce("  https://youtu.be/abc  ");
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByLabelText("Einfügen"));
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Link einfügen oder Titel suchen").props.value).toBe(
        "https://youtu.be/abc"
      );
    });
  });

  it("leaves the url field untouched when the clipboard holds no link, and says so", async () => {
    (Clipboard.getStringAsync as jest.Mock).mockResolvedValueOnce("Bis morgen!");
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByLabelText("Einfügen"));
    expect(await screen.findByText("Im kopierten Text steht kein Link.")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Link einfügen oder Titel suchen").props.value).toBe("");
    });
  });
});

describe("preview debounce", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  it("does nothing when the downloader has no getVideoInfo (native)", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(screen.queryByText("Suche Video…")).toBeNull();
  });

  it("fetches and shows a preview after the debounce for a plain video url", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 90, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    expect(screen.getByText("Suche Video…")).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.getByText("A Video")).toBeTruthy());
    expect(screen.getByText("1:30")).toBeTruthy();
    expect(getVideoInfo).toHaveBeenCalledWith("https://youtu.be/abc", expect.any(Object));
  });

  it("names the size, and says beforehand what playing everywhere costs", async () => {
    const formats = [
      { vcodec: "none", acodec: "mp4a.40.2", filesize: 1048576 },
      { vcodec: "avc1", acodec: "none", width: 1280, height: 720, filesize: 2097152 },
      { vcodec: "vp9", acodec: "none", width: 1920, height: 1080, filesize: 3145728 },
    ];
    await AsyncStorage.setItem("contentdownloader.formatPreference", JSON.stringify({ format: "video", qualities: { audio: "320", video: "best" } }));
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 90, thumbnail: null, uploader: null, formats });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), "https://youtu.be/abc");
    await act(() => jest.advanceTimersByTimeAsync(600));
    expect(screen.getByText("1080p · ≈ 4.0 MB")).toBeTruthy();

    await act(() => saveDownloadOptions({ ...DEFAULT_DOWNLOAD_OPTIONS, playsEverywhere: true }));
    expect(screen.getByText("720p · ≈ 3.0 MB")).toBeTruthy();
    expect(screen.getByText(/nur bis 720p/)).toBeTruthy();

    getVideoInfo.mockResolvedValue({ title: "Other", duration: 90, thumbnail: null, uploader: null, formats: formats.slice(2) });
    await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), "https://youtu.be/def");
    await act(() => jest.advanceTimersByTimeAsync(600));
    expect(screen.getByText(/wird nach dem Laden umgewandelt/)).toBeTruthy();
    await AsyncStorage.clear();
  });

  it("offers the languages of a video, and asks only for another one than the original", async () => {
    const sounds = [["de", -1], ["en-US", 10]].map(([language, language_preference]) => ({ vcodec: "none", acodec: "opus", language, language_preference }));
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 90, thumbnail: null, uploader: null, formats: sounds });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const enter = async () => {
      await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), "https://youtu.be/abc");
      await act(() => jest.advanceTimersByTimeAsync(600));
    };
    await enter();
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ audioLanguage: null }));

    await enter();
    await fireEvent.press(screen.getByText("Sprache en · Original"));
    await fireEvent.press(screen.getByText("Sprache de"));
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ audioLanguage: "de" }));
  });

  it("offers to split a video with chapters, anew for each link", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "Mix", duration: 90, thumbnail: null, uploader: null, chapterCount: 12 });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const enter = async (link: string) => {
      await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), link);
      await act(() => jest.advanceTimersByTimeAsync(600));
    };
    const toggle = () => screen.getByRole("switch", { name: "In 12 Titel aufteilen" });
    await enter("https://youtu.be/abc");
    await fireEvent.press(toggle());
    await fireEvent.press(toggle());
    expect(toggle()).not.toBeChecked();
    await fireEvent.press(toggle());
    expect(toggle()).toBeChecked();
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Mix", splitChapters: true }));

    await enter("https://youtu.be/def");
    expect(toggle()).not.toBeChecked();
  });

  it("chooses format, quality and folder with one tap", async () => {
    await act(() => savePresets({ list: [{ id: "p", name: "Auto", format: "video", quality: "720", folder: "Auto" }], activeId: null }));
    await render(<HomeScreen />);
    const preset = () => screen.getByRole("button", { name: "Auto" });
    const startAnother = async () => {
      await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), "https://youtu.be/abc");
      await fireEvent.press(screen.getByText("Herunterladen"));
    };
    await fireEvent.press(preset());
    expect(preset()).toBeSelected();
    await startAnother();
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ format: "video", quality: "720", subfolder: "Auto" }));

    // Lets go of the folder, the rest stays.
    await fireEvent.press(preset());
    await startAnother();
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ quality: "720", subfolder: undefined }));

    await fireEvent.press(preset());
    await fireEvent.press(screen.getByText("Nur Audio"));
    expect(preset()).not.toBeSelected();
  });

  describe("parts and subtitles", () => {
    const INFO = { title: "Talk", duration: 100, thumbnail: null, uploader: null, chapterCount: 3, subtitles: ["de"], automaticCaptions: ["en-orig", "de", "fr"], language: "en" };
    const enter = async (link = "https://youtu.be/abc") => {
      await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), link);
      await act(() => jest.advanceTimersByTimeAsync(600));
    };
    const start = () => fireEvent.press(screen.getByText("Herunterladen"));
    const clipSwitch = () => screen.getByRole("switch", { name: "Nur einen Ausschnitt laden" });
    const show = async (info: object = INFO) => {
      const saveSubtitles = jest.fn().mockResolvedValue(undefined);
      mockDownloader = makeDownloader({ getVideoInfo: jest.fn().mockResolvedValue(info), updateJobPreview: jest.fn(), saveSubtitles });
      await render(<HomeScreen />);
      await enter();
      return saveSubtitles;
    };

    it("loads only the part between two times, and starts anew with the next link", async () => {
      await show();
      expect(screen.getByText("In 3 Titel aufteilen")).toBeTruthy();
      await fireEvent.press(clipSwitch());
      expect(screen.getByLabelText("Bis").props.value).toBe("1:40");
      await fireEvent.changeText(screen.getByLabelText("Von"), "0:30");
      await fireEvent.changeText(screen.getByLabelText("Bis"), "0:20");
      expect(screen.getByText(/spätestens bei 1:40/)).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Bis"), "0:45,5");
      await start();
      expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(
        expect.objectContaining({ clip: { start: 30, end: 45.5 }, title: "Talk (0:30–0:46)", durationSeconds: 15.5, splitChapters: false })
      );
      await enter("https://youtu.be/def");
      expect(clipSwitch()).not.toBeChecked();
      await fireEvent.press(clipSwitch());
      await fireEvent.press(clipSwitch());
      await start();
      expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ clip: null, title: "Talk", durationSeconds: 100 }));
    });

    it("makes a GIF of a short part", async () => {
      await show();
      expect(screen.queryByText("Als GIF, ohne Ton")).toBeNull();
      await fireEvent.press(screen.getByText("Video (MP4)"));
      await fireEvent.press(clipSwitch());
      await fireEvent.press(screen.getByRole("switch", { name: "Als GIF, ohne Ton" }));
      expect(screen.getByText(/höchstens 30 Sekunden/)).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Bis"), "0:10");
      await start();
      expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ asGif: true, quality: "480", clip: { start: 0, end: 10 } }));
    });

    it("puts the chosen subtitles into the video, or saves them on their own", async () => {
      const saveSubtitles = await show();
      await fireEvent.press(screen.getByText("Video (MP4)"));
      await fireEvent.press(screen.getByText("Keine"));
      await fireEvent.press(screen.getByText("Sprache en (automatisch)"));
      await fireEvent.press(screen.getByText("Als SRT-Datei speichern"));
      expect(saveSubtitles).toHaveBeenCalledWith(expect.objectContaining({ url: "https://youtu.be/abc", title: "Talk" }), "en-orig");
      await start();
      expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ subtitleLanguage: "en-orig" }));
    });

    it("leaves them out again", async () => {
      await show();
      await fireEvent.press(screen.getByText("Video (MP4)"));
      await fireEvent.press(screen.getByText("Keine"));
      await fireEvent.press(screen.getByText("Sprache de"));
      await fireEvent.press(screen.getByText("Sprache de"));
      await fireEvent.press(screen.getByText("Keine"));
      await start();
      expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ subtitleLanguage: null }));
    });

    it("offers neither with a server that knows neither", async () => {
      await show({ ...INFO, subtitles: undefined, automaticCaptions: undefined });
      expect(screen.queryByText("Keine")).toBeNull();
      expect(screen.queryByRole("switch", { name: "Nur einen Ausschnitt laden" })).toBeNull();
    });
  });

  it("warns beforehand when a download will not fit, and shows the storage", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 3600, thumbnail: null, uploader: null });
    const getStorage = jest.fn().mockResolvedValue({ usedMB: 7, freeMB: 100 });
    mockDownloader = makeDownloader({ getVideoInfo, getStorage, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), "https://youtu.be/abc");
    await act(() => jest.advanceTimersByTimeAsync(600));
    expect(screen.getByText(/etwa 274\.7 MB frei sein, es sind 100\.0 MB/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Speicher ansehen"));
    await act(() => jest.advanceTimersByTimeAsync(600));
    expect(screen.getByText("7.0 MB")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Schließen"));

    getStorage.mockRejectedValue(new Error("old server"));
    await fireEvent.changeText(screen.getByLabelText("Link zum Herunterladen"), "https://youtu.be/def");
    await act(() => jest.advanceTimersByTimeAsync(600));
    expect(screen.queryByText(/Der Platz wird knapp/)).toBeNull();
  });

  it("renders the preview thumbnail when the fetched info includes one", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 90, thumbnail: "https://example.com/thumb.jpg", uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.getByTestId("preview-thumbnail")).toBeTruthy());
  });

  it("clears the preview immediately for a playlist url without fetching", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 90, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL123");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(getVideoInfo).not.toHaveBeenCalled();
    expect(screen.queryByText("Suche Video…")).toBeNull();
  });

  it("clears the preview for an empty url", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration: 90, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.getByText("A Video")).toBeTruthy());
    await fireEvent.changeText(input, "");
    expect(screen.queryByText("A Video")).toBeNull();
  });

  it("says so when there is no connection for the preview", async () => {
    const getVideoInfo = jest.fn().mockRejectedValue(new Error("Keine Verbindung zum Internet. Versuch es noch einmal, sobald du wieder online bist."));
    mockDownloader = makeDownloader({ getVideoInfo });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText("Link einfügen oder Titel suchen"), "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    expect(screen.getByText(/Es geht los, sobald du wieder online bist/)).toBeTruthy();
  });

  it("does not show a preview when getVideoInfo rejects", async () => {
    const getVideoInfo = jest.fn().mockRejectedValue(new Error("nope"));
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.queryByText("Suche Video…")).toBeNull());
    expect(screen.queryByText("A Video")).toBeNull();
    expect(screen.getByText("Dazu gibt es gerade keine Vorschau. Herunterladen kannst du trotzdem.")).toBeTruthy();
  });

  it.each([
    [90, "Band · 1:30"],
    [0, "Band"],
  ])("names the channel beside a duration of %s", async (duration, meta) => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "A Video", duration, thumbnail: null, uploader: "Band" });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText("Link einfügen oder Titel suchen"), "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    expect(screen.getByText(meta)).toBeTruthy();
  });

  it("clears a stale preview when the url changes to one whose getVideoInfo rejects", async () => {
    const getVideoInfo = jest
      .fn()
      .mockResolvedValueOnce({ title: "A Video", duration: 90, thumbnail: null, uploader: null })
      .mockRejectedValueOnce(new Error("nope"));
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.getByText("A Video")).toBeTruthy());

    await fireEvent.changeText(input, "https://example.com/unsupported");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.queryByText("A Video")).toBeNull());
  });

  it("only fetches the final url when typed twice within the debounce window (stale-request guard)", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "Second", duration: 30, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/first");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(300);
    });
    await fireEvent.changeText(input, "https://youtu.be/second");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.getByText("Second")).toBeTruthy());
    expect(getVideoInfo).toHaveBeenCalledTimes(1);
    expect(getVideoInfo).toHaveBeenCalledWith("https://youtu.be/second", expect.any(Object));
  });

  it("aborts the in-flight request's signal and does not warn when unmounted before it resolves", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    let resolveInfo!: (info: unknown) => void;
    const getVideoInfo = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveInfo = resolve;
        })
    );
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    const { unmount } = await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await unmount();
    resolveInfo({ title: "Too late", duration: 10, thumbnail: null, uploader: null });
    await act(async () => {
      await Promise.resolve();
    });

    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe("handleConvert — single video", () => {
  it("disables the download button while the url is blank", async () => {
    await render(<HomeScreen />);
    expect(screen.getByText("Herunterladen").parent!.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it("submits the trimmed url and clears the input", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "  https://youtu.be/abc  ");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalled());
    expect(mockDownloader.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://youtu.be/abc", format: "audio", quality: "320" })
    );
    expect(input.props.value).toBe("");
  });

  it("shows the enqueue error message and re-enables the button", async () => {
    mockDownloader = makeDownloader({ enqueue: jest.fn().mockRejectedValue(new Error("Server down")) });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByRole("alert").props.children).toBe("Server down"));
    expect(screen.getByText("Herunterladen")).toBeTruthy();
    expect(input.props.value).toBe("https://youtu.be/abc");
  });

  it("does not overwrite a new link typed while the failed submit was in flight", async () => {
    let fail!: (err: Error) => void;
    mockDownloader = makeDownloader({
      enqueue: jest.fn(() => new Promise((_resolve, reject) => (fail = reject))),
    });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    await fireEvent.changeText(input, "https://youtu.be/abc");
    // Not awaited: the press only settles once the pending request below does.
    fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalled());
    await fireEvent.changeText(input, "https://youtu.be/new");
    await act(async () => fail(new Error("Server down")));
    expect(input.props.value).toBe("https://youtu.be/new");
  });

  it("shows a generic error message when enqueue throws a non-Error value", async () => {
    mockDownloader = makeDownloader({ enqueue: jest.fn().mockRejectedValue("boom") });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByText("Herunterladen fehlgeschlagen.")).toBeTruthy());
  });

  it("patches the job with preview info fetched after the job already started", async () => {
    jest.useFakeTimers();
    const updateJobPreview = jest.fn();
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "Late Title", duration: 42, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(updateJobPreview).toHaveBeenCalledWith("job-1", expect.objectContaining({ title: "Late Title" })));
  });

  it("reuses the already in-flight debounced fetch instead of starting a second one", async () => {
    jest.useFakeTimers();
    let resolveInfo!: (info: unknown) => void;
    const getVideoInfo = jest.fn(() => new Promise((resolve) => { resolveInfo = resolve; }));
    const updateJobPreview = jest.fn();
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    expect(getVideoInfo).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText("Herunterladen"));
    await act(async () => {
      resolveInfo({ title: "Reused", duration: 5, thumbnail: null, uploader: null });
      await Promise.resolve();
    });
    await waitFor(() => expect(updateJobPreview).toHaveBeenCalledWith("job-1", expect.objectContaining({ title: "Reused" })));
    expect(getVideoInfo).toHaveBeenCalledTimes(1);
  });

  it("silently skips the preview patch when a fresh (non-debounced) fetch fails", async () => {
    const getVideoInfo = jest.fn().mockRejectedValue(new Error("nope"));
    const updateJobPreview = jest.fn();
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    // Pressed immediately, well before the 600ms debounce fires — no pending preview request exists.
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(getVideoInfo).toHaveBeenCalledWith("https://youtu.be/abc"));
    expect(updateJobPreview).not.toHaveBeenCalled();
  });

  it("does not patch preview info when getVideoInfo/updateJobPreview are absent (native)", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalled());
  });

  it("uses the already-resolved preview instead of enqueueing without info when the preview matches", async () => {
    jest.useFakeTimers();
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "Matched", duration: 15, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    await waitFor(() => expect(screen.getByText("Matched")).toBeTruthy());

    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() =>
      expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ title: "Matched", durationSeconds: 15 }))
    );
  });
});

describe("handleConvert — batch queue (multi-line input)", () => {
  it("submits one job per line and clears the input", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/a\nhttps://youtu.be/b");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    expect(mockDownloader.enqueue).toHaveBeenNthCalledWith(1, expect.objectContaining({ url: "https://youtu.be/a" }));
    expect(mockDownloader.enqueue).toHaveBeenNthCalledWith(2, expect.objectContaining({ url: "https://youtu.be/b" }));
    expect(input.props.value).toBe("");
  });

  it("ignores blank lines within the pasted block", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/a\n\n  \nhttps://youtu.be/b");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
  });

  it("starts the videos first and then opens one playlist after the other", async () => {
    const getPlaylistInfo = jest.fn().mockImplementation(async (url: string) => makePlaylistInfo({ title: url.slice(-3) }));
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    await fireEvent.changeText(
      input,
      "https://youtube.com/playlist?list=PL1\nhttps://youtu.be/a?list=PL9\nhttps://youtube.com/playlist?list=PL2"
    );
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(await screen.findByText("PL1 (2)")).toBeTruthy();
    expect(mockDownloader.enqueue).toHaveBeenCalledTimes(1);
    expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ url: "https://youtu.be/a" }));

    // Cancelling moves on and leaves the link in the field, confirming takes it out.
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(await screen.findByText("PL2 (2)")).toBeTruthy();
    await fireEvent.press(screen.getByText("2 Audios herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(3));
    expect(input.props.value).toBe("https://youtube.com/playlist?list=PL1");
  });

  it("moves on when a playlist cannot be loaded, and says so", async () => {
    const getPlaylistInfo = jest.fn().mockRejectedValueOnce(new Error("Privat")).mockResolvedValueOnce(makePlaylistInfo());
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const lines = "https://youtube.com/playlist?list=PL1\nhttps://youtube.com/playlist?list=PL2";
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), lines);
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(await screen.findByText("My Playlist (2)")).toBeTruthy();
    expect(screen.getByText("Privat")).toBeTruthy();
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe(lines);
  });

  it("keeps exactly the lines that were not started in the field, in input order", async () => {
    mockDownloader = makeDownloader({
      enqueue: jest.fn().mockResolvedValueOnce("job-1").mockRejectedValueOnce(new Error("Server weg")),
      getPlaylistInfo: jest.fn().mockRejectedValue(new Error("Privat")),
    });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    await fireEvent.changeText(
      input,
      "https://youtube.com/playlist?list=PL1\nhttps://youtu.be/ok\nhttps://example.com/x\nhttps://youtu.be/fails"
    );
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() =>
      expect(input.props.value).toBe(
        "https://youtube.com/playlist?list=PL1\nhttps://example.com/x\nhttps://youtu.be/fails"
      )
    );
    expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2);
  });

  it("does not submit an unsupported line and says it is still in the field", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    await fireEvent.changeText(input, "https://youtu.be/a\nhttps://example.com/x");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() =>
      expect(screen.getByText("1 Link wird nicht unterstützt und steht noch im Feld.")).toBeTruthy()
    );
    expect(mockDownloader.enqueue).toHaveBeenCalledTimes(1);
    expect(input.props.value).toBe("https://example.com/x");
  });

  it("starts nothing and keeps the field when no line can be downloaded", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    await fireEvent.changeText(input, "https://example.com/x\n\nnot a link");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() =>
      expect(screen.getByText("2 Links werden nicht unterstützt und stehen noch im Feld.")).toBeTruthy()
    );
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
    expect(input.props.value).toBe("https://example.com/x\n\nnot a link");
  });

  it("leaves what the user typed during the run alone", async () => {
    let fail!: (err: Error) => void;
    mockDownloader = makeDownloader({
      enqueue: jest
        .fn()
        .mockResolvedValueOnce("job-1")
        .mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject))),
    });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    await fireEvent.changeText(input, "https://youtu.be/a\nhttps://youtu.be/b");
    // Not awaited: the press only settles once the pending request below does.
    fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    await fireEvent.changeText(input, "https://youtu.be/new");
    await act(async () => fail(new Error("Server weg")));
    expect(input.props.value).toBe("https://youtu.be/new");
  });

  it("finds the links in a line of text", async () => {
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "Schau mal: https://youtu.be/a, und youtube.com/watch?v=b!");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ url: "youtube.com/watch?v=b" }));
  });
});

describe("a link to a video inside a playlist", () => {
  const LINK = "https://www.youtube.com/watch?v=abc&list=PL1&index=3";

  it("asks which one is meant and takes the video alone", async () => {
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "Ein Lied", duration: 60, thumbnail: null, uploader: null });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), LINK);
    expect(screen.getByText("YouTube · Video aus einer Playlist")).toBeTruthy();
    expect(await screen.findByText("Ein Lied")).toBeTruthy();
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(screen.getAllByText("Ein Lied")).toHaveLength(2);
    await fireEvent.press(screen.getByText("Nur dieses Video"));
    await waitFor(() =>
      expect(mockDownloader.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ url: "https://www.youtube.com/watch?v=abc", title: "Ein Lied" })
      )
    );
  });

  it("opens the picker for the whole playlist, or does nothing when closed", async () => {
    mockDownloader = makeDownloader({ getPlaylistInfo: jest.fn().mockResolvedValue(makePlaylistInfo()) });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), LINK);
    await fireEvent.press(screen.getByText("Herunterladen"));
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Ganze Playlist")).toBeNull());
    expect(mockDownloader.getPlaylistInfo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Herunterladen"));
    await fireEvent.press(screen.getByText("Ganze Playlist"));
    expect(await screen.findByText("My Playlist (2)")).toBeTruthy();
    expect(mockDownloader.getPlaylistInfo).toHaveBeenCalledWith(LINK, 1);
  });
});

describe("the quality of a playlist", () => {
  it("is the chosen one, even if the previewed video of it does not go that high", async () => {
    await AsyncStorage.setItem("contentdownloader.formatPreference", JSON.stringify({ format: "video", qualities: { audio: "320", video: "1080" } }));
    const formats = [{ vcodec: "avc1", acodec: "none", width: 854, height: 480, filesize: 1048576 }];
    const getVideoInfo = jest.fn().mockResolvedValue({ title: "Small", duration: 60, thumbnail: null, uploader: null, formats });
    mockDownloader = makeDownloader({ getVideoInfo, updateJobPreview: jest.fn(), getPlaylistInfo: jest.fn().mockResolvedValue(makePlaylistInfo()) });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://www.youtube.com/watch?v=abc&list=PL1");
    expect(await screen.findByText("Small")).toBeTruthy();
    await fireEvent.press(screen.getByText("Herunterladen"));
    await fireEvent.press(screen.getByText("Ganze Playlist"));
    await fireEvent.press(await screen.findByText("2 Videos herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ quality: "1080" }));
    await AsyncStorage.clear();
  });
});

describe("a link that was downloaded before", () => {
  const entry = { url: "https://youtube.com/watch?v=old", format: "audio", quality: "320", title: null, thumbnail: null, result: null, createdAt: 0, completedAt: Date.UTC(2026, 4, 3, 12) };

  it.each([
    [{ ext: "opus" }, "OPUS"],
    [{ ext: null }, "MP3"],
    [{ ext: null, format: "video" }, "MP4"],
  ])("names date and format, but can still be started (%s)", async (overrides, format) => {
    await AsyncStorage.setItem("contentdownloader.downloadHistory", JSON.stringify([{ id: "1", ...entry, ...overrides }]));
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtu.be/old");
    expect(await screen.findByText(`Schon einmal geladen: 3.5.2026 als ${format}`)).toBeTruthy();
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalled());
  });
});

describe("handleConvert — playlist", () => {
  it("loads playlist info and opens the picker", async () => {
    const getPlaylistInfo = jest.fn().mockResolvedValue(makePlaylistInfo());
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByText("Video 1")).toBeTruthy());
    expect(getPlaylistInfo).toHaveBeenCalledWith("https://youtube.com/playlist?list=PL1", 1);
  });

  it("shows the playlist error message and closes the loading state on failure", async () => {
    const getPlaylistInfo = jest.fn().mockRejectedValue(new Error("Playlist kaputt"));
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByText("Playlist kaputt")).toBeTruthy());
    expect(screen.getByText("Herunterladen")).toBeTruthy();
  });

  it("shows a generic playlist error message for a non-Error rejection", async () => {
    const getPlaylistInfo = jest.fn().mockRejectedValue("boom");
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByText("Playlist konnte nicht geladen werden.")).toBeTruthy());
  });

  it("marks an empty playlist page as having no more pages", async () => {
    const getPlaylistInfo = jest.fn().mockResolvedValue(makePlaylistInfo({ entries: [], totalCount: 0 }));
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByTestId("playlist-entry-list")).toBeTruthy());

    await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    expect(getPlaylistInfo).toHaveBeenCalledTimes(1);
  });

  it("ignores Herunterladen presses while a playlist is already loading", async () => {
    let resolvePlaylist!: (info: PlaylistInfo) => void;
    const getPlaylistInfo = jest.fn(
      () =>
        new Promise<PlaylistInfo>((resolve) => {
          resolvePlaylist = resolve;
        })
    );
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    // Not awaited: handleConvert is async and won't settle until getPlaylistInfo resolves below,
    // so awaiting this press would block on that still-pending promise.
    fireEvent.press(screen.getByText("Herunterladen"));
    await screen.findByText("Lädt Playlist…");
    // The "Herunterladen" button is disabled while loading, but the TextInput's onSubmitEditing
    // calls handleConvert directly, unguarded by that disabled prop — exercise that path.
    await fireEvent(input, "submitEditing");
    await act(async () => {
      resolvePlaylist(makePlaylistInfo());
      await Promise.resolve();
    });
    expect(getPlaylistInfo).toHaveBeenCalledTimes(1);
  });
});

describe("playlist picker interactions", () => {
  async function openPicker(getPlaylistInfo = jest.fn().mockResolvedValue(makePlaylistInfo())) {
    mockDownloader = makeDownloader({ getPlaylistInfo });
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(screen.getByText("Video 1")).toBeTruthy());
    return getPlaylistInfo;
  }

  it("toggles a single entry off and on", async () => {
    await openPicker();
    expect(screen.getByText("2 Audios herunterladen")).toBeTruthy();
    await fireEvent.press(screen.getByText("Video 1"));
    expect(screen.getByText("1 Audio herunterladen")).toBeTruthy();
    await fireEvent.press(screen.getByText("Video 1"));
    expect(screen.getByText("2 Audios herunterladen")).toBeTruthy();
  });

  it("selects and deselects all entries", async () => {
    await openPicker();
    await fireEvent.press(screen.getByText("Alle abwählen"));
    expect(screen.getByText("Nichts ausgewählt")).toBeTruthy();
    expect(screen.getByText("Alle auswählen")).toBeTruthy();
    await fireEvent.press(screen.getByText("Alle auswählen"));
    expect(screen.getByText("2 Audios herunterladen")).toBeTruthy();
  });

  it("shows 'Alle abwählen' right after opening even when two entries share a duplicate id", async () => {
    // A video can legitimately appear twice in the same YouTube playlist (re-added), so
    // PlaylistEntry.id (the raw video id) isn't guaranteed unique across entries.
    const getPlaylistInfo = jest.fn().mockResolvedValue(
      makePlaylistInfo({
        entries: [
          { id: "dup", url: "https://youtube.com/watch?v=dup", title: "Video 1", thumbnail: null, duration: 60 },
          { id: "dup", url: "https://youtube.com/watch?v=dup", title: "Video 2", thumbnail: null, duration: 60 },
        ],
        totalCount: 2,
      })
    );
    await openPicker(getPlaylistInfo);
    expect(screen.getByText("Alle abwählen")).toBeTruthy();
  });

  it("loads more entries on end-reached and keeps them pre-selected", async () => {
    const getPlaylistInfo = jest
      .fn()
      .mockResolvedValueOnce(makePlaylistInfo({ totalCount: null }))
      .mockResolvedValueOnce(
        makePlaylistInfo({
          entries: [{ id: "e3", url: "https://youtube.com/watch?v=e3", title: "Video 3", thumbnail: null, duration: 30 }],
          totalCount: null,
        })
      );
    await openPicker(getPlaylistInfo);
    await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    await waitFor(() => expect(screen.getByText("Video 3")).toBeTruthy());
    expect(screen.getByText("3 Audios herunterladen")).toBeTruthy();
    expect(getPlaylistInfo).toHaveBeenLastCalledWith("https://youtube.com/playlist?list=PL1", 3);
  });

  it("stops paging once totalCount is reached without calling getPlaylistInfo again", async () => {
    const getPlaylistInfo = jest.fn().mockResolvedValue(makePlaylistInfo({ totalCount: 2 }));
    await openPicker(getPlaylistInfo);
    await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getPlaylistInfo).toHaveBeenCalledTimes(1);
  });

  it("stops paging once a loaded page comes back empty (noMorePages)", async () => {
    const getPlaylistInfo = jest
      .fn()
      .mockResolvedValueOnce(makePlaylistInfo({ totalCount: null }))
      .mockResolvedValueOnce(makePlaylistInfo({ entries: [], totalCount: null }));
    await openPicker(getPlaylistInfo);
    await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    await waitFor(() => expect(getPlaylistInfo).toHaveBeenCalledTimes(2));

    await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getPlaylistInfo).toHaveBeenCalledTimes(2);
  });

  describe("with more entries than have loaded", () => {
    const entry = (id: string, title: string) => ({ id, url: `https://youtube.com/watch?v=${id}`, title, thumbnail: null, duration: 30 });
    const page = (entries: PlaylistInfo["entries"], totalCount = 4) => makePlaylistInfo({ entries, totalCount });
    const firstPage = () => page([entry("e1", "Video 1"), entry("e2", "Video 2")]);
    const enqueuedIds = () => mockDownloader.enqueue.mock.calls.map(([request]: [{ url: string }]) => request.url.split("=")[1]);

    it("loads the rest before it starts all of them", async () => {
      const getPlaylistInfo = jest
        .fn()
        .mockResolvedValueOnce(firstPage())
        .mockResolvedValueOnce(page([entry("e3", "Video 3")]))
        .mockResolvedValueOnce(page([entry("e4", "Video 4")]));
      await openPicker(getPlaylistInfo);
      await fireEvent.press(screen.getByText("4 Audios herunterladen"));
      await waitFor(() => expect(enqueuedIds()).toEqual(["e1", "e2", "e3", "e4"]));
      expect(getPlaylistInfo.mock.calls.map(([, start]) => start)).toEqual([1, 3, 4]);
    });

    it("leaves the rest out once everything was deselected", async () => {
      const getPlaylistInfo = jest.fn().mockResolvedValueOnce(firstPage()).mockResolvedValueOnce(page([entry("e3", "Video 3")]));
      await openPicker(getPlaylistInfo);
      await fireEvent.press(screen.getByText("Alle abwählen"));
      await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
      await screen.findByText("Video 3");
      await fireEvent.press(screen.getByText("Video 2"));
      await fireEvent.press(screen.getByText("1 Audio herunterladen"));
      await waitFor(() => expect(enqueuedIds()).toEqual(["e2"]));
      expect(getPlaylistInfo).toHaveBeenCalledTimes(2);
    });

    it("starts nothing if a page fails, and goes on after another try", async () => {
      const getPlaylistInfo = jest
        .fn()
        .mockResolvedValueOnce(firstPage())
        .mockRejectedValueOnce(new Error("boom"))
        .mockResolvedValueOnce(page([entry("e3", "Video 3"), entry("e4", "Video 4")]));
      await openPicker(getPlaylistInfo);
      await fireEvent.press(screen.getByText("4 Audios herunterladen"));
      await screen.findByText("Der Rest der Playlist lädt gerade nicht.");
      expect(mockDownloader.enqueue).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByText("Erneut laden"));
      await screen.findByText("Video 4");
      await fireEvent.press(screen.getByText("4 Audios herunterladen"));
      await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(4));
    });

    it("drops a run whose picker was closed for another playlist", async () => {
      let resolveOld!: (info: PlaylistInfo) => void;
      const getPlaylistInfo = jest
        .fn()
        .mockResolvedValueOnce(firstPage())
        .mockReturnValueOnce(new Promise<PlaylistInfo>((resolve) => (resolveOld = resolve)))
        .mockResolvedValueOnce(page([entry("n1", "Neu 1")], 2))
        .mockResolvedValueOnce(page([entry("n2", "Neu 2")], 2));
      await openPicker(getPlaylistInfo);
      await fireEvent.press(screen.getByText("4 Audios herunterladen"));
      await waitFor(() => expect(getPlaylistInfo).toHaveBeenCalledTimes(2));
      await fireEvent.press(screen.getByLabelText("Schließen"));
      await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtube.com/playlist?list=PL2");
      await fireEvent.press(screen.getByText("Herunterladen"));
      await screen.findByText("Neu 1");
      await fireEvent.press(screen.getByText("2 Audios herunterladen"));
      await act(async () => resolveOld(page([entry("e3", "Video 3")])));
      await waitFor(() => expect(enqueuedIds()).toEqual(["n1", "n2"]));
    });

    it("forgets a failure that arrives for a playlist closed meanwhile", async () => {
      let rejectOld!: (error: Error) => void;
      const getPlaylistInfo = jest
        .fn()
        .mockResolvedValueOnce(firstPage())
        .mockReturnValueOnce(new Promise<PlaylistInfo>((_resolve, reject) => (rejectOld = reject)))
        .mockResolvedValueOnce(page([entry("n1", "Neu 1")], 1));
      await openPicker(getPlaylistInfo);
      await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
      await waitFor(() => expect(getPlaylistInfo).toHaveBeenCalledTimes(2));
      await fireEvent.press(screen.getByLabelText("Schließen"));
      await fireEvent.press(screen.getByText("Herunterladen"));
      await screen.findByText("Neu 1");
      await act(async () => rejectOld(new Error("boom")));
      expect(screen.queryByText("Der Rest der Playlist lädt gerade nicht.")).toBeNull();
    });
  });

  it("keeps already-loaded entries when loading more fails", async () => {
    const getPlaylistInfo = jest
      .fn()
      .mockResolvedValueOnce(makePlaylistInfo({ totalCount: null }))
      .mockRejectedValueOnce(new Error("boom"));
    await openPicker(getPlaylistInfo);
    await fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    await waitFor(() => expect(getPlaylistInfo).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Video 1")).toBeTruthy();
  });

  it("ignores a loadMore page that arrives after the user already cancelled the picker", async () => {
    let resolveMore!: (info: PlaylistInfo) => void;
    const getPlaylistInfo = jest
      .fn()
      .mockResolvedValueOnce(makePlaylistInfo({ totalCount: null }))
      .mockReturnValueOnce(
        new Promise<PlaylistInfo>((resolve) => {
          resolveMore = resolve;
        })
      );
    await openPicker(getPlaylistInfo);
    // Not awaited: loadMorePlaylistEntries is async and won't settle until getPlaylistInfo's
    // second call resolves below, so awaiting this would block on that still-pending promise.
    fireEvent(screen.getByTestId("playlist-entry-list"), "endReached");
    await waitFor(() => expect(getPlaylistInfo).toHaveBeenCalledTimes(2));
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(screen.queryByText("Video 1")).toBeNull();

    await act(async () => {
      resolveMore(
        makePlaylistInfo({
          entries: [{ id: "e3", url: "https://youtube.com/watch?v=e3", title: "Video 3", thumbnail: null, duration: 30 }],
          totalCount: null,
        })
      );
      await Promise.resolve();
    });
    expect(screen.queryByText("Video 3")).toBeNull();
  });

  it("confirms the playlist download, submitting each selected entry with a shared group", async () => {
    await openPicker();
    await fireEvent.press(screen.getByText("2 Audios herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    expect(mockDownloader.enqueue).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ url: "https://youtube.com/watch?v=e1", title: "Video 1", groupTitle: "My Playlist", playlistPosition: "01" })
    );
    const [firstCall, secondCall] = mockDownloader.enqueue.mock.calls;
    expect(firstCall[0].groupId).toBe(secondCall[0].groupId);
    expect(screen.queryByText("Video 1")).toBeNull();
  });

  it("keeps the error of a failed entry visible while later entries succeed", async () => {
    await openPicker();
    mockDownloader.enqueue.mockRejectedValueOnce(new Error("Eintrag kaputt"));
    await fireEvent.press(screen.getByText("2 Audios herunterladen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Eintrag kaputt")).toBeTruthy();
  });

  it("closes the picker on cancel without submitting anything", async () => {
    await openPicker();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    expect(screen.queryByText("Video 1")).toBeNull();
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });
});

describe("handleShare", () => {
  function finishedJob(overrides: Partial<JobState> = {}) {
    return makeJob({ phase: "done", result: "/cache/song.mp3", ext: "mp3", ...overrides });
  }

  it("does nothing when the job has no result", async () => {
    mockDownloader = makeDownloader({ getDebugLogFileUri: jest.fn(), saveToDownloads: jest.fn() });
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob({ id: "j1", result: null, phase: "downloading" })]);
    expect(screen.queryByText("Teilen")).toBeNull();
  });

  it("does nothing when pressed on a done job that has no result yet", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob({ result: null })]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    expect(Sharing.isAvailableAsync).not.toHaveBeenCalled();
  });

  it("uses the edited filename as the native share dialogTitle when the title field was changed", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);
    await fireEvent.changeText(screen.getByLabelText("Dateiname"), "Renamed Song");
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ dialogTitle: "Renamed Song" }))
    );
  });

  it("falls back to 'download' as the dialog title when the job has no title", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob({ title: null })]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ dialogTitle: "download" }))
    );
  });

  it("sets window.location.href on web instead of using native sharing", async () => {
    Platform.OS = "web";
    (globalThis as { window?: { location?: { href?: string } } }).window = { location: { href: "" } };
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    expect((globalThis as { window: { location: { href: string } } }).window.location.href).toBe(
      "/cache/song.mp3?name=My%20Song"
    );
    expect(Sharing.isAvailableAsync).not.toHaveBeenCalled();
  });

  it("falls back to 'download' as the query name on web when the job has no title and no override", async () => {
    Platform.OS = "web";
    (globalThis as { window?: { location?: { href?: string } } }).window = { location: { href: "" } };
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob({ title: null })]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    expect((globalThis as { window: { location: { href: string } } }).window.location.href).toBe(
      "/cache/song.mp3?name=download"
    );
  });

  it("uses the edited filename in the web download URL when the title field was changed", async () => {
    Platform.OS = "web";
    (globalThis as { window?: { location?: { href?: string } } }).window = { location: { href: "" } };
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);
    await fireEvent.changeText(screen.getByLabelText("Dateiname"), "Renamed Song");
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    expect((globalThis as { window: { location: { href: string } } }).window.location.href).toBe(
      "/cache/song.mp3?name=Renamed%20Song"
    );
  });

  function onWeb(checkResult: jest.Mock): { href: string } {
    Platform.OS = "web";
    const location = { href: "" };
    (globalThis as { window?: { location?: { href?: string } } }).window = { location };
    mockDownloader = makeDownloader({ checkResult });
    return location;
  }

  it("asks the downloader whether the file is still there before navigating to it", async () => {
    const checkResult = jest.fn().mockResolvedValue(true);
    const location = onWeb(checkResult);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);

    await fireEvent.press(screen.getByText("MP3 herunterladen"));

    await waitFor(() => expect(location.href).toBe("/cache/song.mp3?name=My%20Song"));
    expect(checkResult).toHaveBeenCalledWith(expect.objectContaining({ result: "/cache/song.mp3" }));
  });

  it("stays in the app when the file is gone", async () => {
    const location = onWeb(jest.fn().mockResolvedValue(false));
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);

    await fireEvent.press(screen.getByText("MP3 herunterladen"));

    await waitFor(() => expect(screen.getByText("MP3 herunterladen")).toBeTruthy());
    expect(location.href).toBe("");
  });

  it("shows why the file could not be checked, without navigating", async () => {
    const location = onWeb(jest.fn().mockRejectedValue(new Error("Server weg")));
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);

    await fireEvent.press(screen.getByText("MP3 herunterladen"));

    await waitFor(() => expect(screen.getByText("Server weg")).toBeTruthy());
    expect(location.href).toBe("");
  });

  it("shows why sharing failed", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockRejectedValue(new Error("Call failed\n→ Caused by: no such file"));
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);

    await fireEvent.press(screen.getByText("MP3 herunterladen"));

    expect(await screen.findByText("no such file")).toBeTruthy();
  });

  it("shares a file:// prefixed path unchanged when sharing is available", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob({ result: "file:///cache/song.mp3" })]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///cache/song.mp3", expect.objectContaining({ mimeType: "audio/mpeg" }));
  });

  it("prefixes a bare path with file:// before sharing an mp4", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob({ result: "/cache/clip.mp4", ext: "mp4" })]);
    await fireEvent.press(screen.getByText("MP4 herunterladen"));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///cache/clip.mp4", expect.objectContaining({ mimeType: "video/mp4" }))
    );
  });

  it("does not call shareAsync when sharing is unavailable", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    await waitFor(() => expect(Sharing.isAvailableAsync).toHaveBeenCalled());
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  it("resets the sharing indicator after sharing finishes", async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await mockDownloader.push([finishedJob()]);
    await fireEvent.press(screen.getByText("MP3 herunterladen"));
    await waitFor(() => expect(screen.queryByText("…")).toBeNull());
  });
});

describe("job save (native onSave wiring)", () => {
  it("wires saveToDownloads into the JobCard when present", async () => {
    const saveToDownloads = jest.fn().mockResolvedValue(undefined);
    mockDownloader = makeDownloader({ saveToDownloads });
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ phase: "done", result: "/cache/song.mp3", ext: "mp3" })]);
    await fireEvent.press(screen.getByText("MP3 speichern"));
    await waitFor(() => expect(saveToDownloads).toHaveBeenCalledWith(expect.anything(), undefined));
  });

  it("passes the edited filename through to saveToDownloads when the title field was changed", async () => {
    const saveToDownloads = jest.fn().mockResolvedValue(undefined);
    mockDownloader = makeDownloader({ saveToDownloads });
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ phase: "done", result: "/cache/song.mp3", ext: "mp3" })]);
    await fireEvent.changeText(screen.getByLabelText("Dateiname"), "Renamed Song");
    await fireEvent.press(screen.getByText("MP3 speichern"));
    await waitFor(() => expect(saveToDownloads).toHaveBeenCalledWith(expect.anything(), "Renamed Song"));
  });
});

describe("job list rendering", () => {
  it("shows nothing job-related when there are no jobs", async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText("Fertige entfernen")).toBeNull();
  });

  it("renders ungrouped jobs without a group header", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a" })]);
    expect(screen.queryByText(/fertig/)).toBeNull();
    expect(screen.getByText("My Song")).toBeTruthy();
  });

  it("shows 'Fertige entfernen' only when a finished job exists, and only hides the jobs at first", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "downloading" })]);
    expect(screen.queryByText("Fertige entfernen")).toBeNull();

    await mockDownloader.push([makeJob({ id: "a", phase: "cancelled" })]);
    await fireEvent.press(screen.getByText("Fertige entfernen"));
    expect(screen.queryByText("My Song")).toBeNull();
    expect(screen.getByText("1 Eintrag entfernt")).toBeTruthy();
    expect(mockDownloader.removeJob).not.toHaveBeenCalled();
  });

  it("brings back everything from several removals in a row with one undo", async () => {
    await render(<HomeScreen />);
    const first = makeJob({ id: "a", phase: "cancelled", title: "First" });
    await mockDownloader.push([first, makeJob({ id: "b", title: "Second" })]);
    await fireEvent.press(screen.getByText("Fertige entfernen"));
    await mockDownloader.push([first, makeJob({ id: "b", title: "Second", phase: "cancelled" })]);
    await fireEvent.press(screen.getByText("Fertige entfernen"));
    expect(screen.getByText("2 Einträge entfernt")).toBeTruthy();

    await fireEvent.press(screen.getByText("Rückgängig"));
    expect(screen.getByText("First")).toBeTruthy();
    expect(screen.getByText("Second")).toBeTruthy();
    expect(screen.queryByText("2 Einträge entfernt")).toBeNull();
  });

  it("removes cleared jobs for good once the next download has started, not when it fails", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "cancelled" })]);
    await fireEvent.press(screen.getByText("Fertige entfernen"));

    mockDownloader.enqueue.mockRejectedValueOnce(new Error("nope"));
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtube.com/watch?v=y");
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(screen.getByText("1 Eintrag entfernt")).toBeTruthy();
    expect(mockDownloader.removeJob).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Herunterladen"));
    await waitFor(() => expect(mockDownloader.removeJob).toHaveBeenCalledWith("a"));
    expect(screen.queryByText("1 Eintrag entfernt")).toBeNull();
  });

  it("wires onCancel and onRetry to the downloader", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "downloading" })]);
    await fireEvent.press(screen.getByLabelText("Abbrechen: My Song"));
    expect(mockDownloader.cancel).toHaveBeenCalledWith("a");

    await mockDownloader.push([makeJob({ id: "a", phase: "error" })]);
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    await waitFor(() =>
      expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ url: "https://youtube.com/watch?v=x" }))
    );
  });
});

describe("retry", () => {
  const failedJob = () => makeJob({ id: "a", phase: "error" });

  it("removes the old card only after the new job was accepted", async () => {
    let accept!: (id: string) => void;
    mockDownloader = makeDownloader({ enqueue: jest.fn(() => new Promise<string>((resolve) => (accept = resolve))) });
    await render(<HomeScreen />);
    await mockDownloader.push([failedJob()]);

    // Not awaited: the press only settles once the pending request below does.
    fireEvent.press(screen.getByText("Erneut versuchen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalled());
    expect(mockDownloader.removeJob).not.toHaveBeenCalled();
    // A second press while the first is still in flight must not queue the download twice.
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    expect(mockDownloader.enqueue).toHaveBeenCalledTimes(1);

    await act(async () => accept("job-2"));
    expect(mockDownloader.removeJob).toHaveBeenCalledWith("a");
  });

  it("goes into the folder of before, whatever preset is in use by now", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "error", subfolder: "Auto" })]);
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ subfolder: "Auto" }));
  });

  it("has a live stream looked up again, as it may be over", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "error", title: "Live", uploader: "Band", isLive: true })]);
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    const [[request]] = mockDownloader.enqueue.mock.calls;
    expect(request).toMatchObject({ title: "Live" });
    expect(request.uploader).toBeUndefined();
    expect(request.isLive).toBeUndefined();
  });

  it("keeps the card and shows why when the server is unreachable, and can be tried again", async () => {
    mockDownloader = makeDownloader({ enqueue: jest.fn().mockRejectedValue(new Error("Server weg")) });
    await render(<HomeScreen />);
    await mockDownloader.push([failedJob()]);

    await fireEvent.press(screen.getByText("Erneut versuchen"));
    await waitFor(() => expect(screen.getByText("Server weg")).toBeTruthy());
    await fireEvent.press(screen.getByText("Erneut versuchen"));

    expect(mockDownloader.removeJob).not.toHaveBeenCalled();
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
  });
});

describe("a playlist as one entry", () => {
  const entry = (id: string, phase: JobState["phase"], overrides: Partial<JobState> = {}) =>
    makeJob({ id, phase, title: `Song ${id}`, groupId: "g1", groupTitle: "My Playlist", ...overrides });
  const header = () => screen.getByLabelText(/^(My Playlist|Playlist), /);

  it("says how far it is, and opens to show the single downloads", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([entry("a", "done"), makeJob({ id: "x", title: "Other" }), entry("b", "queued", { progress: null })]);
    expect(header().props.accessibilityLabel).toBe("My Playlist, 1 von 2 fertig");
    expect(header().props.accessibilityHint).toBe("Zeigt die einzelnen Downloads");
    expect(screen.queryByText("Song b")).toBeNull();
    expect(screen.getByText("Other")).toBeTruthy();
    expect(screen.getByLabelText("My Playlist")).toHaveProp("aria-valuenow", 50);

    await fireEvent.press(header());
    expect(screen.getByText("Song b")).toBeTruthy();
    expect(header().props.accessibilityHint).toBe("Blendet die einzelnen Downloads aus");
    await fireEvent.press(header());
    expect(header().props.accessibilityHint).toBe("Zeigt die einzelnen Downloads");
  });

  it("does not need a title", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([entry("a", "downloading", { groupTitle: null })]);
    expect(header().props.accessibilityLabel).toBe("Playlist, 0 von 1 fertig");
  });

  it("cancels what is still running, and can be dismissed once it has ended", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([entry("a", "done"), entry("b", "downloading")]);
    await fireEvent.press(screen.getByLabelText("Abbrechen: My Playlist"));
    expect(screen.getByText("1 Download abgebrochen")).toBeTruthy();
    expect(header().props.accessibilityLabel).toBe("My Playlist, 1 von 1 fertig");

    await fireEvent.press(screen.getByLabelText("Aus der Liste entfernen: My Playlist"));
    expect(screen.getByText("1 Eintrag entfernt")).toBeTruthy();
    expect(screen.queryByLabelText(/^My Playlist, /)).toBeNull();
    expect(screen.getByText("Noch keine Downloads")).toBeTruthy();
  });

  it("saves all that is not saved yet, and tries the failed ones again", async () => {
    let finish!: () => void;
    mockDownloader = makeDownloader({ saveToDownloads: jest.fn(), saveAll: jest.fn(() => new Promise<void>((resolve) => (finish = resolve))) });
    await render(<HomeScreen />);
    const saved = { savedTo: { folder: null } };
    await mockDownloader.push([entry("a", "done", { saveErrorKey: "errors.unknown" }), entry("b", "done"), entry("c", "done", saved), entry("d", "error")]);
    expect(header().props.accessibilityLabel).toBe("My Playlist, 3 von 4 fertig, 1 fehlgeschlagen, 1 nicht gespeichert");
    await fireEvent.press(screen.getByLabelText("Alle 2 speichern: My Playlist"));
    expect(mockDownloader.saveAll).toHaveBeenCalledWith([expect.objectContaining({ id: "a" }), expect.objectContaining({ id: "b" })]);
    await act(async () => finish());

    await fireEvent.press(screen.getByLabelText("1 wiederholen: My Playlist"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(1));

    await mockDownloader.push([entry("a", "done", saved), entry("b", "done", saved)]);
    expect(header().props.accessibilityLabel).toBe("My Playlist, 2 von 2 fertig, gespeichert");
  });

  it("hands several files out as one ZIP in a browser", async () => {
    const saveAsZip = jest.fn().mockRejectedValue(new Error("Datei weg"));
    mockDownloader = makeDownloader({ saveAsZip });
    await render(<HomeScreen />);
    await mockDownloader.push([entry("a", "done")]);
    expect(screen.queryByText("Als ZIP")).toBeNull();
    await mockDownloader.push([entry("a", "done"), entry("b", "done")]);
    await fireEvent.press(screen.getByLabelText("Als ZIP: My Playlist"));
    expect(saveAsZip).toHaveBeenCalledWith([expect.objectContaining({ id: "a" }), expect.objectContaining({ id: "b" })], "My Playlist");
    expect(await screen.findByText(/Datei weg/)).toBeTruthy();
  });

  it("downloads from the server in a browser", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([entry("a", "done")]);
    expect(screen.getByLabelText("1 Datei herunterladen: My Playlist")).toBeTruthy();
  });

  it("can be swiped away", async () => {
    const callbacks: PanResponderCallbacks[] = [];
    const create = PanResponder.create;
    const spy = jest.spyOn(PanResponder, "create").mockImplementation((given) => create((callbacks[callbacks.length] = given)));
    await render(<HomeScreen />);
    await mockDownloader.push([entry("a", "done"), makeJob({ id: "x", title: "Other", phase: "done" })]);
    for (const { onPanResponderRelease } of callbacks) {
      await act(async () => {
        onPanResponderRelease!({} as never, { dx: 5000, vx: 0 } as never);
        await new Promise((resolve) => setTimeout(resolve, 600));
      });
    }
    expect(screen.getByText("2 Einträge entfernt")).toBeTruthy();
    spy.mockRestore();
  });
});

describe("a finished download", () => {
  async function pressInMenu(action: string) {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "done", result: "/a.mp3", ext: "mp3" })]);
    await fireEvent.press(screen.getByLabelText("Mehr: My Song"));
    await fireEvent.press(screen.getByText(action));
  }

  it("can be listened to, and says why if not", async () => {
    mockDownloader = makeDownloader({ openFile: jest.fn().mockRejectedValue(new Error("Keine App")) });
    await pressInMenu("Anhören");
    expect(mockDownloader.openFile).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
    expect(await screen.findByText("Keine App")).toBeTruthy();
  });

  it("can be taken off the list", async () => {
    await pressInMenu("Aus der Liste entfernen");
    expect(screen.getByText("1 Eintrag entfernt")).toBeTruthy();
  });
});

describe("a link in the clipboard", () => {
  it("is offered, and pasted on a tap", async () => {
    jest.mocked(Clipboard.getStringAsync).mockResolvedValue("https://youtu.be/copied");
    mockDownloader = makeDownloader({ getLinkCopiedAt: jest.fn().mockResolvedValue(Date.now()) });
    await render(<HomeScreen />);
    expect(await screen.findByText("Du hast einen Link kopiert.")).toBeTruthy();
    await fireEvent.press(screen.getAllByText("Einfügen").at(-1)!);
    expect(await screen.findByDisplayValue("https://youtu.be/copied")).toBeTruthy();
    expect(screen.queryByText("Du hast einen Link kopiert.")).toBeNull();
  });
});

describe("actions for the whole list", () => {
  const running = [makeJob({ id: "a" }), makeJob({ id: "b", phase: "paused" }), makeJob({ id: "c", phase: "done" })];
  let onAppState: (state: string) => void;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      onAppState = listener as typeof onAppState;
      return { remove: jest.fn() } as never;
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.mocked(AppState.addEventListener).mockRestore();
  });

  async function cancelAll() {
    await render(<HomeScreen />);
    await mockDownloader.push(running);
    await fireEvent.press(screen.getByText("Alle abbrechen"));
    expect(screen.getByText("2 Downloads abgebrochen")).toBeTruthy();
  }

  it("offers them only when several downloads are concerned", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a" }), makeJob({ id: "b", phase: "error" })]);
    expect(screen.queryByText("Alle abbrechen")).toBeNull();
    expect(screen.queryByText("Fehlgeschlagene wiederholen")).toBeNull();
  });

  it("cancels all only when the time to undo it is over", async () => {
    await cancelAll();
    expect(mockDownloader.cancel).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(8000));

    expect(mockDownloader.cancel.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("cancels nothing after undoing it", async () => {
    await cancelAll();
    await fireEvent.press(screen.getByText("Rückgängig"));
    await act(() => jest.advanceTimersByTime(8000));
    expect(mockDownloader.cancel).not.toHaveBeenCalled();
  });

  it("keeps a download that finishes in the meantime", async () => {
    await cancelAll();
    await mockDownloader.push([makeJob({ id: "a", phase: "done" }), running[1], running[2]]);
    expect(screen.getByText("1 Download abgebrochen")).toBeTruthy();
    await act(() => jest.advanceTimersByTime(8000));
    expect(mockDownloader.cancel.mock.calls).toEqual([["b"]]);
  });

  it("does not wait any longer once the app goes to the background", async () => {
    await cancelAll();
    await act(() => onAppState("active"));
    expect(mockDownloader.cancel).not.toHaveBeenCalled();
    await act(() => onAppState("background"));
    expect(mockDownloader.cancel).toHaveBeenCalledTimes(2);
  });

  it("removes cleared downloads for good when the app is left", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push(running);
    await fireEvent.press(screen.getByText("Fertige entfernen"));
    await act(() => onAppState("active"));
    expect(mockDownloader.removeJob).not.toHaveBeenCalled();
    await act(() => onAppState("background"));
    expect(mockDownloader.removeJob.mock.calls).toEqual([["c"]]);
  });

  it("says that a download waits for yt-dlp", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ phase: "queued" })], { phase: "updating", message: "setup.updating" });
    expect(screen.getByText("Wartet, bis yt-dlp bereit ist")).toBeTruthy();
  });

  it("switches the history off in plain sight", async () => {
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole("switch", { name: "Nicht in den Verlauf" }));
    expect(screen.getByRole("switch", { name: "Nicht in den Verlauf" })).toBeChecked();
    expect(screen.getByText(/bleiben aus dem Verlauf/)).toBeTruthy();
  });

  it("starts each failed download once more", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "error", url: "https://youtu.be/a" }), makeJob({ id: "b", phase: "error", url: "https://youtu.be/b" })]);
    await fireEvent.press(screen.getByText("Fehlgeschlagene wiederholen"));
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(mockDownloader.enqueue.mock.calls.map(([request]) => request.url)).toEqual(["https://youtu.be/a", "https://youtu.be/b"]);
    expect(mockDownloader.removeJob.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("starts a split download only once more, however many of its tracks are gone", async () => {
    await render(<HomeScreen />);
    const track = (id: string) => makeJob({ id, phase: "error", title: id, groupId: "g", groupTitle: "Mix", splitChapters: true });
    await mockDownloader.push([track("a"), track("b")]);
    await fireEvent.press(screen.getByText("Fehlgeschlagene wiederholen"));
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(mockDownloader.enqueue).toHaveBeenCalledTimes(1);
    expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ title: "Mix", groupId: null, splitChapters: true }));
    expect(mockDownloader.removeJob.mock.calls).toEqual([["a"], ["b"]]);
  });
});

describe("pausing and order", () => {
  it("passes the buttons on and shows what went wrong", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([
      makeJob({ id: "a" }),
      makeJob({ id: "b", phase: "paused" }),
      makeJob({ id: "c", phase: "queued" }),
      makeJob({ id: "d", phase: "queued" }),
      makeJob({ id: "e", phase: "waiting_for_wifi" }),
    ]);
    await fireEvent.press(screen.getByLabelText(/^Über mobile Daten laden/));
    expect(mockDownloader.allowMobileData).toHaveBeenCalledWith("e");
    await fireEvent.press(screen.getByLabelText(/^Anhalten/));
    expect(mockDownloader.pause).toHaveBeenCalledWith("a");
    await fireEvent.press(screen.getByLabelText(/^Als Nächstes laden/));
    expect(mockDownloader.moveToFront).toHaveBeenCalledWith("d");
    mockDownloader.resume.mockRejectedValueOnce(new Error("Server weg"));
    await fireEvent.press(screen.getByLabelText(/^Fortsetzen/));
    expect(await screen.findByText("Server weg")).toBeTruthy();
  });
});

describe("setup phase messages", () => {
  it("asks for the code on a new device in the home network", async () => {
    mockDownloader = makeDownloader({ getServerAccess: jest.fn().mockResolvedValue("pairingRequired"), pairDevice: jest.fn() });
    await render(<HomeScreen />);
    expect(await screen.findByText("Gerät verbinden")).toBeTruthy();
  });

  it("offers another try after a failed setup", async () => {
    const retrySetup = jest.fn().mockResolvedValue(undefined);
    mockDownloader = makeDownloader({ retrySetup });
    await render(<HomeScreen />);
    await mockDownloader.push([], { phase: "failed", message: "errors.storageFull" });
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    expect(retrySetup).toHaveBeenCalled();
  });

  it.each([
    ["preparing", "setup.preparing", undefined, "Bereite yt-dlp vor…"],
    ["updating", "setup.updating", undefined, "Suche nach yt-dlp-Update…"],
    ["failed", "errors.raw", { raw: "USB nicht bereit" }, "USB nicht bereit"],
  ] as const)(
    "shows the translated setup message while phase is %s",
    async (phase, messageKey, messageParams, expectedText) => {
      await render(<HomeScreen />);
      await mockDownloader.push([], { phase, message: messageKey, messageParams });
      expect(screen.getByText(expectedText)).toBeTruthy();
    }
  );

  it("shows nothing extra once setup is ready", async () => {
    await render(<HomeScreen />);
    await mockDownloader.push([], { phase: "ready", message: "" });
    expect(screen.queryByText(/Bereite|Suche nach|nicht bereit/)).toBeNull();
  });
});

describe("layout", () => {
  it("stacks form and downloads in one scrolling page on narrow windows", async () => {
    setWindowWidth(400);
    await render(<HomeScreen />);
    expect(screen.getByText("Noch keine Downloads")).toBeTruthy();
    await mockDownloader.push([makeJob({ id: "a" })]);
    expect(screen.getByText("My Song")).toBeTruthy();
    expect(screen.queryByText("Noch keine Downloads")).toBeNull();
  });

  it("puts them side by side on wide windows, before the first download too", async () => {
    setWindowWidth(900);
    await render(<HomeScreen />);
    const pageContent = () => {
      let node = screen.getByText("Noch keine Downloads").parent;
      while (node && StyleSheet.flatten(node.props.contentContainerStyle)?.flexDirection !== "row") node = node.parent;
      return node;
    };
    expect(pageContent()).toBeTruthy();
    await screen.unmount();
    setWindowWidth(400);
    await render(<HomeScreen />);
    expect(pageContent()).toBeNull();
  });

  it.each([
    [1239, 1, 1],
    [1240, 1, 2],
    [1440, 2, 1],
  ])("at a width of %s and a text size of %s shows the downloads in %s columns", async (width, fontScale, count) => {
    setWindowWidth(width, 800, fontScale);
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", title: "First" }), makeJob({ id: "b", title: "Second" })]);
    const columns = screen.getByTestId("job-list").children as unknown as Parameters<typeof within>[0][];
    expect(columns).toHaveLength(count);
    expect(within(columns[0]).getByText("First")).toBeTruthy();
    expect(within(columns[count - 1]).getByText("Second")).toBeTruthy();
  });

  it("gives the link field a line per link on the web, up to five", async () => {
    Platform.OS = "web";
    await render(<HomeScreen />);
    const lines = () => screen.getByPlaceholderText(URL_PLACEHOLDER).props.numberOfLines;
    expect(lines()).toBe(1);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "a\n".repeat(8));
    expect(lines()).toBe(5);
  });
});

describe("downloads that are already there", () => {
  it("are shown as soon as the screen opens", async () => {
    mockDownloader = makeDownloader({
      subscribe: jest.fn((listener: (jobs: JobState[], setup: SetupState) => void) => {
        listener([makeJob({ id: "a" })], { phase: "ready", message: "" });
        return jest.fn();
      }),
    });
    await render(<HomeScreen />);
    expect(screen.getByText("My Song")).toBeTruthy();
  });
});

it("puts a link that the page was opened with into the field without starting anything", async () => {
  await render(<HomeScreen />);
  await act(async () => jest.mocked(useIncomingLink).mock.lastCall![0]("https://youtu.be/abc"));
  expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("https://youtu.be/abc");
  expect(mockDownloader.enqueue).not.toHaveBeenCalled();
});

it("offers the link of the widget like a shared one, and says so if there is none", async () => {
  await render(<HomeScreen />);
  const paste = (text: string) => act(async () => jest.mocked(useWidgetLink).mock.lastCall![0](text));
  await paste("nichts");
  expect(mockNavigate).toHaveBeenCalledWith("Home");
  expect(screen.getByText("Im kopierten Text steht kein Link.")).toBeTruthy();
  await paste("Schau: https://youtu.be/abc");
  expect(screen.queryByText("Im kopierten Text steht kein Link.")).toBeNull();
  expect(await screen.findByText("Weiter sammeln")).toBeTruthy();
  expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("https://youtu.be/abc");
  expect(mockDownloader.enqueue).not.toHaveBeenCalled();
});

describe("clearing the link field", () => {
  it("empties it in one press and offers pasting again", async () => {
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtu.be/abc");
    expect(screen.queryByLabelText("Einfügen")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Link entfernen"));
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("");
    expect(screen.getByLabelText("Einfügen")).toBeTruthy();
  });
});

describe("live URL validation banner", () => {
  it("shows nothing for an empty field", async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText(/erkannt/)).toBeNull();
    expect(screen.queryByText(/nicht getestet|kein Link/)).toBeNull();
  });

  it("shows the recognized-platform message for a supported url", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    expect(screen.getByText("YouTube erkannt")).toBeTruthy();
  });

  it("shows the playlist-detected message for a supported playlist url", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtube.com/playlist?list=PL1");
    expect(screen.getByText("YouTube · Playlist erkannt")).toBeTruthy();
  });

  it("asks before it tries a site that is not tested, and remembers the answer", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://example.com/video");
    expect(screen.getByText("example.com ist nicht getestet.")).toBeTruthy();
    expect(screen.getByText("Herunterladen").parent!.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByText("Trotzdem versuchen"));
    expect(screen.getByText("example.com ist nicht getestet, du probierst es trotzdem.")).toBeTruthy();
    await fireEvent.changeText(input, "https://www.example.com/another");
    await fireEvent.press(screen.getByText("Herunterladen"));
    expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ url: "https://www.example.com/another" }));
  });

  it("re-enables the download button once the url becomes supported again", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://example.com/video");
    await fireEvent.changeText(input, "https://youtu.be/abc");
    expect(screen.getByText("Herunterladen").parent!.props.accessibilityState.disabled).toBe(false);
  });

  it("shows nothing for multi-line (batch) input, valid or not", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText("Link einfügen oder Titel suchen");
    await fireEvent.changeText(input, "https://youtu.be/a\nhttps://example.com/unsupported");
    expect(screen.queryByText(/erkannt/)).toBeNull();
    expect(screen.queryByText(/nicht getestet|kein Link/)).toBeNull();
  });
});

describe("searching", () => {
  const song = { id: "1", url: "https://youtu.be/found", title: "Found song", thumbnail: "https://i/1.jpg", duration: 75, uploader: "Singer" };
  // The skeleton pulses for as long as the site takes, which the instant animations of these tests cannot do.
  beforeEach(() => {
    jest.spyOn(Animated, "loop").mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
  });
  const openSearch = async (search: jest.Mock, label = "Auf YouTube suchen") => {
    mockDownloader = makeDownloader({ search });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "a song");
    await fireEvent.press(screen.getByLabelText(label));
  };

  it("offers it for words, and puts the picked result into the field", async () => {
    const search = jest.fn().mockResolvedValue([song, { id: "2", url: "https://youtu.be/2", title: "Bare", thumbnail: null, duration: null }]);
    await openSearch(search);
    expect(search).toHaveBeenCalledWith("youtube", "a song");
    expect(screen.getByText("Suche nach „a song“")).toBeTruthy();
    expect(screen.getByLabelText("Bare")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Found song, Singer · 1:15"));
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("https://youtu.be/found");
    await waitFor(() => expect(screen.queryByText("Found song")).toBeNull());
  });

  it("starts with Enter (web), on the site chosen last, and ignores answers that come too late", async () => {
    let answer!: (entries: unknown[]) => void;
    const search = jest.fn().mockReturnValueOnce(new Promise((resolve) => (answer = resolve))).mockResolvedValue([]);
    await openSearch(search);
    await fireEvent.press(screen.getByRole("radio", { name: "SoundCloud" }));
    expect(search).toHaveBeenLastCalledWith("soundcloud", "a song");
    await act(async () => answer([song]));
    expect(screen.queryByText("Found song")).toBeNull();
    expect(await screen.findByText("Nichts gefunden")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Schließen"));
    Platform.OS = "web";
    await fireEvent(screen.getByPlaceholderText(URL_PLACEHOLDER), "keyPress", { nativeEvent: { key: "Enter" }, preventDefault: jest.fn() });
    expect(search).toHaveBeenCalledTimes(3);
    expect(search).toHaveBeenLastCalledWith("soundcloud", "a song");
  });

  it("leaves Enter (web) alone for an empty field and a site that was not accepted", async () => {
    Platform.OS = "web";
    const search = jest.fn();
    mockDownloader = makeDownloader({ search });
    await render(<HomeScreen />);
    const pressEnter = () =>
      fireEvent(screen.getByPlaceholderText(URL_PLACEHOLDER), "keyPress", { nativeEvent: { key: "Enter" }, preventDefault: jest.fn() });
    await pressEnter();
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://example.com/x");
    await pressEnter();
    expect(search).not.toHaveBeenCalled();
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it("says why it failed and tries again", async () => {
    let fail!: (error: Error) => void;
    const search = jest
      .fn()
      .mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
      .mockRejectedValueOnce(new Error("Keine Verbindung"))
      .mockResolvedValue([song]);
    await openSearch(search);
    await fireEvent.press(screen.getByRole("radio", { name: "SoundCloud" }));
    await act(async () => fail(new Error("Zu spät")));
    expect(screen.queryByText("Zu spät")).toBeNull();
    expect(screen.getByText("Keine Verbindung")).toBeTruthy();
    await fireEvent.press(screen.getByText("Erneut versuchen"));
    expect(screen.getByText("Found song")).toBeTruthy();
  });
});

describe("URL field keyboard and focus", () => {

  async function pressKey(key: string, shiftKey = false) {
    const preventDefault = jest.fn();
    await fireEvent(screen.getByPlaceholderText(URL_PLACEHOLDER), "keyPress", { nativeEvent: { key, shiftKey }, preventDefault });
    return preventDefault;
  }

  it("starts the download on Enter (web)", async () => {
    Platform.OS = "web";
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtu.be/abc");
    const preventDefault = await pressKey("Enter");
    expect(preventDefault).toHaveBeenCalled();
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ url: "https://youtu.be/abc" })));
  });

  it("swallows Enter without submitting while the url is unsupported (web)", async () => {
    Platform.OS = "web";
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://example.com/video");
    const preventDefault = await pressKey("Enter");
    expect(preventDefault).toHaveBeenCalled();
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it("leaves Shift+Enter and other keys alone so a newline can still be typed (web)", async () => {
    Platform.OS = "web";
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtu.be/abc");
    expect(await pressKey("Enter", true)).not.toHaveBeenCalled();
    expect(await pressKey("a")).not.toHaveBeenCalled();
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it("keeps Enter as a plain newline on native", async () => {
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtu.be/abc");
    expect(await pressKey("Enter")).not.toHaveBeenCalled();
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it("highlights the field in the accent color while focused", async () => {
    await render(<HomeScreen />);
    const input = screen.getByPlaceholderText(URL_PLACEHOLDER);
    const borderColor = () => StyleSheet.flatten(input.parent!.props.style).borderColor;
    await fireEvent(input, "focus");
    expect(borderColor()).toBe(darkColors.accentText);
    await fireEvent(input, "blur");
    expect(borderColor()).toBe(darkColors.textFaint);
  });

  it("hides the video lookup message for an unsupported url", async () => {
    mockDownloader = makeDownloader({ getVideoInfo: jest.fn(() => new Promise(() => {})), updateJobPreview: jest.fn() });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://example.com/video");
    expect(screen.queryByText("Suche Video…")).toBeNull();
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtu.be/abc");
    expect(screen.getByText("Suche Video…")).toBeTruthy();
  });
});

describe("empty list", () => {
  it("explains the steps until something was downloaded", async () => {
    await render(<HomeScreen />);
    expect(await screen.findByText("Wähl Audio oder Video und die Qualität")).toBeTruthy();
  });

  it("only says what works afterwards", async () => {
    await AsyncStorage.setItem("contentdownloader.statistics", JSON.stringify({ since: 1, kinds: { "audio:320": 1 }, sites: {} }));
    await render(<HomeScreen />);
    expect(await screen.findByText(/^Füge einen Link ein oder such/)).toBeTruthy();
    expect(screen.queryByText("Wähl Audio oder Video und die Qualität")).toBeNull();
  });
});

describe("share-intent prefill", () => {
  it("does nothing when there is no pending share", async () => {
    mockShareIntent(null);
    await render(<HomeScreen />);
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it.each([
    ["a supported single-video link", "https://youtu.be/shared"],
    ["a supported playlist link", "https://youtube.com/playlist?list=PL1"],
    ["an unsupported link", "https://example.com/unsupported"],
  ])("only fills the url field for %s, without starting anything", async (_description, sharedUrl) => {
    const resetShareIntent = mockShareIntent(sharedUrl);
    await render(<HomeScreen />);
    await waitFor(() => expect(resetShareIntent).toHaveBeenCalled());
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe(sharedUrl);
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
    expect(mockDownloader.getPlaylistInfo).not.toHaveBeenCalled();
  });
});

describe("sheet after sharing a link", () => {
  it("shows the title and starts with the chosen format in its own quality", async () => {
    await AsyncStorage.setItem(
      "contentdownloader.formatPreference",
      JSON.stringify({ format: "audio", qualities: { audio: "192", video: "720" } })
    );
    mockShareIntent("https://youtu.be/shared", "Ein Lied");
    await render(<HomeScreen />);
    expect(await screen.findByText("Ein Lied")).toBeTruthy();
    expect(mockNavigate).toHaveBeenCalledWith("Home");
    await screen.findByText("Audio: MP3 192 kbps · Gut");
    await fireEvent.press(screen.getByText("Video: 720p"));
    await waitFor(() =>
      expect(mockDownloader.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ url: "https://youtu.be/shared", format: "video", quality: "720" })
      )
    );
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("");
  });

  it("collects links that are shared one after another and starts them together", async () => {
    mockShareIntent("https://youtu.be/one");
    const view = await render(<HomeScreen />);
    await fireEvent.press(await screen.findByText("Weiter sammeln"));
    mockShareIntent("https://youtu.be/two");
    await view.rerender(<HomeScreen />);
    expect(await screen.findByText("2 Links gesammelt")).toBeTruthy();
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("https://youtu.be/one\nhttps://youtu.be/two");
    await fireEvent.press(screen.getByText(/^Video: /));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledTimes(2));
    expect(mockDownloader.enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ url: "https://youtu.be/two", format: "video" }));
  });

  it("takes every link out of a shared text", async () => {
    mockShareIntent("Schau mal: https://youtu.be/one und https://youtu.be/two!");
    await render(<HomeScreen />);
    expect(await screen.findByText("2 Links gesammelt")).toBeTruthy();
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("https://youtu.be/one\nhttps://youtu.be/two");
  });

  it("ignores a shared text without a link", async () => {
    mockShareIntent("Nur ein Text");
    await render(<HomeScreen />);
    expect(screen.queryByText("Herunterladen als")).toBeNull();
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("");
  });

  it("leaves the link in the field when it is closed", async () => {
    mockShareIntent("https://youtu.be/shared");
    await render(<HomeScreen />);
    await screen.findByText("Herunterladen als");
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText("Herunterladen als")).toBeNull());
    expect(screen.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe("https://youtu.be/shared");
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
  });

  it("stays away for a link no platform knows", async () => {
    mockShareIntent("https://example.com/unsupported");
    await render(<HomeScreen />);
    await screen.findByText("example.com ist nicht getestet.");
    expect(screen.queryByText("Herunterladen als")).toBeNull();
  });
});

describe("useNow ticking", () => {
  it("updates the elapsed-time label every second while a job is active", async () => {
    jest.useFakeTimers();
    await render(<HomeScreen />);
    await mockDownloader.push([makeJob({ id: "a", phase: "downloading", createdAt: Date.now() })]);
    await fireEvent.press(screen.getByLabelText("Details ausklappen"));
    expect(screen.getByText(/Läuft seit: 0s/)).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText(/Läuft seit: 1s/)).toBeTruthy();
  });
});

describe("links pasted or dropped anywhere (web)", () => {
  beforeEach(() => {
    Platform.OS = "web";
  });

  async function fire(type: string, event: Record<string, unknown> = {}) {
    const preventDefault = jest.fn();
    await act(() => listeners.get(type)?.({ preventDefault, target: null, relatedTarget: null, ...event }));
    return preventDefault;
  }

  function data(values: Record<string, string>, types = Object.keys(values)) {
    return { types, getData: (type: string) => values[type] ?? "" };
  }

  const field = () => screen.getByPlaceholderText(URL_PLACEHOLDER);
  const link = "https://youtube.com/watch?v=x";

  it("fills the field with a pasted link", async () => {
    await render(<HomeScreen />);
    const preventDefault = await fire("paste", { clipboardData: data({ "text/plain": ` ${link} ` }) });
    expect(field().props.value).toBe(link);
    expect(preventDefault).toHaveBeenCalled();
  });

  it.each([
    ["plain text", { clipboardData: data({ "text/plain": "just words" }) }],
    ["no clipboard", { clipboardData: null }],
    ["a text field", { clipboardData: data({ "text/plain": link }), target: { tagName: "INPUT" } }],
    ["a text area", { clipboardData: data({ "text/plain": link }), target: { tagName: "TEXTAREA" } }],
    ["editable content", { clipboardData: data({ "text/plain": link }), target: { isContentEditable: true } }],
  ])("leaves pasting alone for %s", async (_name, event) => {
    await render(<HomeScreen />);
    const preventDefault = await fire("paste", event);
    expect(field().props.value).toBe("");
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it("does nothing while a dialog is open", async () => {
    await render(<HomeScreen />);
    mockDialog = {};
    await fire("paste", { clipboardData: data({ "text/plain": link }) });
    await fire("dragover", { dataTransfer: data({ "text/plain": link }) });
    expect(field().props.value).toBe("");
    expect(screen.queryByText("Link hier ablegen")).toBeNull();
  });

  it("is not listening on another tab", async () => {
    mockIsFocused = false;
    await render(<HomeScreen />);
    expect(listeners.size).toBe(0);
  });

  it("shows a drop hint and takes the dropped links without comment lines", async () => {
    await render(<HomeScreen />);
    const transfer = data({ "text/uri-list": `# a comment\r\n${link}\r\nhttps://vimeo.com/1` });
    expect(await fire("dragover", { dataTransfer: transfer })).toHaveBeenCalled();
    expect(screen.getByText("Link hier ablegen")).toBeTruthy();

    // Moving between elements inside the window keeps the hint.
    await fire("dragleave", { relatedTarget: {} });
    expect(screen.getByText("Link hier ablegen")).toBeTruthy();
    await fire("dragleave");
    expect(screen.queryByText("Link hier ablegen")).toBeNull();

    await fire("dragover", { dataTransfer: transfer });
    await fire("drop", { dataTransfer: transfer });
    expect(field().props.value).toBe(`${link}\nhttps://vimeo.com/1`);
    expect(screen.queryByText("Link hier ablegen")).toBeNull();
  });

  it("ignores files, unrelated data and drags that started on the page", async () => {
    await render(<HomeScreen />);
    await fire("dragover", { dataTransfer: data({ "text/plain": link }, ["Files", "text/plain"]) });
    await fire("dragover", { dataTransfer: data({}, ["text/html"]) });
    await fire("dragover", { dataTransfer: null });
    await fire("dragstart");
    await fire("drop", { dataTransfer: data({ "text/plain": link }) });
    expect(screen.queryByText("Link hier ablegen")).toBeNull();
    expect(field().props.value).toBe("");

    await fire("dragend");
    await fire("drop", { dataTransfer: data({ "text/plain": link }) });
    expect(field().props.value).toBe(link);
  });
});

describe("downloading later", () => {
  beforeEach(() => mockShareIntent());

  it("schedules what is in the field and needs a valid time for it", async () => {
    mockDownloader = makeDownloader({ schedule: jest.fn().mockResolvedValue(undefined) });
    await render(<HomeScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(URL_PLACEHOLDER), "https://youtube.com/watch?v=x");
    await fireEvent.press(screen.getByRole("switch", { name: "Später laden" }));
    await fireEvent.press(screen.getByText("Download planen"));
    expect(mockDownloader.enqueue).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Uhrzeit"), "03:00");
    await fireEvent.press(screen.getByText("Download planen"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ startAt: expect.any(Number) })));
  });

  it("changes a scheduled one and retries a failed one right away", async () => {
    mockDownloader = makeDownloader({ schedule: jest.fn().mockResolvedValue(undefined) });
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole("switch", { name: "Später laden" }));
    await fireEvent.changeText(screen.getByLabelText("Uhrzeit"), "03:00");
    await mockDownloader.push([
      makeJob({ id: "later", phase: "scheduled", title: "Later", progress: null, startAt: Date.now() + 3600_000 }),
      makeJob({ id: "failed", phase: "error", title: "Failed", errorKey: "errors.unknown" }),
    ]);
    await fireEvent.press(screen.getByLabelText("Jetzt starten: Later"));
    expect(mockDownloader.schedule).toHaveBeenCalledWith("later", null);
    await fireEvent.press(screen.getByLabelText("Erneut versuchen: Failed"));
    await waitFor(() => expect(mockDownloader.enqueue).toHaveBeenCalledWith(expect.objectContaining({ startAt: null })));
  });
});
