import { render } from "@testing-library/react-native";
import { SubscriptionWatcher } from "../../downloader/SubscriptionWatcher";

const mockDownloader: { syncSubscriptions?: jest.Mock } = {};
jest.mock("../../downloader/index", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

afterEach(() => jest.useRealTimers());

it("asks every minute for new downloads, where there is a server", async () => {
  jest.useFakeTimers();
  mockDownloader.syncSubscriptions = jest.fn().mockRejectedValue(new Error("offline"));
  const { unmount } = await render(<SubscriptionWatcher />);
  await jest.advanceTimersByTimeAsync(60_000);
  await unmount();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(mockDownloader.syncSubscriptions).toHaveBeenCalledTimes(2);
});

it("does nothing in the app", async () => {
  delete mockDownloader.syncSubscriptions;
  const { toJSON } = await render(<SubscriptionWatcher />);
  expect(toJSON()).toBeNull();
});
