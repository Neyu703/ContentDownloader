import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { DEFAULT_DOWNLOAD_OPTIONS, loadDownloadOptions, saveDownloadOptions, segmentsToSkip, useDownloadOptions } from "../../downloader/downloadOptions";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const KEY = "contentdownloader.downloadOptions";
beforeEach(() => AsyncStorage.clear());

it.each([null, "not json", "null", "3", "{}"])("falls back to the defaults for %s", async (raw) => {
  if (raw !== null) await AsyncStorage.setItem(KEY, raw);
  expect(await loadDownloadOptions()).toEqual(DEFAULT_DOWNLOAD_OPTIONS);
});

it("keeps what it knows, each once", async () => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ playsEverywhere: true, isSkippingSegments: true, segmentKinds: ["intro", "ads"], nameParts: ["date", "title", "date", 3], isNumberingPlaylists: true, hasPlaylistFolders: "yes", isPrivate: true, isLoudnessEven: true })
  );
  expect(await loadDownloadOptions()).toEqual({ playsEverywhere: true, isSkippingSegments: true, segmentKinds: ["intro"], nameParts: ["date", "title"], isNumberingPlaylists: true, hasPlaylistFolders: false, isPrivate: true, isVibrating: true, isLoudnessEven: true });
});

it("skips nothing while that is off", () => {
  expect(segmentsToSkip(DEFAULT_DOWNLOAD_OPTIONS)).toEqual([]);
  expect(segmentsToSkip({ ...DEFAULT_DOWNLOAD_OPTIONS, isSkippingSegments: true })).toEqual(["sponsor", "intro", "outro"]);
});

it("shows a change everywhere at once", async () => {
  const first = await renderHook(() => useDownloadOptions());
  const second = await renderHook(() => useDownloadOptions());
  await act(() => saveDownloadOptions({ ...DEFAULT_DOWNLOAD_OPTIONS, playsEverywhere: true }));
  await waitFor(() => expect([first, second].map(({ result }) => result.current.playsEverywhere)).toEqual([true, true]));
  expect((await loadDownloadOptions()).playsEverywhere).toBe(true);
  await second.unmount();
});
