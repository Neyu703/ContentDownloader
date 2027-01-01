import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendHistoryEntries, type HistoryEntry } from "../../lib/downloadHistory";
import { countDownloads, countOf, loadStatistics, mostFrequent, resetStatistics, totalOf } from "../../lib/statistics";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const KEY = "contentdownloader.statistics";

const entry = (id: string, overrides: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id,
  url: "https://youtu.be/x",
  format: "audio",
  quality: "320",
  title: null,
  thumbnail: null,
  result: null,
  ext: null,
  createdAt: 1,
  completedAt: 1000,
  ...overrides,
});

beforeEach(() => AsyncStorage.clear());

it("starts with what the history knows and counts each download once", async () => {
  await appendHistoryEntries([entry("old"), entry("new", { completedAt: 2000 })]);
  await countDownloads([entry("new", { completedAt: 2000 })]);
  const statistics = await loadStatistics();
  expect(statistics).toEqual({ since: 1000, kinds: { "audio:320": 2 }, sites: { youtube: 2 } });
});

it("shows the history before anything was counted", async () => {
  await appendHistoryEntries([entry("old")]);
  expect(totalOf(await loadStatistics())).toBe(1);
});

it("counts calls at the same time one after another", async () => {
  await Promise.all([
    countDownloads([entry("a"), entry("b", { format: "video", quality: "1080", url: "https://vimeo.com/1" })]),
    countDownloads([entry("c", { format: "video", quality: "1080", url: "https://vimeo.com/2" })]),
  ]);
  const statistics = await loadStatistics();
  expect(totalOf(statistics)).toBe(3);
  expect(countOf(statistics, "video")).toBe(2);
  expect(mostFrequent(statistics.kinds)).toBe("video:1080");
  expect(mostFrequent(statistics.sites)).toBe("vimeo");
});

it("goes on counting after a failure", async () => {
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("full"));
  await countDownloads([entry("a")]);
  await countDownloads([entry("b")]);
  expect(totalOf(await loadStatistics())).toBe(1);
});

it("starts again at zero, whatever the history holds", async () => {
  await appendHistoryEntries([entry("old")]);
  await resetStatistics();
  const statistics = await loadStatistics();
  expect(totalOf(statistics)).toBe(0);
  expect(mostFrequent(statistics.kinds)).toBeNull();
});

it.each(["{", "null", '{"since":"x"}', '{"since":1,"kinds":{"a":"b"},"sites":{}}', '{"since":1,"kinds":null,"sites":{}}'])(
  "ignores broken storage: %s",
  async (raw) => {
    await AsyncStorage.setItem(KEY, raw);
    expect(totalOf(await loadStatistics())).toBe(0);
  }
);
