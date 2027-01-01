import { composeFileName, type NamedMedia } from "../../lib/fileName";

const video: NamedMedia = { title: "Song", uploader: "Band", uploadDate: "20261224", format: "video", quality: "best", resolution: 1080 };

it("joins the parts in their order", () => {
  expect(composeFileName(["channel", "title", "date", "quality"], video)).toBe("Band - Song - 2026-12-24 - 1080p");
  expect(composeFileName(["title"], video)).toBe("Song");
});

it.each([
  [{ format: "audio", quality: "320" }, "320 kbps"],
  [{ format: "audio", quality: "opus" }, "OPUS"],
  [{ quality: "720", resolution: null }, "720p"],
  // Nobody knows how good the best one was, so the title has to do.
  [{ quality: "best", resolution: null }, "Song"],
] as const)("names the quality of %o %s", (media, name) => {
  expect(composeFileName(["quality"], { ...video, ...media })).toBe(name);
});

it("leaves out what is unknown", () => {
  expect(composeFileName(["channel", "date", "title"], { ...video, uploader: null, uploadDate: undefined })).toBe("Song");
});

it("puts the place in the playlist in front", () => {
  expect(composeFileName(["title"], { ...video, position: "03" })).toBe("03 - Song");
});
