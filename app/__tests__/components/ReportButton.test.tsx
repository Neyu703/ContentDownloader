import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Sharing from "expo-sharing";
import { ReportButton } from "../../components/ReportButton";
import { initI18n } from "../../i18n";
import { saveTextFile } from "../../lib/saveTextFile";

initI18n("de");

jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("../../lib/saveTextFile", () => ({ saveTextFile: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

let mockDownloader: Record<string, jest.Mock>;
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

describe("in the browser", () => {
  it("saves the log of the download as a file", async () => {
    mockDownloader = { getReport: jest.fn().mockResolvedValue("the log") };
    await render(<ReportButton jobId="job-1" />);
    await fireEvent.press(screen.getByText("Fehlerbericht"));
    expect(mockDownloader.getReport).toHaveBeenCalledWith("job-1");
    expect(saveTextFile).toHaveBeenCalledWith("reaper-log.txt", "the log", "text/plain");
  });

  it("says so if there is none any more", async () => {
    mockDownloader = { getReport: jest.fn().mockRejectedValue(new Error("gone")) };
    await render(<ReportButton jobId="job-1" />);
    await fireEvent.press(screen.getByText("Fehlerbericht"));
    expect(screen.getByText(/gone/)).toBeTruthy();
  });
});

describe("on Android", () => {
  beforeEach(async () => {
    mockDownloader = {
      getDebugLogFileUri: jest.fn().mockResolvedValue("file:///log.txt"),
      saveDebugLog: jest.fn().mockResolvedValue(undefined),
    };
    await render(<ReportButton />);
    await fireEvent.press(screen.getByText("Fehlerbericht"));
  });

  it("shares the log with another app", async () => {
    await fireEvent.press(screen.getByText("Mit einer App teilen"));
    expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///log.txt", expect.objectContaining({ mimeType: "text/plain" }));
    expect(screen.queryByText(/Gespeichert/)).toBeNull();
  });

  it("saves the log as a file and forgets the message once closed", async () => {
    await fireEvent.press(screen.getByText("Als Datei speichern"));
    expect(screen.getByText("Gespeichert als „reaper-log.txt“.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Schließen"));
    await waitFor(() => expect(screen.queryByText(/Gespeichert als/)).toBeNull());
  });

  it("says so if that fails", async () => {
    mockDownloader.saveDebugLog.mockRejectedValue(new Error("disk full"));
    await fireEvent.press(screen.getByText("Als Datei speichern"));
    expect(screen.getByText(/disk full/)).toBeTruthy();
  });
});
