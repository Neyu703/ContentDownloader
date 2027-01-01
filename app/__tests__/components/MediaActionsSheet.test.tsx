import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Linking, Platform, Share } from "react-native";
import { MediaActionsSheet, type MediaItem } from "../../components/MediaActionsSheet";
import { downloader } from "../../downloader";
import { initI18n } from "../../i18n";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));
jest.mock("../../downloader", () => ({ downloader: { enqueue: jest.fn().mockResolvedValue("job") } }));

const item: MediaItem = { url: "youtube.com/watch?v=a", format: "audio", quality: "320", title: "Song", uploader: "Band", thumbnail: null };
const onClose = jest.fn();
const onStarted = jest.fn();

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  Platform.OS = "ios";
});

it("shows nothing without an item", async () => {
  await render(<MediaActionsSheet item={null} onClose={onClose} />);
  expect(screen.queryByText("Link kopieren")).toBeNull();
});

it("falls back to the link as title", async () => {
  await render(<MediaActionsSheet item={{ ...item, title: null }} onClose={onClose} />);
  expect(screen.getByText("youtube.com/watch?v=a")).toBeTruthy();
});

it("starts the download in the chosen format", async () => {
  await render(<MediaActionsSheet item={item} onClose={onClose} onStarted={onStarted} />);
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  expect(screen.getByLabelText("MP3 320 kbps · Beste, Bisher")).toBeTruthy();
  await fireEvent.press(screen.getByText("720p"));
  await waitFor(() => expect(onStarted).toHaveBeenCalled());
  expect(downloader.enqueue).toHaveBeenCalledWith({ url: item.url, format: "video", quality: "720", title: "Song", uploader: "Band", thumbnail: null });
  expect(onClose).toHaveBeenCalled();
});

it("has a live stream looked up again for another format", async () => {
  await render(<MediaActionsSheet item={{ ...item, isLive: true }} onClose={onClose} />);
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  await fireEvent.press(screen.getByText("720p"));
  expect(jest.mocked(downloader.enqueue).mock.calls[0][0].uploader).toBeUndefined();
});

it.each([
  ["720p", "video", "de"],
  ["Opus", "audio", undefined],
])("keeps the extras that fit the chosen format (%s)", async (label, format, subtitleLanguage) => {
  await render(<MediaActionsSheet item={{ ...item, audioLanguage: "fr", subtitleLanguage: "de", splitChapters: true }} onClose={onClose} />);
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  await fireEvent.press(screen.getByText(label));
  const [request] = jest.mocked(downloader.enqueue).mock.calls[0];
  expect(request).toMatchObject({ format, audioLanguage: "fr", splitChapters: true });
  expect(request.subtitleLanguage).toBe(subtitleLanguage);
});

it.each([
  [new Error("Server weg"), "Server weg"],
  ["boom", "Herunterladen fehlgeschlagen."],
])("stays open and says why a download did not start (%s)", async (reason, text) => {
  jest.mocked(downloader.enqueue).mockRejectedValueOnce(reason);
  await render(<MediaActionsSheet item={item} onClose={onClose} />);
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  await fireEvent.press(screen.getByText("Opus"));
  expect(await screen.findByText(text)).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it("works without a listener for the start", async () => {
  await render(<MediaActionsSheet item={item} onClose={onClose} />);
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  await fireEvent.press(screen.getByText("Opus"));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it("opens, copies and shares the complete link", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  const share = jest.spyOn(Share, "share").mockRejectedValue(new Error("dismissed"));
  await render(<MediaActionsSheet item={item} onClose={onClose} />);
  const link = "https://youtube.com/watch?v=a";
  await fireEvent.press(screen.getByText("Originalseite öffnen"));
  expect(open).toHaveBeenCalledWith(link);
  await fireEvent.press(screen.getByText("Link kopieren"));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(link);
  expect(await screen.findByText("Link kopiert")).toBeTruthy();
  await fireEvent.press(screen.getByText("Link teilen"));
  expect(share).toHaveBeenCalledWith({ message: link });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("says when no app can open the link", async () => {
  jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no app"));
  await render(<MediaActionsSheet item={item} onClose={onClose} />);
  await fireEvent.press(screen.getByText("Originalseite öffnen"));
  expect(await screen.findByText("Der Link ließ sich nicht öffnen.")).toBeTruthy();
});

it.each([
  [undefined, false],
  [jest.fn(), true],
])("offers sharing in browsers only if they can (%s)", async (share, isOffered) => {
  Platform.OS = "web";
  Object.defineProperty(navigator, "share", { value: share, configurable: true });
  await render(<MediaActionsSheet item={item} onClose={onClose} />);
  expect(screen.queryByText("Link teilen") !== null).toBe(isOffered);
});

it("starts over when it is opened again", async () => {
  const view = await render(<MediaActionsSheet item={item} onClose={onClose} />);
  await fireEvent.press(screen.getByText("In anderem Format laden"));
  await view.rerender(<MediaActionsSheet item={null} onClose={onClose} />);
  await act(async () => {});
  await view.rerender(<MediaActionsSheet item={item} onClose={onClose} />);
  expect(await screen.findByText("Link kopieren")).toBeTruthy();
});

it("offers to watch a video whose file is there", async () => {
  const onOpenFile = jest.fn();
  await render(<MediaActionsSheet item={{ ...item, format: "video", quality: "720" }} onClose={onClose} onOpenFile={onOpenFile} />);
  await fireEvent.press(screen.getByText("Ansehen"));
  expect(onOpenFile).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});
