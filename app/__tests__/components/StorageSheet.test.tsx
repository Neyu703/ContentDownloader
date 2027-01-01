import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StorageSheet } from "../../components/StorageSheet";
import { initI18n } from "../../i18n";

initI18n("de");

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

let pushJobs: (jobs: object[]) => void;
const mockDownloader: Record<string, jest.Mock> = {
  subscribe: jest.fn((listener: typeof pushJobs) => {
    pushJobs = listener;
    return jest.fn();
  }),
  removeJob: jest.fn(),
  getStorage: jest.fn(),
};
jest.mock("../../downloader", () => ({
  get downloader() {
    return mockDownloader;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockDownloader.getStorage.mockResolvedValue({ usedMB: 2048, freeMB: 12 });
});

it("asks for nothing while it is closed", async () => {
  await render(<StorageSheet isOpen={false} onClose={jest.fn()} />);
  expect(mockDownloader.getStorage).not.toHaveBeenCalled();
});

it("deletes the ended downloads after a second tap and measures again", async () => {
  await render(<StorageSheet isOpen onClose={jest.fn()} />);
  expect(await screen.findByText("2.00 GB")).toBeTruthy();
  expect(screen.getByText("12.0 MB")).toBeTruthy();
  expect(screen.queryByText(/löschen/)).toBeNull();

  await act(async () => pushJobs([{ id: "a", phase: "done" }, { id: "b", phase: "error" }, { id: "c", phase: "downloading" }]));
  await fireEvent.press(screen.getByText("2 beendete Downloads löschen"));
  expect(mockDownloader.removeJob).not.toHaveBeenCalled();
  expect(screen.getByText(/ist danach weg/)).toBeTruthy();

  await fireEvent.press(screen.getByText("Wirklich löschen"));
  expect(mockDownloader.removeJob.mock.calls).toEqual([["a"], ["b"]]);

  mockDownloader.getStorage.mockResolvedValue({ usedMB: 0, freeMB: 2060 });
  await act(async () => pushJobs([{ id: "c", phase: "downloading" }]));
  expect(await screen.findByText("2.01 GB")).toBeTruthy();
});

it("removes ended downloads on their own only once the user wants that", async () => {
  Object.assign(mockDownloader, { getKeepDays: jest.fn().mockResolvedValue(0), setKeepDays: jest.fn().mockResolvedValue(undefined) });
  await render(<StorageSheet isOpen onClose={jest.fn()} />);
  expect(await screen.findByText(/bis du sie entfernst/)).toBeTruthy();
  await fireEvent.press(screen.getByText("30 Tage"));
  expect(mockDownloader.setKeepDays).toHaveBeenCalledWith(30);
  expect(screen.getByText(/^Nach 30 Tagen verschwinden sie/)).toBeTruthy();
  delete mockDownloader.getKeepDays;
});

it("says so if it can't be measured", async () => {
  mockDownloader.getStorage.mockRejectedValue(new Error("no server"));
  await render(<StorageSheet isOpen onClose={jest.fn()} />);
  expect(await screen.findByText(/no server/)).toBeTruthy();
  expect(screen.getAllByText("–")).toHaveLength(2);
});
