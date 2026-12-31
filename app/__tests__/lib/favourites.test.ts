import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendHistoryEntries, loadHistory, setHistoryEntriesPinned, type HistoryEntry } from "../../lib/downloadHistory";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

function entry(index: number): HistoryEntry {
  return {
    id: String(index),
    url: "u",
    format: "audio",
    quality: "320",
    title: null,
    thumbnail: null,
    result: null,
    ext: "mp3",
    createdAt: index,
    completedAt: index,
  };
}

beforeEach(() => AsyncStorage.clear());

it("never drops a pinned entry over the cap and counts only what was kept", async () => {
  await appendHistoryEntries(Array.from({ length: 200 }, (_value, index) => entry(index + 1)));
  await setHistoryEntriesPinned(["1"], true);

  await expect(appendHistoryEntries([entry(201)])).resolves.toBe(1);
  // Older than everything that stayed, so it is dropped again at once.
  await expect(appendHistoryEntries([entry(0)])).resolves.toBe(0);

  const ids = (await loadHistory()).map((item) => item.id);
  expect(ids).toHaveLength(200);
  expect(ids).toContain("1");
  expect(ids).not.toContain("2");
});
