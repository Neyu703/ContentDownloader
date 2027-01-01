import { act, render } from "@testing-library/react-native";
import { AppState, Platform, Vibration } from "react-native";
import { JobAnnouncer } from "../../downloader/JobAnnouncer";
import { loadDownloadOptions } from "../../downloader/downloadOptions";
import type { JobState } from "../../downloader/types";
import { initI18n } from "../../i18n";
import { announce } from "../../lib/announce";

initI18n("de");

let push: (jobs: JobState[]) => void;
jest.mock("../../downloader", () => ({
  downloader: {
    subscribe: (listener: typeof push) => {
      push = listener;
      return () => {};
    },
  },
}));
jest.mock("../../downloader/downloadOptions", () => ({ loadDownloadOptions: jest.fn() }));
jest.mock("../../lib/announce", () => ({ announce: jest.fn(), prepareAnnouncements: jest.fn() }));

const job = (id: string, phase: JobState["phase"], overrides: Partial<JobState> = {}) => ({ id, phase, title: id, ...overrides }) as JobState;
const initialOS = Platform.OS;

beforeEach(async () => {
  Platform.OS = "android";
  AppState.currentState = "active";
  jest.mocked(loadDownloadOptions).mockResolvedValue({ isVibrating: true } as never);
  jest.mocked(announce).mockClear();
  jest.spyOn(Vibration, "vibrate").mockReset();
  await render(<JobAnnouncer />);
});
afterEach(() => {
  Platform.OS = initialOS;
});

const report = (...jobs: JobState[]) => act(async () => push(jobs));
const said = () => jest.mocked(announce).mock.calls.flat();

it("names what starts and ends, and buzzes only at an end", async () => {
  await report();
  await report(job("Song", "queued"), job("x", "queued", { title: null }));
  expect(said()).toEqual(["Song: Download gestartet", "Download: Download gestartet"]);
  expect(Vibration.vibrate).not.toHaveBeenCalled();

  await report(job("Song", "done"), job("x", "downloading"));
  expect(said().at(-1)).toBe("Song: fertig");
  expect(Vibration.vibrate).toHaveBeenLastCalledWith([0, 40]);

  await report(job("Song", "done"), job("x", "error"));
  expect(said().at(-1)).toBe("x: fehlgeschlagen");
  expect(Vibration.vibrate).toHaveBeenLastCalledWith([0, 60, 90, 60]);
});

it("names a playlist as a whole, also when only a part of it has worked", async () => {
  const entry = (id: string, phase: JobState["phase"], groupTitle: string | null) => job(id, phase, { groupId: "g", groupTitle });
  await report(entry("a", "queued", "Mix"), entry("b", "queued", "Mix"));
  await report(entry("a", "done", "Mix"), entry("b", "error", "Mix"));
  expect(said()).toEqual(["Mix: 1 fertig, 1 fehlgeschlagen"]);
  await report(entry("a", "queued", null), entry("b", "queued", null));
  expect(said().at(-1)).toBe("Playlist: Download gestartet");
});

it.each([
  ["switched off", () => jest.mocked(loadDownloadOptions).mockResolvedValue({ isVibrating: false } as never)],
  ["in the background", () => void (AppState.currentState = "background")],
  ["in a browser", () => void (Platform.OS = "web")],
])("does not buzz %s", async (_when, prepare) => {
  prepare();
  await report(job("a", "queued"));
  await report(job("a", "done"));
  expect(said()).toEqual(["a: fertig"]);
  expect(Vibration.vibrate).not.toHaveBeenCalled();
});
