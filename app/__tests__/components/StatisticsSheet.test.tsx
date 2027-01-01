import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StatisticsSheet } from "../../components/StatisticsSheet";
import { initI18n } from "../../i18n";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const store = (kinds: object, sites: object) =>
  AsyncStorage.setItem("contentdownloader.statistics", JSON.stringify({ since: Date.UTC(2026, 5, 15, 12), kinds, sites }));

beforeEach(() => AsyncStorage.clear());

it("reads nothing while it is closed", async () => {
  jest.mocked(AsyncStorage.getItem).mockClear();
  await render(<StatisticsSheet isOpen={false} onClose={jest.fn()} />);
  expect(AsyncStorage.getItem).not.toHaveBeenCalledWith("contentdownloader.statistics");
});

it("shows the counts and favourites, and starts again after a second tap", async () => {
  await store({ "audio:320": 1200, "video:1080": 34 }, { youtube: 1000, "example.com": 234 });
  await render(<StatisticsSheet isOpen onClose={jest.fn()} />);
  expect(await screen.findByText("1.234")).toBeTruthy();
  expect(screen.getByText("1.200")).toBeTruthy();
  expect(screen.getByText("34")).toBeTruthy();
  expect(screen.getByText("Audio, MP3 320 kbps")).toBeTruthy();
  expect(screen.getByText("YouTube")).toBeTruthy();
  expect(screen.getByText("15.6.2026")).toBeTruthy();

  await fireEvent.press(screen.getByText("Statistik zurücksetzen"));
  expect(screen.getByText("1.234")).toBeTruthy();
  await fireEvent.press(screen.getByText("Wirklich zurücksetzen"));
  expect(await screen.findAllByText("0")).toHaveLength(3);
  // With nothing counted there is no favourite, and nothing to reset.
  expect(screen.queryByText("Am häufigsten")).toBeNull();
  expect(screen.queryByText("Statistik zurücksetzen")).toBeNull();
});

it("shows a quality that is no longer offered as it is", async () => {
  await store({ "audio:96": 1 }, { "example.com": 1 });
  await render(<StatisticsSheet isOpen onClose={jest.fn()} />);
  expect(await screen.findByText("Audio, 96")).toBeTruthy();
  expect(screen.getByText("example.com")).toBeTruthy();
});
