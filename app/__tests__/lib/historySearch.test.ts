import { initI18n } from "../../i18n";
import type { HistoryEntry } from "../../lib/downloadHistory";
import { searchHistory } from "../../lib/historySearch";
import { displayTitle, UNKNOWN_TITLE } from "../../lib/title";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

initI18n("de");

function entry(title: string | null, uploader?: string): HistoryEntry {
  return {
    id: String(title),
    url: "https://youtu.be/abc",
    format: "audio",
    quality: "320",
    title,
    uploader,
    thumbnail: null,
    result: null,
    ext: "mp3",
    createdAt: 1,
    completedAt: 1,
  };
}

describe("searchHistory", () => {
  const entries = [entry("Halo", "Beyoncé"), entry(UNKNOWN_TITLE), entry(null)];

  it("returns everything for a blank query", () => {
    expect(searchHistory(entries, "  ")).toBe(entries);
  });

  it("finds words in title and channel, ignoring case and accents", () => {
    expect(searchHistory(entries, "BEYONCE halo")).toEqual([entries[0]]);
    expect(searchHistory(entries, "halo nobody")).toEqual([]);
  });

  it("searches what is shown: the translated fallback title, or the link", () => {
    expect(searchHistory(entries, "unbekannter")).toEqual([entries[1]]);
    expect(searchHistory(entries, "youtu.be")).toEqual([entries[2]]);
  });
});

describe("displayTitle", () => {
  it("translates only the fallback placeholder", () => {
    expect(displayTitle(UNKNOWN_TITLE)).toBe("Unbekannter Titel");
    expect(displayTitle("Halo")).toBe("Halo");
    expect(displayTitle(null)).toBeNull();
  });
});
