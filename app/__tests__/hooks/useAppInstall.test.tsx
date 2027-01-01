import { act, renderHook } from "@testing-library/react-native";

const listeners = new Map<string, (event?: unknown) => void>();

function load(os: string) {
  listeners.clear();
  Object.assign(globalThis, {
    window: Object.assign(globalThis.window ?? {}, { addEventListener: (type: string, listener: () => void) => listeners.set(type, listener) }),
  });
  let hook!: typeof import("../../hooks/useAppInstall");
  const react = jest.requireActual<typeof import("react")>("react");
  jest.isolateModules(() => {
    jest.doMock("react", () => react);
    jest.doMock("react-native", () => ({ Platform: { OS: os } }));
    hook = require("../../hooks/useAppInstall");
  });
  return hook.useAppInstall;
}

it("offers the installation once the browser does, and only once", async () => {
  const useAppInstall = load("web");
  const { result, unmount } = await renderHook(() => useAppInstall());
  expect(result.current).toBeNull();
  const event = { prompt: jest.fn().mockResolvedValue({}) };
  await act(async () => listeners.get("beforeinstallprompt")!(event));
  await act(async () => result.current!());
  expect(event.prompt).toHaveBeenCalledTimes(1);
  expect(result.current).toBeNull();

  await act(async () => listeners.get("beforeinstallprompt")!(event));
  expect(result.current).not.toBeNull();
  await act(async () => listeners.get("appinstalled")!());
  expect(result.current).toBeNull();
  await unmount();
});

it("asks for nothing in the app", () => {
  load("android");
  expect(listeners.size).toBe(0);
});
