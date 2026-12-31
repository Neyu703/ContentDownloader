import { loadAppIcon, saveAppIcon, showSavedAppIcon } from "../../appIcons/appIcon";
import Ytdlp from "../../modules/ytdlp";

jest.mock("../../modules/ytdlp", () => ({
  __esModule: true,
  default: require("../../__mocks__/nativeYtdlp").createNativeYtdlpMock(),
}));

describe("app icon on Android", () => {
  it("is read from and switched in the native module", async () => {
    jest.mocked(Ytdlp.getAppIcon).mockResolvedValueOnce("moon");
    await expect(loadAppIcon()).resolves.toBe("moon");
    await saveAppIcon("skull");
    expect(Ytdlp.setAppIcon).toHaveBeenCalledWith("skull");
  });

  it("counts as the standard one if the app does not know it", async () => {
    jest.mocked(Ytdlp.getAppIcon).mockResolvedValueOnce("gone");
    await expect(loadAppIcon()).resolves.toBe("scythe");
  });

  it("needs nothing at the start", async () => {
    await showSavedAppIcon();
    expect(Ytdlp.setAppIcon).toHaveBeenCalledTimes(1);
  });
});
