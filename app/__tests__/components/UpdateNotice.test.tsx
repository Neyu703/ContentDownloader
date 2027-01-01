import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Linking, Platform, View } from "react-native";
import { UpdateNotice } from "../../components/UpdateNotice";
import { initI18n } from "../../i18n";
import { checkNow, setUpdateCheckOn } from "../../lib/updateCheck";
import { SettingsRow } from "../../settings/SettingsRow";
import { useUpdateRows } from "../../settings/useUpdateRows";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
const mockGetEngineStatus = jest.fn().mockResolvedValue({ isInstalled: false });
jest.mock("../../downloader", () => ({ downloader: { getEngineStatus: () => mockGetEngineStatus() } }));
jest.mock("expo-constants", () => ({ __esModule: true, default: {} }));

const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
const answer = (version: string) => ({
  ok: true,
  json: async () => ({ tag_name: `v${version}`, html_url: "https://x.test/release", body: "- a\n- b\n- c\n- d\n- e", assets: [] }),
});

function Rows() {
  const { updateCheck, updateStatus } = useUpdateRows();
  return (
    <View>
      <SettingsRow row={updateCheck} />
      <SettingsRow row={updateStatus} />
    </View>
  );
}

afterEach(() => {
  Platform.OS = "ios";
});

// One story in order: the check keeps its state between the steps, as in the app.
it("does not look where there is nothing to install", async () => {
  global.fetch = jest.fn() as never;
  await render(<UpdateNotice />);
  expect(fetch).not.toHaveBeenCalled();
});

it("says in the settings whether the app is current", async () => {
  await render(<Rows />);
  global.fetch = jest.fn().mockRejectedValueOnce(new Error("offline")) as never;
  await fireEvent.press(screen.getByText("Nach neuer Version suchen"));
  expect(await screen.findByText("Keine Antwort")).toBeTruthy();
  global.fetch = jest.fn().mockResolvedValueOnce(answer("0.0.0")) as never;
  await fireEvent.press(screen.getByText("Nach neuer Version suchen"));
  expect(await screen.findByText("Aktuell")).toBeTruthy();
  global.fetch = jest.fn().mockResolvedValueOnce(answer("9.0.0")) as never;
  await fireEvent.press(screen.getByText("Nach neuer Version suchen"));
  await fireEvent.press(await screen.findByText("Version 9.0.0 herunterladen"));
  expect(open).toHaveBeenLastCalledWith("https://x.test/release");
});

it("shows the new version with a few of its changes until it is skipped", async () => {
  Platform.OS = "android";
  open.mockClear();
  await render(<UpdateNotice />);
  expect(await screen.findByText("Reaper 9.0.0 ist da")).toBeTruthy();
  expect(screen.getByText("• d")).toBeTruthy();
  expect(screen.queryByText("• e")).toBeNull();
  await fireEvent.press(screen.getByText("APK herunterladen"));
  expect(open).toHaveBeenCalledWith("https://x.test/release");
  await fireEvent.press(screen.getByText("Überspringen"));
  await waitFor(() => expect(screen.queryByText("Reaper 9.0.0 ist da")).toBeNull());
});

it("offers the setup where Reaper was installed with it", async () => {
  Platform.OS = "web";
  mockGetEngineStatus.mockResolvedValueOnce({ isInstalled: true });
  global.fetch = jest.fn().mockResolvedValueOnce(answer("9.1.0")) as never;
  await act(() => checkNow());
  await render(<UpdateNotice />);
  expect(await screen.findByText("Reaper 9.1.0 ist da")).toBeTruthy();
  expect(screen.getByText("Setup herunterladen")).toBeTruthy();
});

it("can be switched off", async () => {
  await render(<Rows />);
  await fireEvent.press(screen.getByRole("switch", { name: /Neue Versionen melden/ }));
  await waitFor(() => expect(screen.getByRole("switch", { name: /Neue Versionen melden/ })).not.toBeChecked());
  await act(() => setUpdateCheckOn(true));
});
