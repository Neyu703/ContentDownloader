import { act, renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";
import { useUpdateDownload } from "../../hooks/useUpdateDownload";

const mockGetEngineStatus = jest.fn();
jest.mock("../../downloader", () => ({ downloader: { getEngineStatus: () => mockGetEngineStatus() } }));

const usual = Platform.OS;
afterEach(() => {
  Platform.OS = usual;
});

it.each([
  ["setup", { isInstalled: true }],
  [null, { isInstalled: false }],
  [null, {}],
])("in a browser is %s when the server says %j", async (expected, status) => {
  Platform.OS = "web";
  mockGetEngineStatus.mockResolvedValue(status);
  const { result } = await renderHook(useUpdateDownload);
  await act(async () => {});
  expect(result.current).toBe(expected);
});

it("is nothing without a server", async () => {
  Platform.OS = "web";
  mockGetEngineStatus.mockRejectedValue(new Error("offline"));
  const { result } = await renderHook(useUpdateDownload);
  await act(async () => {});
  expect(result.current).toBeNull();
});

it("is the APK on Android, without asking", async () => {
  Platform.OS = "android";
  mockGetEngineStatus.mockClear();
  const { result } = await renderHook(useUpdateDownload);
  expect(result.current).toBe("apk");
  expect(mockGetEngineStatus).not.toHaveBeenCalled();
});
