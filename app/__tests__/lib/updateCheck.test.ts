import type AsyncStorageType from "@react-native-async-storage/async-storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.15.0" } } }));

const KEY = "contentdownloader.updateCheck";
const DAY = 24 * 60 * 60 * 1000;
const release = (version: string, assets = [{ name: "Reaper.apk", browser_download_url: "https://x.test/Reaper.apk" }]) => ({
  tag_name: `v${version}`,
  html_url: "https://x.test/release",
  body: "feat: news\n\n- first\n- second\n- third\n- fourth\n- fifth",
  assets,
});

/** The check keeps its state in the module, so every test starts with a fresh one. */
async function start(stored?: object, answer: unknown = release("1.16.0"), ok = true) {
  jest.resetModules();
  const AsyncStorage = (require("@react-native-async-storage/async-storage").default ?? require("@react-native-async-storage/async-storage")) as typeof AsyncStorageType;
  await AsyncStorage.clear();
  if (stored) await AsyncStorage.setItem(KEY, typeof stored === "string" ? stored : JSON.stringify(stored));
  global.fetch = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 403, json: async () => answer }) as never;
  return { AsyncStorage, check: require("../../lib/updateCheck") as typeof import("../../lib/updateCheck") };
}

it("compares versions part by part", async () => {
  const { check } = await start();
  expect(check.isNewer("1.16.0", "1.15.9")).toBe(true);
  expect(check.isNewer("1.9.0", "1.15.0")).toBe(false);
  expect(check.isNewer("1.15.0", "1.15.0")).toBe(false);
  expect(check.isNewer("1.15.0.1", "1.15.0")).toBe(true);
});

it("asks at most once a day, and never when it is switched off", async () => {
  const { check, AsyncStorage } = await start();
  await check.checkOncePerDay();
  await check.checkOncePerDay();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!).latest).toEqual({
    version: "1.16.0",
    url: "https://x.test/Reaper.apk",
    notes: ["first", "second", "third", "fourth", "fifth"],
  });

  const off = await start({ isOn: false, checkedAt: Date.now() - 2 * DAY });
  await off.check.checkOncePerDay();
  expect(fetch).not.toHaveBeenCalled();
});

it("stays quiet when GitHub does not answer, and copes with a broken store", async () => {
  const { check } = await start("{broken" as never, {}, false);
  await expect(check.checkOncePerDay()).resolves.toBeUndefined();
  await expect(check.checkNow()).rejects.toThrow("403");
});

it("leads to the release page if there is no APK", async () => {
  const { check, AsyncStorage } = await start(undefined, { ...release("2.0.0", []), body: null });
  await check.checkNow();
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!).latest).toEqual({ version: "2.0.0", url: "https://x.test/release", notes: [] });
});

it("keeps what is stored when a setting changes before the first look", async () => {
  const { check, AsyncStorage } = await start({ checkedAt: 5 });
  await Promise.all([check.setUpdateCheckOn(false), check.skipVersion("1.16.0")]);
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toMatchObject({ checkedAt: 5, isOn: false, skippedVersion: "1.16.0" });
});

it("leads to the setup in a browser", async () => {
  const files = ["Reaper.apk", "Reaper-Setup.exe"].map((name) => ({ name, browser_download_url: `https://x.test/${name}` }));
  const { check, AsyncStorage } = await start(undefined, release("2.0.0", files));
  (require("react-native") as typeof import("react-native")).Platform.OS = "web";
  await check.checkNow();
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!).latest.url).toBe("https://x.test/Reaper-Setup.exe");
});
