import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThumbnailSaveButton } from "../../components/ThumbnailSaveButton";
import { downloader } from "../../downloader";
import { initI18n } from "../../i18n";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../downloader", () => ({ downloader: { saveThumbnail: jest.fn() } }));

const video = { url: "https://youtu.be/a", thumbnail: "https://i.ytimg.com/a.jpg", title: null };

it.each([
  [Promise.resolve(), "Vorschaubild gespeichert ✓"],
  [null, "Vorschaubild konnte nicht gespeichert werden."],
])("reports the outcome", async (outcome, message) => {
  jest.mocked(downloader.saveThumbnail).mockImplementationOnce(() => outcome ?? Promise.reject(new Error("no")));
  await render(<ThumbnailSaveButton video={video} />);
  await fireEvent.press(screen.getByText("Vorschaubild speichern"));
  await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
  expect(downloader.saveThumbnail).toHaveBeenCalledWith(video);
});

it("shows that it is saving and names the video for screen readers", async () => {
  let finish = () => {};
  jest.mocked(downloader.saveThumbnail).mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
  await render(<ThumbnailSaveButton video={{ ...video, title: "Song" }} />);
  // Not awaited: the press only settles together with the save itself.
  const pressed = fireEvent.press(screen.getByLabelText("Vorschaubild speichern: Song"));
  await waitFor(() => expect(screen.getByText("Speichert…")).toBeTruthy());
  finish();
  await pressed;
});
