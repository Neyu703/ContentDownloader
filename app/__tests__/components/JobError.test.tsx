import { fireEvent, render, screen } from "@testing-library/react-native";
import { JobError } from "../../components/JobError";
import type { JobState } from "../../downloader/types";
import { initI18n } from "../../i18n";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("../../downloader", () => ({ downloader: {} }));

jest.mock("../../components/StorageSheet", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    StorageSheet: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
      isOpen ? <Text onPress={onClose}>Speicher-Dialog</Text> : null,
  };
});

jest.mock("../../components/CookieImportModal", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    CookieImportModal: ({ visible, onClose }: { visible: boolean; onClose: () => void }) =>
      visible ? <Text onPress={onClose}>Cookie-Dialog</Text> : null,
  };
});

const JOB: JobState = {
  id: "1",
  url: "u",
  format: "audio",
  quality: "320",
  phase: "error",
  title: null,
  progress: null,
  etaSeconds: null,
  lastLine: "",
  result: null,
  ext: null,
  createdAt: 0,
  updatedAt: 0,
};

describe("JobError", () => {
  it("offers only the report for an error without a remedy or details", async () => {
    await render(<JobError job={JOB} />);
    expect(screen.queryByText("Mehr zum Fehler")).toBeNull();
    expect(screen.queryByText("Cookies importieren")).toBeNull();
    expect(screen.getByText("Fehlerbericht")).toBeTruthy();
  });

  it("does not repeat an unknown message as its own details", async () => {
    await render(<JobError job={{ ...JOB, errorKey: "errors.raw", errorParams: { raw: "boom" } }} />);
    expect(screen.getByText("boom")).toBeTruthy();
    expect(screen.queryByText("Mehr zum Fehler")).toBeNull();
  });

  it("shows what yt-dlp said on request", async () => {
    await render(<JobError job={{ ...JOB, errorKey: "errors.videoGone", errorParams: { raw: "Video unavailable" } }} />);
    expect(screen.queryByText("Cookies importieren")).toBeNull();
    await fireEvent.press(screen.getByText("Mehr zum Fehler"));
    expect(screen.getByText("Video unavailable")).toBeTruthy();
    await fireEvent.press(screen.getByText("Weniger anzeigen"));
    expect(screen.getByText("Mehr zum Fehler")).toBeTruthy();
  });

  it("leads to the storage when that is full", async () => {
    await render(<JobError job={{ ...JOB, errorKey: "errors.storageFull" }} />);
    await fireEvent.press(screen.getByText("Speicher ansehen"));
    await fireEvent.press(screen.getByText("Speicher-Dialog"));
    expect(screen.queryByText("Speicher-Dialog")).toBeNull();
  });

  it("opens the cookie import when a login would help", async () => {
    await render(<JobError job={{ ...JOB, errorKey: "errors.privateVideo" }} />);
    expect(screen.queryByText("Mehr zum Fehler")).toBeNull();
    await fireEvent.press(screen.getByText("Cookies importieren"));
    await fireEvent.press(screen.getByText("Cookie-Dialog"));
    expect(screen.queryByText("Cookie-Dialog")).toBeNull();
  });
});
