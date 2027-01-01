import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { EngineStatus } from "../../downloader/types";
import { initI18n } from "../../i18n";
import { EnginePage } from "../../settings/EnginePage";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const mockDownloader = { getEngineStatus: jest.fn(), updateEngine: jest.fn() };
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

const UPDATED = "yt-dlp ist auf dem neuesten Stand.";

beforeEach(() => {
  mockDownloader.getEngineStatus.mockResolvedValue({ version: "2026.12.12", updatedAt: null });
});

it("shows the version and gets a newer one", async () => {
  let finish!: (status: EngineStatus) => void;
  mockDownloader.updateEngine.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await render(<EnginePage canUpdate />);
  expect(await screen.findByText("2026.12.12")).toBeTruthy();
  expect(screen.getByText("–")).toBeTruthy();

  await fireEvent.press(screen.getByText("Jetzt aktualisieren"));
  expect(screen.getByText("Lädt…")).toBeTruthy();
  await act(async () => finish({ version: "2026.12.31", updatedAt: Date.UTC(2026, 11, 31, 12) }));
  expect(screen.getByText("2026.12.31")).toBeTruthy();
  expect(screen.getByText(/31\.12\.2026/)).toBeTruthy();
  expect(screen.getByText(UPDATED)).toBeTruthy();
  expect(screen.queryByText("Lädt…")).toBeNull();
});

it("says why an update failed and keeps the version from before", async () => {
  mockDownloader.updateEngine.mockResolvedValue({
    version: "2026.12.12",
    updatedAt: null,
    errorKey: "errors.engineUpdateFailed",
    errorParams: { raw: "offline" },
  });
  await render(<EnginePage canUpdate />);
  await fireEvent.press(screen.getByText("Jetzt aktualisieren"));
  expect(screen.getByText(/bisherige Version bleibt: offline/)).toBeTruthy();
  expect(screen.getByText("2026.12.12")).toBeTruthy();
  expect(screen.queryByText(UPDATED)).toBeNull();
});

it("says so if it can't be asked at all", async () => {
  mockDownloader.getEngineStatus.mockRejectedValue(new Error("no server"));
  mockDownloader.updateEngine.mockRejectedValue(new Error("still no server"));
  await render(<EnginePage canUpdate />);
  expect(await screen.findByText(/^no server/)).toBeTruthy();
  await fireEvent.press(screen.getByText("Jetzt aktualisieren"));
  expect(screen.getByText(/still no server/)).toBeTruthy();
  expect(screen.queryByText(UPDATED)).toBeNull();
});

it("offers no update to a paired device", async () => {
  await render(<EnginePage canUpdate={false} />);
  expect(await screen.findByText("2026.12.12")).toBeTruthy();
  expect(screen.queryByText("Jetzt aktualisieren")).toBeNull();
});
