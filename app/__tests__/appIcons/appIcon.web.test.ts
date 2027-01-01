import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadAppIcon, saveAppIcon, showSavedAppIcon } from "../../appIcons/appIcon.web";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("../../appIcons/registry", () => {
  const icons = [
    { id: "scythe_violet", picture: { uri: "/scythe.png" } },
    { id: "raven_dusk", picture: { uri: "/raven.png" } },
  ];
  return { STANDARD_APP_ICON_ID: "scythe_violet", findAppIcon: (id: string) => icons.find((icon) => icon.id === id) ?? icons[0] };
});

/** The page's head, as far as the tab icon needs it. */
let tabIcon: { rel?: string; href?: string } | null;

beforeEach(async () => {
  await AsyncStorage.clear();
  tabIcon = null;
  global.document = {
    querySelector: () => tabIcon,
    createElement: () => ({}),
    head: { append: (link: { rel?: string }) => void (tabIcon = link) },
  } as never;
});

describe("app icon in the browser", () => {
  it("is saved and put on the tab", async () => {
    tabIcon = { rel: "icon", href: "/favicon.ico" };
    await saveAppIcon("raven_dusk");
    expect(tabIcon.href).toBe("/raven.png");
    await expect(loadAppIcon()).resolves.toBe("raven_dusk");
  });

  it("comes back after a reload, also on a page without an icon", async () => {
    await AsyncStorage.setItem("contentdownloader.appIcon", "raven_dusk");
    await showSavedAppIcon();
    expect(tabIcon).toEqual({ rel: "icon", href: "/raven.png" });
  });

  it("leaves the page alone while the standard icon or an unknown one is saved", async () => {
    await showSavedAppIcon();
    await AsyncStorage.setItem("contentdownloader.appIcon", "gone");
    await showSavedAppIcon();
    expect(tabIcon).toBeNull();
  });
});
