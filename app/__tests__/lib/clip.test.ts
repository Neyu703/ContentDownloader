import { clipTitle, isClipRange, parseClip, parseTime } from "../../lib/clip";

it.each([
  ["65", 65],
  ["1:05", 65],
  [" 1:02:03 ", 3723],
  ["1:05,5", 65.5],
  ["1.5:05", null],
  ["1:02:03:04", null],
  ["abc", null],
  ["", null],
])("reads %j as %s seconds", (text, seconds) => {
  expect(parseTime(text)).toBe(seconds);
});

it.each([
  ["0:10", "0:20", { start: 10, end: 20 }],
  ["0:10", "0:30", { start: 10, end: 30 }],
  ["0:10", "0:31", null],
  ["0:20", "0:10", null],
  ["x", "0:10", null],
  ["0:10", "x", null],
])("takes the part from %s to %s of 29.6 seconds as %j", (from, to, clip) => {
  expect(parseClip(from, to, 29.6)).toEqual(clip);
});

it("names a part after its times", () => {
  expect(clipTitle("Song", { start: 11, end: 40 })).toBe("Song (0:11–0:40)");
  expect(clipTitle("Song", null)).toBe("Song");
});

it("knows a part when it sees one", () => {
  expect([{ start: 0, end: 1 }, { start: 1, end: 1 }, { start: -1, end: 1 }, { start: 0 }, { end: 1 }, null].map(isClipRange)).toEqual([true, false, false, false, false, false]);
});
