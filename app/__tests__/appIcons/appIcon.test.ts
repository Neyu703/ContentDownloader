import { loadAppIcon, saveAppIcon, showSavedAppIcon } from "../../appIcons/appIcon";
import Ytdlp from "../../modules/ytdlp";

jest.mock("../../modules/ytdlp", () => ({
  __esModule: true,
  default: require("../../__mocks__/nativeYtdlp").createNativeYtdlpMock(),
}));

describe("app icon on Android", () => {
  it("is read from and switched in the native module", async () => {
    jest.mocked(Ytdlp.getAppIcon).mockResolvedValueOnce("raven_moon");
    await expect(loadAppIcon()).resolves.toBe("raven_moon");
    await saveAppIcon("skull_rage");
    expect(Ytdlp.setAppIcon).toHaveBeenCalledWith("skull_rage");
  });

  it("counts as the standard one if the app does not know it", async () => {
    jest.mocked(Ytdlp.getAppIcon).mockResolvedValueOnce("gone");
    await expect(loadAppIcon()).resolves.toBe("scythe_violet");
  });

  it("needs nothing at the start", async () => {
    await showSavedAppIcon();
    expect(Ytdlp.setAppIcon).toHaveBeenCalledTimes(1);
  });
});
