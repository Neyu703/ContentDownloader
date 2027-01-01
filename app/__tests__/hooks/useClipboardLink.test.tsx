import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import { useClipboardLink } from "../../hooks/useClipboardLink";

const mockDownloader: { getLinkCopiedAt?: jest.Mock } = {};
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

let comeToFront: () => Promise<void>;
const remove = jest.fn();
let copiedAt: number;

beforeEach(() => {
  jest.clearAllMocks();
  // Each test copies something new.
  copiedAt = Date.now() - 1000 + Math.random();
  mockDownloader.getLinkCopiedAt = jest.fn().mockImplementation(async () => copiedAt);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    comeToFront = () => act(async () => (listener as () => void)());
    return { remove } as never;
  });
});

const open = (isEmpty = true) => renderHook(({ empty }: { empty: boolean }) => useClipboardLink(empty), { initialProps: { empty: isEmpty } });

it("offers a copied link once", async () => {
  const { result, unmount } = await open();
  expect(result.current.isOffered).toBe(true);
  await act(() => result.current.dismiss());
  expect(result.current.isOffered).toBe(false);
  await comeToFront();
  expect(result.current.isOffered).toBe(false);

  copiedAt += 1;
  await comeToFront();
  expect(result.current.isOffered).toBe(true);
  await unmount();
  expect(remove).toHaveBeenCalled();
});

it("takes a link that got into the field as settled", async () => {
  const { result, rerender } = await open();
  await rerender({ empty: false });
  expect(result.current.isOffered).toBe(false);
  await rerender({ empty: true });
  await comeToFront();
  expect(result.current.isOffered).toBe(false);
});

it.each([
  ["is none", async () => null],
  ["is an old one", async () => Date.now() - 2 * 60 * 60 * 1000],
  ["is no answer", async () => Promise.reject(new Error("no focus"))],
])("offers nothing when there %s", async (_what, answer) => {
  mockDownloader.getLinkCopiedAt!.mockImplementation(answer);
  expect((await open()).result.current.isOffered).toBe(false);
});

it("does nothing in a browser", async () => {
  delete mockDownloader.getLinkCopiedAt;
  expect((await open()).result.current.isOffered).toBe(false);
  expect(AppState.addEventListener).not.toHaveBeenCalled();
});

afterEach(() => jest.restoreAllMocks());
