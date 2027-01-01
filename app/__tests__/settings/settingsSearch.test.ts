import { searchSettings, type SearchEntry } from "../../settings/settingsSearch";

const entry = (id: string, label: string, ...keywords: string[]): SearchEntry => ({ id, label, keywords });
const ids = (entries: SearchEntry[], query: string) => searchSettings(entries, query).map((hit) => hit.id);

describe("searchSettings", () => {
  it("ranks the start of the label, of a word, the inside and then the keywords, else keeps the order", () => {
    const entries = [
      entry("keyword", "Anderes", "ton"),
      entry("inside", "Karton"),
      entry("word", "Neuer Ton"),
      entry("start", "Tonspur"),
      entry("second", "Tonband"),
      entry("none", "Bild"),
    ];
    expect(ids(entries, "ton")).toEqual(["start", "second", "word", "inside", "keyword"]);
  });

  it("needs every word of the query, wherever it stands", () => {
    const entries = [entry("both", "Nur im WLAN herunterladen", "mobile daten"), entry("one", "Zugriff im WLAN")];
    expect(ids(entries, "wlan daten")).toEqual(["both"]);
    expect(ids(entries, "nur im")).toEqual(["both"]);
    expect(ids(entries, "  ")).toEqual([]);
  });

  it("finds umlauts typed as such, without the dots or written out, and ß as ss", () => {
    const entries = [entry("delete", "Löschen"), entry("size", "Größe")];
    for (const query of ["löschen", "loschen", "loeschen", "LÖSCHEN"]) expect(ids(entries, query)).toEqual(["delete"]);
    for (const query of ["größe", "grosse", "groesse"]) expect(ids(entries, query)).toEqual(["size"]);
  });

  it("forgives one typo in a word of four letters or more, at the start of a word", () => {
    const entries = [entry("theme", "Farbthema", "dunkel"), entry("other", "Sprache")];
    for (const query of ["dunkle", "dnkel", "dunkkel", "dunkal", "farvthe", "frab"]) expect(ids(entries, query)).toEqual(["theme"]);
    expect(ids(entries, "farb dunkle")).toEqual(["theme"]);
    expect(ids(entries, "dnk")).toEqual([]);
    expect(ids(entries, "dakel")).toEqual([]);
    expect(ids(entries, "thema dunkelheiten")).toEqual([]);
  });

  it("looks inside keywords only for four letters or more, since short ones occur everywhere", () => {
    const entries = [entry("plaster", "Bild", "beton"), entry("sound", "Lautstärke", "musik ton")];
    expect(ids(entries, "ton")).toEqual(["sound"]);
    expect(ids(entries, "eton")).toEqual(["plaster"]);
  });

  it("offers typos only when nothing matches as typed", () => {
    const entries = [entry("near", "Bild"), entry("exact", "Wild")];
    expect(ids(entries, "wild")).toEqual(["exact"]);
  });
});
