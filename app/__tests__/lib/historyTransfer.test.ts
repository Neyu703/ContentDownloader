import type { HistoryEntry } from "../../lib/downloadHistory";
import { parseHistoryExport, serialiseHistory } from "../../lib/historyTransfer";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const entry: HistoryEntry = {
  id: "a",
  url: "https://youtu.be/a",
  format: "audio",
  quality: "opus",
  title: "Song",
  thumbnail: null,
  result: "/cache/a.opus",
  ext: "opus",
  createdAt: 1,
  completedAt: 2,
  pinned: true,
};

it("round-trips entries without their result", () => {
  expect(parseHistoryExport(serialiseHistory([entry]))).toEqual([{ ...entry, result: null }]);
});

it("drops broken entries but keeps the rest", () => {
  const text = JSON.stringify({ app: "contentdownloader", version: 1, entries: [entry, { id: 3 }] });
  expect(parseHistoryExport(text)).toHaveLength(1);
});

it.each([
  "not json",
  "null",
  "7",
  JSON.stringify({ app: "other", version: 1, entries: [] }),
  JSON.stringify({ app: "contentdownloader", version: 2, entries: [] }),
  JSON.stringify({ app: "contentdownloader", version: 1, entries: {} }),
])("rejects %s", (text) => {
  expect(parseHistoryExport(text)).toBeNull();
});
