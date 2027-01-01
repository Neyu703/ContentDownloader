import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { Subscription } from "../../downloader/types";
import { initI18n } from "../../i18n";
import { SubscriptionsPage } from "../../settings/SubscriptionsPage";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const mockDownloader = {
  getSubscriptions: jest.fn(),
  follow: jest.fn(),
  unfollow: jest.fn(),
  changeSubscription: jest.fn(),
  checkSubscription: jest.fn(),
};
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

const subscription = (more: Partial<Subscription> = {}): Subscription => ({
  id: "a",
  url: "u",
  title: "Channel",
  format: "audio",
  quality: "320",
  isPaused: false,
  checkedAt: Date.now(),
  foundCount: 0,
  ...more,
});
const listOf = (...subscriptions: Subscription[]) => ({ subscriptions, folder: null });

beforeEach(() => jest.clearAllMocks());

it("follows a link and then shows what is followed", async () => {
  mockDownloader.getSubscriptions.mockResolvedValue(listOf());
  mockDownloader.follow.mockResolvedValue(listOf(subscription()));
  await render(<SubscriptionsPage />);
  expect(await screen.findByText("Du folgst noch nichts")).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText("Link zum Kanal oder zur Playlist"), " https://youtube.com/@x ");
  await fireEvent.press(screen.getByText("Folgen"));

  expect(mockDownloader.follow).toHaveBeenCalledWith("https://youtube.com/@x", "audio", "320");
  expect(await screen.findByText("Channel")).toBeTruthy();
});

it("keeps the link and says why following failed", async () => {
  mockDownloader.getSubscriptions.mockResolvedValue({ subscriptions: [], folder: "/kept" });
  mockDownloader.follow.mockRejectedValue(new Error("errors.alreadyFollowed"));
  await render(<SubscriptionsPage />);
  expect(await screen.findByText(/\/kept/)).toBeTruthy();

  const field = screen.getByLabelText("Link zum Kanal oder zur Playlist");
  await fireEvent.changeText(field, "x");
  await fireEvent(field, "submitEditing");

  expect(await screen.findByText("Dem folgst du schon.")).toBeTruthy();
  expect(field.props.value).toBe("x");
});

it("offers to try again when the list can't be loaded", async () => {
  mockDownloader.getSubscriptions.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(listOf());
  await render(<SubscriptionsPage />);
  expect(await screen.findByText("offline")).toBeTruthy();
  await fireEvent.press(screen.getByText("Erneut versuchen"));
  expect(await screen.findByText("Du folgst noch nichts")).toBeTruthy();
});

it("checks, pauses, changes and unfollows", async () => {
  const followed = subscription({ foundCount: 2, errorKey: "errors.alreadyFollowed" });
  mockDownloader.getSubscriptions.mockResolvedValue(listOf(followed, subscription({ id: "b", title: "Other", isPaused: true, checkedAt: null })));
  for (const change of [mockDownloader.checkSubscription, mockDownloader.changeSubscription, mockDownloader.unfollow]) {
    change.mockResolvedValue(listOf(followed));
  }
  await render(<SubscriptionsPage />);
  expect(await screen.findByText(/geprüft gerade eben · 2 neue/)).toBeTruthy();
  expect(screen.getByText("Pausiert")).toBeTruthy();

  await act(async () => void (await fireEvent.press(screen.getByText("Fortsetzen"))));
  expect(mockDownloader.changeSubscription).toHaveBeenLastCalledWith("b", { isPaused: false });
  await act(async () => void (await fireEvent.press(screen.getByText("Jetzt prüfen"))));
  expect(mockDownloader.checkSubscription).toHaveBeenCalledWith("a");
  await act(async () => void (await fireEvent.press(screen.getByText("Pausieren"))));
  expect(mockDownloader.changeSubscription).toHaveBeenLastCalledWith("a", { isPaused: true });

  await fireEvent.press(screen.getByText("Ändern"));
  await act(async () => void (await fireEvent.press(screen.getByText("Video (MP4)"))));
  expect(mockDownloader.changeSubscription).toHaveBeenLastCalledWith("a", { format: "video", quality: "best" });
  await fireEvent.press(screen.getByLabelText(/Qualität/));
  await act(async () => void (await fireEvent.press(screen.getByText("MP3 128 kbps · Standard"))));
  expect(mockDownloader.changeSubscription).toHaveBeenLastCalledWith("a", { format: "audio", quality: "128" });
  await act(async () => void (await fireEvent.press(screen.getByText("Entfolgen"))));
  expect(mockDownloader.unfollow).toHaveBeenCalledWith("a");
});

it("closes the choices without changing anything", async () => {
  mockDownloader.getSubscriptions.mockResolvedValue(listOf(subscription()));
  await render(<SubscriptionsPage />);
  await fireEvent.press(await screen.findByText("Ändern"));
  await act(async () => void (await fireEvent.press(screen.getByLabelText("Schließen"))));
  expect(mockDownloader.changeSubscription).not.toHaveBeenCalled();
});
