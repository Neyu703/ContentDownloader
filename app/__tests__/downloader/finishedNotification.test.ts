import { notifyFinished, requestFinishedNotifications } from "../../downloader/finishedNotification";
import type { JobState } from "../../downloader/types";
import { initI18n } from "../../i18n";

initI18n("de");

function job(overrides: Partial<JobState> = {}): JobState {
  return {
    id: "j1",
    url: "https://youtu.be/abc",
    format: "audio",
    quality: "320",
    phase: "done",
    title: "Halo",
    progress: 100,
    etaSeconds: null,
    lastLine: "",
    result: null,
    ext: "mp3",
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

const globals = globalThis as unknown as { Notification?: unknown; document?: unknown };
const created = jest.fn();
const requestPermission = jest.fn().mockRejectedValue(new Error("blocked"));

function setUp(permission: string, visibilityState = "hidden") {
  globals.Notification = Object.assign(
    function Notification(title: string, options: unknown) {
      created(title, options);
    },
    { permission, requestPermission }
  );
  globals.document = { visibilityState };
}

const originalDocument = globals.document;

afterEach(() => {
  jest.clearAllMocks();
  delete globals.Notification;
  globals.document = originalDocument;
});

describe("requestFinishedNotifications", () => {
  it("does nothing without the API or once the user has decided", () => {
    requestFinishedNotifications();
    setUp("denied");
    requestFinishedNotifications();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("asks while undecided and ignores a failure", () => {
    setUp("default");
    requestFinishedNotifications();
    expect(requestPermission).toHaveBeenCalled();
  });

  it("copes with the old callback form, which returns no promise", () => {
    setUp("default");
    requestPermission.mockReturnValueOnce(undefined);
    expect(() => requestFinishedNotifications()).not.toThrow();
  });
});

describe("notifyFinished", () => {
  it("stays quiet without the API, without permission or while the page is visible", () => {
    notifyFinished(job(), []);
    setUp("denied");
    notifyFinished(job(), []);
    setUp("granted", "visible");
    notifyFinished(job(), []);
    expect(created).not.toHaveBeenCalled();
  });

  it("names the finished download, falling back to its link", () => {
    setUp("granted");
    notifyFinished(job(), []);
    notifyFinished(job({ title: null }), []);
    expect(created).toHaveBeenNthCalledWith(1, "Download fertig", { body: "Halo", tag: "j1" });
    expect(created).toHaveBeenNthCalledWith(2, "Download fertig", { body: "https://youtu.be/abc", tag: "j1" });
  });

  it("announces a playlist once, when its last job has ended", () => {
    setUp("granted");
    const last = job({ groupId: "g", groupTitle: "Mix" });
    notifyFinished(last, [last, job({ id: "j2", groupId: "g", phase: "downloading" })]);
    expect(created).not.toHaveBeenCalled();
    notifyFinished(last, [last, job({ id: "j2", groupId: "g", phase: "error" }), job({ id: "j3", phase: "queued" })]);
    expect(created).toHaveBeenCalledWith("Playlist fertig", { body: "Mix", tag: "g" });
  });

  it("survives a browser that only allows service worker notifications", () => {
    setUp("granted");
    created.mockImplementationOnce(() => {
      throw new TypeError("Illegal constructor");
    });
    expect(() => notifyFinished(job(), [])).not.toThrow();
  });
});
