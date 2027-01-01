import type { JobState } from "../../downloader/types";
import { splitTitle, wholeOf } from "../../lib/tracks";

it.each([
  ["Band - Song", { artist: "Band", title: "Song" }],
  ["Band – Song - Live", { artist: "Band", title: "Song - Live" }],
  ["Well-known", null],
  ["- Song", null],
  ["", null],
])("splits %j", (title, halves) => {
  expect(splitTitle(title)).toEqual(halves);
});

it("leads from a track back to the whole, and leaves other downloads alone", () => {
  const entry = { id: "a", title: "One", groupId: "g", groupTitle: "Mix", playlistPosition: "1", duration: 5 } as JobState;
  expect(wholeOf(entry)).toBe(entry);
  expect(wholeOf({ ...entry, splitChapters: true })).toMatchObject({ id: "g", title: "Mix", groupId: null, groupTitle: null, playlistPosition: null, duration: null });
  expect(wholeOf({ ...entry, splitChapters: true, groupTitle: undefined }).title).toBeNull();
});
