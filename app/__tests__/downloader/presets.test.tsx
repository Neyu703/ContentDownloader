import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { savePresets, usePresets, withoutPreset, withPreset, type Preset } from "../../downloader/presets";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

const KEY = "contentdownloader.presets";
const CAR: Preset = { id: "a", name: "Car", format: "audio", quality: "320", folder: "Car" };
const PHONE: Preset = { id: "b", name: "Phone", format: "video", quality: "720", folder: "" };

beforeEach(() => AsyncStorage.clear());

it.each([
  ["valid ones only", { list: [CAR, PHONE, null, { ...CAR, quality: "720" }, { ...CAR, format: "pdf" }, { ...CAR, name: 3 }], activeId: "b" }, { list: [CAR, PHONE], activeId: "b" }],
  ["none in use that is gone", { list: [CAR], activeId: "b" }, { list: [CAR], activeId: null }],
  ["none without a list", { list: 3 }, { list: [], activeId: null }],
  ["none from null", null, { list: [], activeId: null }],
])("loads %s", async (_name, stored, presets) => {
  await AsyncStorage.setItem(KEY, JSON.stringify(stored));
  const { result } = await renderHook(() => usePresets());
  await waitFor(() => expect(result.current).toEqual(presets));
});

it("shows a change everywhere and keeps it", async () => {
  const { result, unmount } = await renderHook(() => usePresets());
  await act(() => savePresets({ list: [CAR], activeId: "a" }));
  expect(result.current).toEqual({ list: [CAR], activeId: "a" });
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toEqual({ list: [CAR], activeId: "a" });
  await unmount();
});

it("adds, changes and removes; what is in use stays so only while nothing about it changes", () => {
  const both = withPreset({ list: [CAR], activeId: "a" }, PHONE);
  expect(both).toEqual({ list: [CAR, PHONE], activeId: "a" });
  const louder = { ...CAR, quality: "flac" };
  expect(withPreset(both, louder)).toEqual({ list: [louder, PHONE], activeId: null });
  expect(withoutPreset(both, "a")).toEqual({ list: [PHONE], activeId: null });
  expect(withoutPreset(both, "b")).toEqual({ list: [CAR], activeId: "a" });
});
