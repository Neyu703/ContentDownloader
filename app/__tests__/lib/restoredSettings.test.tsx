import { act, renderHook } from "@testing-library/react-native";
import { announceRestoredSettings, useStoredSetting } from "../../lib/restoredSettings";

it("reads the setting at the start and after a restore, until it is gone", async () => {
  const load = jest.fn().mockResolvedValueOnce("old").mockResolvedValue("new");
  const apply = jest.fn();
  const { unmount } = await renderHook(() => useStoredSetting(load, apply));
  await act(async () => {});
  expect(apply).toHaveBeenLastCalledWith("old");
  await act(async () => announceRestoredSettings());
  expect(apply).toHaveBeenLastCalledWith("new");
  await unmount();
  announceRestoredSettings();
  expect(load).toHaveBeenCalledTimes(2);
});
