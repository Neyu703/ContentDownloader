import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_FORMAT_PREFERENCE, loadFormatPreference, saveFormatPreference } from "../../downloader/formatPreference";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const store = (value: unknown) => AsyncStorage.setItem("contentdownloader.formatPreference", JSON.stringify(value));

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("format preference", () => {
  it("starts with MP3 320 and the best video quality", async () => {
    await expect(loadFormatPreference()).resolves.toEqual({ format: "audio", qualities: { audio: "320", video: "best" } });
  });

  it("keeps a quality for each format", async () => {
    const preference = { format: "video", qualities: { audio: "opus", video: "720" } } as const;
    await saveFormatPreference(preference);
    await expect(loadFormatPreference()).resolves.toEqual(preference);
  });

  it("takes over what versions up to 1.14.14 stored", async () => {
    await store({ format: "video", quality: "720" });
    await expect(loadFormatPreference()).resolves.toEqual({ format: "video", qualities: { audio: "320", video: "720" } });
  });

  it.each([
    ["an unknown quality", { format: "audio", qualities: { audio: "720", video: "480" } }, { audio: "320", video: "480" }],
    ["a quality of the wrong type", { format: "audio", quality: 3 }, { audio: "320", video: "best" }],
    ["unusable qualities", { format: "audio", qualities: null }, { audio: "320", video: "best" }],
  ])("replaces %s with the default", async (_description, stored, qualities) => {
    await store(stored);
    await expect(loadFormatPreference()).resolves.toEqual({ format: "audio", qualities });
  });

  it.each([42, null, { format: "pdf", quality: "320" }])("falls back completely for %j", async (stored) => {
    await store(stored);
    await expect(loadFormatPreference()).resolves.toEqual(DEFAULT_FORMAT_PREFERENCE);
  });

  it("falls back for something that is no JSON", async () => {
    await AsyncStorage.setItem("contentdownloader.formatPreference", "not json");
    await expect(loadFormatPreference()).resolves.toEqual(DEFAULT_FORMAT_PREFERENCE);
  });
});
