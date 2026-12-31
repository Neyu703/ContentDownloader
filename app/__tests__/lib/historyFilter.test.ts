import type { HistoryEntry } from "../../lib/downloadHistory";
import { filterHistory, NO_FILTER, siteOf, sitesOf } from "../../lib/historyFilter";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

function make(id: string, overrides: Partial<HistoryEntry>): HistoryEntry {
  return { id, url: "https://youtu.be/x", format: "audio", quality: "320", title: id, thumbnail: null, result: null, ext: "mp3", createdAt: 0, completedAt: 0, ...overrides };
}
const entries = [
  make("b", { completedAt: 1 }),
  make("a", { completedAt: 3, format: "video" }),
  make("c", { completedAt: 2, url: "vimeo.com/1" }),
  make("pinned", { completedAt: 0, pinned: true }),
  make("", { title: null, url: "https://zzz.test/1", completedAt: 4 }),
];
const ids = (filter: Partial<typeof NO_FILTER>) => filterHistory(entries, { ...NO_FILTER, ...filter }).map((entry) => entry.id);

it("names sites by platform or host", () => {
  expect(siteOf("https://m.youtube.com/watch?v=1")).toBe("youtube");
  expect(siteOf("www.example.com/x")).toBe("example.com");
  expect(siteOf("http://")).toBe("http://");
});

it("lists each site once, the most frequent first", () => {
  expect(sitesOf(entries)).toEqual(["youtube", "vimeo", "zzz.test"]);
});

it("sorts by date and title with favourites on top", () => {
  expect(ids({})).toEqual(["pinned", "", "a", "c", "b"]);
  expect(ids({ sort: "oldest" })).toEqual(["pinned", "b", "c", "a", ""]);
  expect(ids({ sort: "title" })).toEqual(["pinned", "a", "b", "c", ""]);
});

it("filters by format and site together", () => {
  expect(ids({ format: "video" })).toEqual(["a"]);
  expect(ids({ format: "audio", site: "youtube" })).toEqual(["pinned", "b"]);
});
