import * as Font from "expo-font";
import { loadIcons } from "../../components/Icon";

jest.mock("expo-font", () => ({ ...jest.requireActual("expo-font"), loadAsync: jest.fn() }));

describe("loadIcons", () => {
  it("loads the icon font", async () => {
    jest.mocked(Font.loadAsync).mockResolvedValueOnce(undefined);
    await loadIcons();
    expect(Font.loadAsync).toHaveBeenCalledWith(expect.objectContaining({ ionicons: expect.anything() }));
  });

  it("does not keep the app from starting when the font cannot be loaded", async () => {
    jest.mocked(Font.loadAsync).mockRejectedValueOnce(new Error("offline"));
    await expect(loadIcons()).resolves.toBeUndefined();
  });
});
