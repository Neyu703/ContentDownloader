import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendHistoryEntries } from "../../lib/downloadHistory";
import { loadKnownMedia, mediaKey } from "../../lib/mediaKey";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

beforeEach(() => AsyncStorage.clear());

it.each([
  "https://www.youtube.com/watch?v=abc",
  "youtube.com/watch?t=5&v=abc&list=x",
  "https://m.youtube.com/watch?v=abc",
  "https://youtu.be/abc?si=tracking",
  "https://youtube.com/shorts/abc",
  "https://www.youtube.com/embed/abc/",
])("knows %s as the same video", (url) => {
  expect(mediaKey(url)).toBe("youtube:abc");
});

it("ignores tracking on known sites, but keeps the query elsewhere", () => {
  expect(mediaKey("https://soundcloud.com/a/b/?utm=1")).toBe("soundcloud:/a/b");
  expect(mediaKey("https://www.example.com/play?id=1")).toBe("example.com/play?id=1");
  expect(mediaKey("https://youtube.com/@channel")).toBe("youtube:/@channel");
  expect(mediaKey("http://")).toBe("http://");
});

it("maps every video of the history to its latest entry", async () => {
  const entry = { url: "https://youtu.be/a", format: "audio", quality: "320", title: null, thumbnail: null, result: null, ext: "mp3", createdAt: 0 } as const;
  await appendHistoryEntries([
    { ...entry, id: "old", completedAt: 1 },
    { ...entry, id: "new", url: "https://youtube.com/watch?v=a", completedAt: 2 },
    { ...entry, id: "part", clip: { start: 0, end: 5 }, completedAt: 3 },
  ]);
  const known = await loadKnownMedia();
  expect([...known.keys()]).toEqual(["youtube:a"]);
  expect(known.get("youtube:a")!.id).toBe("new");
});

it.each([
  ["https://www.facebook.com/watch?v=1", "https://www.facebook.com/watch?v=2"],
  ["https://www.facebook.com/story.php?story_fbid=1&id=9", "https://www.facebook.com/story.php?story_fbid=2&id=9"],
  ["https://m.facebook.com/photo.php?fbid=1", "https://m.facebook.com/photo.php?fbid=2"],
  ["https://one.bandcamp.com/track/song", "https://two.bandcamp.com/track/song"],
])("tells %s from %s", (first, second) => {
  expect(mediaKey(first)).not.toBe(mediaKey(second));
});

it("still leaves out what only tracks a Facebook video", () => {
  expect(mediaKey("https://facebook.com/watch/?mibextid=x&v=1")).toBe(mediaKey("https://m.facebook.com/watch?v=1"));
});
