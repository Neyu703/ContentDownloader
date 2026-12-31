import { Linking } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ServerNotice } from "../../components/ServerNotice";
import { initI18n } from "../../i18n";
import { de } from "../../i18n/locales/de";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const texts = de.serverNotice;

afterEach(() => jest.restoreAllMocks());

it("shows nothing while checking and nothing once the server answers", async () => {
  let answer!: (reachable: boolean) => void;
  const checkServer = jest.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
  await render(<ServerNotice checkServer={checkServer} />);
  expect(screen.queryByText(texts.title)).toBeNull();
  await act(async () => answer(true));
  expect(screen.queryByText(texts.title)).toBeNull();
});

it("shows the notice, checks again and disappears when the server answers", async () => {
  let answer!: (reachable: boolean) => void;
  const checkServer = jest.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
  await render(<ServerNotice checkServer={checkServer} />);
  await act(async () => answer(false));
  expect(screen.getByText(texts.title)).toBeTruthy();

  await fireEvent.press(screen.getByText(texts.checkAgain));
  expect(screen.getByText(texts.checking)).toBeTruthy();
  await act(async () => answer(true));
  await waitFor(() => expect(screen.queryByText(texts.title)).toBeNull());
  expect(checkServer).toHaveBeenCalledTimes(2);
});

it("links to the README section and the APK", async () => {
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await render(<ServerNotice checkServer={jest.fn().mockResolvedValue(false)} />);
  await fireEvent.press(await screen.findByText(texts.howTo));
  await fireEvent.press(screen.getByText(texts.apk));
  expect(openURL.mock.calls).toEqual([
    ["https://github.com/Neyu703/Reaper#use-it-in-the-browser"],
    ["https://github.com/Neyu703/Reaper/releases/latest"],
  ]);
});
