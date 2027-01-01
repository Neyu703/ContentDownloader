import { AppState, Linking, Platform } from "react-native";
import * as Clipboard from "expo-clipboard";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { useWidgetLink } from "../../hooks/useWidgetLink";

jest.mock("expo-clipboard", () => ({ getStringAsync: jest.fn() }));

const originalOS = Platform.OS;
let open: (address: string) => Promise<void>;
let focus: () => Promise<void>;
const removeUrl = jest.fn();
const removeFocus = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = "android";
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
  jest.spyOn(Linking, "addEventListener").mockImplementation((_type, listener) => {
    open = (url) => act(async () => listener({ url }));
    return { remove: removeUrl } as never;
  });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    focus = () => act(async () => listener("active"));
    return { remove: removeFocus };
  });
});
afterEach(() => {
  Platform.OS = originalOS;
  jest.restoreAllMocks();
});

it("hands over the clipboard when the widget starts the app, once it has the focus", async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue("reaper://paste");
  jest.mocked(Clipboard.getStringAsync).mockResolvedValueOnce("").mockResolvedValueOnce("https://youtu.be/x");
  const onPaste = jest.fn();
  await renderHook(() => useWidgetLink(onPaste));
  await waitFor(() => expect(Clipboard.getStringAsync).toHaveBeenCalledTimes(1));
  expect(onPaste).not.toHaveBeenCalled();
  await focus();
  expect(onPaste.mock.calls).toEqual([["https://youtu.be/x"]]);
  await focus();
  expect(onPaste).toHaveBeenCalledTimes(1);
});

it("hands over at once in an app that is open, and says so when there is nothing", async () => {
  const onPaste = jest.fn();
  const { unmount } = await renderHook(() => useWidgetLink(onPaste));
  jest.mocked(Clipboard.getStringAsync).mockResolvedValueOnce("text");
  await open("reaper://paste");
  expect(onPaste).toHaveBeenCalledWith("text");
  jest.mocked(Clipboard.getStringAsync).mockResolvedValue("");
  await open("reaper://paste");
  await focus();
  expect(onPaste).toHaveBeenLastCalledWith("");
  await unmount();
  expect(removeUrl).toHaveBeenCalled();
  expect(removeFocus).toHaveBeenCalled();
});

it("leaves every other address and the web alone", async () => {
  await renderHook(() => useWidgetLink(jest.fn()));
  await open("reaper://else");
  expect(Clipboard.getStringAsync).not.toHaveBeenCalled();
  jest.mocked(Linking.addEventListener).mockClear();
  Platform.OS = "web";
  await renderHook(() => useWidgetLink(jest.fn()));
  expect(Linking.addEventListener).not.toHaveBeenCalled();
});
