import { initI18n } from "../../i18n";
import { errorText } from "../../lib/errorText";

initI18n("de");

describe("errorText", () => {
  it.each([
    ["a plain error", new Error("disk full"), "disk full"],
    ["a native error, by its cause", new Error("Call to function 'Ytdlp.x' has been rejected.\n→ Caused by: disk full"), "disk full"],
    [
      "a translation key inside a native error",
      new Error("Rejected.\n→ Caused by: java.lang.IllegalStateException: errors.saveInsertFailed"),
      "Konnte keinen Downloads-Eintrag anlegen.",
    ],
    ["an unknown key", new Error("errors.neverHeardOf"), "errors.neverHeardOf"],
    ["something that is no error", "oops", "oops"],
  ])("explains %s", (_case, error, text) => {
    expect(errorText(error)).toBe(text);
  });
});
