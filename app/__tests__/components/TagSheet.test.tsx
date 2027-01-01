import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TagSheet } from "../../components/TagSheet";
import type { JobState } from "../../downloader/types";
import { initI18n } from "../../i18n";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const mockDownloader = { readTags: jest.fn(), writeTags: jest.fn() };
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

const JOB = { id: "a", title: "Band - Song" } as JobState;
const onClose = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockDownloader.readTags.mockResolvedValue({ title: "Band - Song", artist: "Channel", album: "" });
  mockDownloader.writeTags.mockResolvedValue(undefined);
});

it("reads nothing while it is closed", async () => {
  await render(<TagSheet job={JOB} isOpen={false} isSaved={false} onClose={onClose} />);
  expect(mockDownloader.readTags).not.toHaveBeenCalled();
});

it("suggests artist and title, and writes what is in the fields", async () => {
  await render(<TagSheet job={JOB} isOpen isSaved={false} onClose={onClose} />);
  await waitFor(() => expect(screen.getByLabelText("Künstler").props.value).toBe("Channel"));
  expect(screen.getByText("Künstler „Band“, Titel „Song“")).toBeTruthy();
  expect(screen.queryByText(/schon gespeichert/)).toBeNull();

  await fireEvent.press(screen.getByText("Übernehmen"));
  await fireEvent.changeText(screen.getByLabelText("Album"), " First ");
  await fireEvent.press(screen.getByText("In die Datei schreiben"));
  expect(mockDownloader.writeTags).toHaveBeenCalledWith(JOB, { title: "Song", artist: "Band", album: "First" });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it("stays open with the reason when writing fails", async () => {
  mockDownloader.writeTags.mockRejectedValue(new Error("Platte voll"));
  await render(<TagSheet job={JOB} isOpen isSaved onClose={onClose} />);
  await waitFor(() => expect(screen.getByLabelText("Titel").props.value).toBe("Band - Song"));
  await fireEvent.press(screen.getByText("In die Datei schreiben"));
  expect(await screen.findByText("Platte voll")).toBeTruthy();
  expect(screen.getByText(/schon gespeichert/)).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it("says why a file can't be read, and offers nothing to write", async () => {
  mockDownloader.readTags.mockRejectedValue(new Error("Datei weg"));
  await render(<TagSheet job={JOB} isOpen isSaved={false} onClose={onClose} />);
  expect(await screen.findByText("Datei weg")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Titel"), "x");
  await fireEvent.press(screen.getByText("In die Datei schreiben"));
  expect(mockDownloader.writeTags).not.toHaveBeenCalled();
});
