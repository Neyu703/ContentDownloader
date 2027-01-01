import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { BookmarkletSheet } from "../../components/BookmarkletSheet";
import { initI18n } from "../../i18n";
import { bookmarkletFor, setBookmarklet } from "../../lib/bookmarklet";

initI18n("de");
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../lib/bookmarklet", () => ({ ...jest.requireActual("../../lib/bookmarklet"), setBookmarklet: jest.fn() }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));

const ADDRESS = "https://example.com/app/";

it("hands the address of the open page over behind the #", () => {
  const open = jest.fn();
  new Function("open", "location", bookmarkletFor(ADDRESS).replace("javascript:", ""))(open, { href: "https://youtu.be/a?b=c&d" });
  expect(open).toHaveBeenCalledWith(`${ADDRESS}#link=https%3A%2F%2Fyoutu.be%2Fa%3Fb%3Dc%26d`, "reaper");
});

it("gives a link that is there the address", () => {
  const { setBookmarklet: original } = jest.requireActual<typeof import("../../lib/bookmarklet")>("../../lib/bookmarklet");
  const link = { setAttribute: jest.fn() };
  original(link, "javascript:x");
  original(null, "javascript:x");
  expect(link.setAttribute.mock.calls).toEqual([["href", "javascript:x"]]);
});

it("offers the bookmark for dragging and for copying", async () => {
  Object.assign(globalThis, { window: Object.assign(globalThis.window ?? {}, { location: { origin: "https://example.com", pathname: "/app/" } }) });
  await render(<BookmarkletSheet isOpen onClose={jest.fn()} />);
  expect(setBookmarklet).toHaveBeenCalledWith(expect.anything(), bookmarkletFor(ADDRESS));
  const bookmark = screen.getByText("An Reaper senden");
  const event = { preventDefault: jest.fn() };
  await fireEvent.press(bookmark, event);
  expect(event.preventDefault).toHaveBeenCalled();

  await fireEvent.press(screen.getByText("Adresse kopieren"));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(bookmarkletFor(ADDRESS));
  expect(screen.getByText("Kopiert.")).toBeTruthy();
});
