import { inAudioLanguage, listAudioLanguages, shortenLanguageTag } from "../../lib/audioLanguages";

const video = { vcodec: "avc1", acodec: "none", language: null };
const sound = (language: string | null, language_preference?: number) => ({ vcodec: "none", acodec: "opus", language, language_preference });

describe("listAudioLanguages", () => {
  it("names each once, the original first", () => {
    expect(listAudioLanguages([sound("de", -1), sound("en-US", 10), sound("en-US", 9), sound("fr"), sound(null), video])).toEqual(["en-US", "de", "fr"]);
  });

  it("is empty without a choice", () => {
    expect(listAudioLanguages()).toEqual([]);
    expect(listAudioLanguages([sound("en", 10), video])).toEqual([]);
  });
});

it("leaves the sound in one language, and everything if none is given", () => {
  const formats = [sound("de"), sound("en"), video];
  expect(inAudioLanguage(formats, "de")).toEqual([formats[0], video]);
  expect(inAudioLanguage(formats, null)).toBe(formats);
  expect(inAudioLanguage(undefined, "de")).toBeUndefined();
});

it("leaves out a region that tells nothing apart", () => {
  const tags = ["en-US", "es-ES", "es-419"];
  expect(tags.map((tag) => shortenLanguageTag(tag, tags))).toEqual(["en", "es-ES", "es-419"]);
});
