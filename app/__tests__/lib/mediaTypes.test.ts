import { imageExtension, isMediaExt, mimeTypeForExt } from "../../lib/format";

it("knows every audio and video type", () => {
  expect(["mp3", "m4a", "opus", "flac", "mp4"].every(isMediaExt)).toBe(true);
  expect(isMediaExt("toString")).toBe(false);
  expect(isMediaExt(null)).toBe(false);
  expect(mimeTypeForExt("opus")).toBe("audio/ogg");
  expect(mimeTypeForExt(null)).toBe("audio/mpeg");
});

it.each([
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/jpeg", "jpg"],
])("names %s files .%s", (type, extension) => {
  expect(imageExtension(type)).toBe(extension);
});
