import { Platform } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { useIncomingLink } from "../../hooks/useIncomingLink";

const LINK = "https://youtu.be/abc?t=5";
const page = { location: { hash: "", search: "", pathname: "/app/" }, history: { replaceState: jest.fn() } };
const listeners = new Map<string, () => void>();
const realOS = Platform.OS;

beforeEach(() => {
  Platform.OS = "web";
  Object.assign(globalThis, {
    window: Object.assign(globalThis.window ?? {}, page, {
      addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    }),
  });
  Object.assign(page.location, { hash: "", search: "" });
  page.history.replaceState.mockClear();
});
afterAll(() => void (Platform.OS = realOS));

it.each([
  ["the bookmark", { hash: `#link=${encodeURIComponent(LINK)}` }],
  ["the share menu", { search: `?link=&text=${encodeURIComponent(`Look at this: ${LINK}`)}` }],
])("takes the link from %s once", async (_name, location) => {
  Object.assign(page.location, location);
  const onLinks = jest.fn();
  await renderHook(() => useIncomingLink(onLinks));
  expect(onLinks.mock.calls).toEqual([[LINK]]);
  expect(page.history.replaceState).toHaveBeenCalledWith(null, "", "/app/");
});

it("takes another one while the page is open, and nothing that is no link", async () => {
  const onLinks = jest.fn();
  const { unmount } = await renderHook(() => useIncomingLink(onLinks));
  page.location.hash = "#link=javascript%3Aalert(1)";
  await act(async () => listeners.get("hashchange")!());
  expect(onLinks).not.toHaveBeenCalled();
  page.location.hash = `#link=${encodeURIComponent(LINK)}`;
  await act(async () => listeners.get("hashchange")!());
  expect(onLinks).toHaveBeenCalledWith(LINK);
  await unmount();
  expect(listeners.size).toBe(0);
});

it("does nothing in the app", async () => {
  Platform.OS = "android";
  await renderHook(() => useIncomingLink(jest.fn()));
  expect(listeners.size).toBe(0);
});
