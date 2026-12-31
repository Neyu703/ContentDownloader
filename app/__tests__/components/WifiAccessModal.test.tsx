import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { WifiAccessModal } from "../../components/WifiAccessModal";
import type { WifiStatus } from "../../downloader/types";
import { initI18n } from "../../i18n";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
const mockDownloader = { getWifiStatus: jest.fn(), setWifiAccess: jest.fn(), removeWifiDevice: jest.fn() };
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

initI18n("de");

const PHONE = { id: "p", name: "Android · Chrome", pairedAt: "2026-12-30T10:00:00Z", lastSeenAt: "2026-12-31T10:00:00Z" };
const ON: WifiStatus = { isOn: true, hasWebApp: true, urls: ["http://192.168.0.7:3001"], code: "ABCDEFGH", qrCode: "<svg/>", devices: [] };
const OFF: WifiStatus = { ...ON, isOn: false, urls: [], qrCode: null };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

const show = (status: WifiStatus) => {
  mockDownloader.getWifiStatus.mockResolvedValue(status);
  return render(<WifiAccessModal visible onClose={jest.fn()} />);
};

it("asks nothing while hidden", async () => {
  await render(<WifiAccessModal visible={false} onClose={jest.fn()} />);
  expect(mockDownloader.getWifiStatus).not.toHaveBeenCalled();
});

it("shows how to get in once it is switched on", async () => {
  mockDownloader.setWifiAccess.mockResolvedValue(ON);
  await show(OFF);
  expect(screen.queryByText("ABCD-EFGH")).toBeNull();
  await fireEvent.press(screen.getByRole("switch"));
  expect(mockDownloader.setWifiAccess).toHaveBeenCalledWith(true);
  expect(screen.getByText("ABCD-EFGH")).toBeTruthy();
  expect(screen.getByText("http://192.168.0.7:3001")).toBeTruthy();
  expect(screen.getByLabelText("QR-Code mit Adresse und Code").props.source.uri).toBe("data:image/svg+xml,%3Csvg%2F%3E");
});

it("names further addresses", async () => {
  await show({ ...ON, urls: [...ON.urls, "http://10.0.0.5:3001"] });
  expect(screen.getByText("Klappt es damit nicht, versuch http://10.0.0.5:3001.")).toBeTruthy();
});

it.each([
  [{ hasWebApp: false }, /pnpm build:web/],
  [{ urls: [], qrCode: null }, "Dieser Computer ist gerade in keinem Heimnetz."],
])("says what is missing: %j", async (missing, text) => {
  await show({ ...ON, ...missing });
  expect(screen.getByText(text)).toBeTruthy();
  expect(screen.queryByText("ABCD-EFGH")).toBeNull();
});

it("shows a device that has just been paired, and removes it", async () => {
  mockDownloader.removeWifiDevice.mockResolvedValue(ON);
  await show(ON);
  mockDownloader.getWifiStatus.mockResolvedValue({ ...ON, devices: [PHONE] });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(3000);
  });
  expect(screen.getByText("Android · Chrome")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Android · Chrome entfernen"));
  expect(mockDownloader.removeWifiDevice).toHaveBeenCalledWith("p");
  expect(screen.queryByText("Android · Chrome")).toBeNull();
});

it("reports a server that doesn't answer", async () => {
  mockDownloader.getWifiStatus.mockRejectedValue(new Error("Server nicht erreichbar"));
  await render(<WifiAccessModal visible onClose={jest.fn()} />);
  expect(screen.getByText("Server nicht erreichbar")).toBeTruthy();
});
