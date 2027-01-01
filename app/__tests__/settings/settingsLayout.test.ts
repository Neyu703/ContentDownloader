import { de } from "../../i18n/locales/de";
import { en } from "../../i18n/locales/en";
import { ADVANCED_GROUPS, MAIN_GROUPS, type RowId } from "../../settings/settingsLayout";

const placed = [...MAIN_GROUPS, ...ADVANCED_GROUPS].flatMap((group) => group.rows);

// Typed, so that tsc rejects a RowId without keywords; their keys are then the list of all rows.
const keywords: Record<RowId, string>[] = [de.settingsSearch.keywords, en.settingsSearch.keywords];

it("places every row exactly once", () => {
  expect([...placed].sort()).toEqual(Object.keys(keywords[0]).sort());
});

it("has words to search for each row in both languages", () => {
  for (const words of keywords) {
    for (const id of placed) expect(words[id]).toMatch(/\S/);
  }
});
