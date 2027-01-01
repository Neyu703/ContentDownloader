import i18n, { initI18n } from "../../i18n";
import { timeAgo } from "../../lib/timeAgo";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

it.each([
  [0, "gerade eben"],
  [60_000, "vor 1 Minute"],
  [2 * 3600_000, "vor 2 Stunden"],
  [3 * 86400_000, "vor 3 Tagen"],
])("says %s ms as %s", (passed, text) => {
  expect(timeAgo(i18n.t, 1000, 1000 + passed)).toBe(text);
});
