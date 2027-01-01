/** A fully-stubbed fake matching the native Ytdlp module's shape, for `jest.mock("../modules/ytdlp", ...)`. */
export function createNativeYtdlpMock() {
  return {
    initialize: jest.fn().mockResolvedValue(undefined),
    getState: jest
      .fn()
      .mockResolvedValue({ setup: { phase: "ready", message: "", messageParams: null, ytdlpVersion: null }, jobs: [] }),
    enqueue: jest.fn().mockResolvedValue("native-job-id"),
    getPlaylistInfo: jest.fn().mockResolvedValue({ title: "", entries: [], totalCount: null }),
    getVideoInfo: jest.fn().mockResolvedValue({ title: "Song", duration: 60, thumbnail: null, uploader: null }),
    cancelLookup: jest.fn().mockResolvedValue(undefined),
    cancel: jest.fn().mockResolvedValue(undefined),
    pause: jest.fn().mockResolvedValue(undefined),
    resume: jest.fn().mockResolvedValue(undefined),
    moveToFront: jest.fn().mockResolvedValue(undefined),
    removeIfFinished: jest.fn().mockResolvedValue(undefined),
    getDebugLogFile: jest.fn().mockResolvedValue("/cache/ytdlp-debug-log.txt"),
    getStorage: jest.fn().mockResolvedValue({ usedMB: 1, freeMB: 2 }),
    getLanguageName: jest.fn((tag: string, locale: string) => `${tag} in ${locale}`),
    getEngineStatus: jest.fn().mockResolvedValue({ version: "2026.12.12", updatedAt: null, error: null, errorParams: null }),
    updateEngine: jest.fn().mockResolvedValue({ version: "2026.12.31", updatedAt: 1, error: null, errorParams: null }),
    requestNotificationPermission: jest.fn().mockResolvedValue(true),
    saveToDownloads: jest.fn().mockResolvedValue("content://downloads/x"),
    saveThumbnail: jest.fn().mockResolvedValue("content://downloads/t"),
    getAutoSave: jest.fn().mockResolvedValue(false),
    setAutoSave: jest.fn().mockResolvedValue(undefined),
    pickDownloadsFolder: jest.fn().mockResolvedValue(null),
    getDownloadsFolderName: jest.fn().mockResolvedValue(null),
    resetDownloadsFolder: jest.fn().mockResolvedValue(undefined),
    importCookies: jest.fn().mockResolvedValue(undefined),
    hasCookies: jest.fn().mockResolvedValue(false),
    clearCookies: jest.fn().mockResolvedValue(undefined),
    getAppIcon: jest.fn().mockResolvedValue("scythe"),
    setAppIcon: jest.fn().mockResolvedValue(undefined),
    addListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
    removeAllListeners: jest.fn(),
  };
}
