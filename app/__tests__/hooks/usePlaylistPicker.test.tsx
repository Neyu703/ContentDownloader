import { act, renderHook } from "@testing-library/react-native";
import { downloader } from "../../downloader";
import { usePlaylistPicker } from "../../hooks/usePlaylistPicker";
import { loadHistory } from "../../lib/downloadHistory";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../lib/downloadHistory", () => ({ loadHistory: jest.fn() }));
jest.mock("../../downloader", () => ({ downloader: { getPlaylistInfo: jest.fn(), follow: jest.fn() } }));

const page = (from: number) => ({
  title: "Mix",
  totalCount: 4,
  entries: [from, from + 1].map((id) => ({ id: String(id), url: `https://youtu.be/${id}`, title: String(id), thumbnail: null, duration: 0 })),
});

async function open(url = "list") {
  jest.mocked(loadHistory).mockResolvedValue([{ url: "https://youtube.com/watch?v=1" }, { url: "https://youtube.com/watch?v=2" }] as never);
  jest.mocked(downloader.getPlaylistInfo).mockResolvedValueOnce(page(0)).mockResolvedValueOnce(page(2));
  const { result } = await renderHook(() =>
    usePlaylistPicker({ format: "audio", quality: "320", submit: jest.fn(), setSubmitError: jest.fn(), onUrlConsumed: jest.fn(), onClosed: jest.fn(), translate: ((key: string) => key) as never })
  );
  await act(() => result.current.startPlaylistFetch(url));
  return result;
}

it("marks what was downloaded before and leaves it out on later pages too", async () => {
  const result = await open();
  expect([...result.current.playlistPicker!.known]).toEqual([1]);
  await act(async () => result.current.toggleSkipKnown());
  expect([...result.current.playlistPicker!.selected]).toEqual([0]);
  await act(() => result.current.loadMorePlaylistEntries());
  expect([...result.current.playlistPicker!.known]).toEqual([1, 2]);
  expect([...result.current.playlistPicker!.selected]).toEqual([0, 3]);
  await act(async () => result.current.toggleSkipKnown());
  expect([...result.current.playlistPicker!.selected].sort()).toEqual([0, 1, 2, 3]);
});

it("selects exactly a range and nothing of the pages to come", async () => {
  const result = await open();
  await act(async () => result.current.selectOnlyPlaylistEntries([1]));
  await act(() => result.current.loadMorePlaylistEntries());
  expect([...result.current.playlistPicker!.selected]).toEqual([1]);
});

it("selects nothing of a channel by itself", async () => {
  const result = await open("https://youtube.com/@ted");
  await act(() => result.current.loadMorePlaylistEntries());
  expect(result.current.playlistPicker!.selected.size).toBe(0);
});

it("follows the list that it shows", async () => {
  const result = await open();
  await act(() => result.current.followPlaylist());
  expect(downloader.follow).toHaveBeenCalledWith("list", "audio", "320");
  await act(async () => result.current.closePlaylistPicker());
  await act(() => result.current.followPlaylist());
  expect(downloader.follow).toHaveBeenCalledTimes(1);
});
