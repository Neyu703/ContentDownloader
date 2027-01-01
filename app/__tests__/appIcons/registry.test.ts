import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ICON_MOTIFS, findAppIcon, findMotif, STANDARD_APP_ICON_ID } from "../../appIcons/registry";

const APP = join(__dirname, "..", "..");
const ANDROID = join(APP, "android", "app", "src", "main");
const ids: string[] = APP_ICON_MOTIFS.flatMap((motif) => motif.variations.map((icon) => icon.id));

/** Released names: a home screen or Android itself may point to each of them, so none may ever go. */
const RELEASED_ALIASES = {
  scythe_violet: ".MainActivity",
  scythe_blood: ".ScytheBloodIcon",
  scythe_moon: ".MoonIcon",
  scythe_neon: ".ScytheNeonIcon",
  hood_eyes: ".HoodIcon",
  hood_download: ".ClassicIcon",
  hood_play: ".HoodPlayIcon",
  hood_sound: ".HourglassIcon",
  skull_toxic: ".SkullIcon",
  skull_headphones: ".SkullHeadphonesIcon",
  skull_hearts: ".SkullHeartsIcon",
  skull_rage: ".SkullRageIcon",
  ghost_happy: ".SoulIcon",
  ghost_sleepy: ".GhostSleepyIcon",
  ghost_cheeky: ".GhostCheekyIcon",
  ghost_headphones: ".GhostHeadphonesIcon",
  reaper_cute: ".ReaperCuteIcon",
  reaper_grim: ".ReaperGrimIcon",
  reaper_hearts: ".ReaperHeartsIcon",
  reaper_wink: ".HarvestIcon",
  cat_black: ".CatBlackIcon",
  cat_skull: ".CatSkullIcon",
  cat_happy: ".CatHappyIcon",
  cat_grumpy: ".CatGrumpyIcon",
  raven_dusk: ".RavenIcon",
  raven_moon: ".RavenMoonIcon",
  raven_white: ".RavenWhiteIcon",
  raven_headphones: ".RavenHeadphonesIcon",
  letter_violet: ".LetterVioletIcon",
  letter_blood: ".LetterBloodIcon",
  letter_lime: ".LetterLimeIcon",
  letter_line: ".LetterLineIcon",
};

/** Icons that look the same in one colour share that picture. */
const monochromeOf = (id: string) =>
  /monochrome android:drawable="@drawable\/(\w+)"/.exec(readFileSync(join(ANDROID, "res", "mipmap-anydpi-v26", `icon_${id}.xml`), "utf8"))![1];

const [activity, ...aliasTexts] = readFileSync(join(ANDROID, "AndroidManifest.xml"), "utf8").split("<activity-alias ");
const aliases = aliasTexts.map((text) => ({
    name: /android:name="([^"]+)"/.exec(text)![1],
    id: /android:name="appIcon" android:value="([^"]+)"/.exec(text)![1],
    icon: /android:icon="@mipmap\/([^"]+)"/.exec(text)![1],
    isEnabled: text.includes('android:enabled="true"'),
    isLauncher: text.includes("android.intent.category.LAUNCHER"),
  }));

describe("app icon registry", () => {
  it("falls back to the standard icon", () => {
    expect(findAppIcon("raven_moon").id).toBe("raven_moon");
    expect(findAppIcon("gone").id).toBe(STANDARD_APP_ICON_ID);
  });

  it("knows the motif of an icon", () => {
    expect(findMotif("cat_skull").id).toBe("cat");
  });

  // Names of the aliases the nine icons before v1.33 had: phones and browsers have to agree on the successor.
  it.each([
    ["scythe", ".MainActivity"],
    ["hood", ".HoodIcon"],
    ["skull", ".SkullIcon"],
    ["soul", ".SoulIcon"],
    ["hourglass", ".HourglassIcon"],
    ["raven", ".RavenIcon"],
    ["moon", ".MoonIcon"],
    ["harvest", ".HarvestIcon"],
    ["classic", ".ClassicIcon"],
  ])("gives the former icon %s the same successor in the browser as on Android", (former, alias) => {
    expect(findAppIcon(former).id).toBe(aliases.find(({ name }) => name === alias)!.id);
  });

  it("has one alias per icon in the manifest, under the name it was released with", () => {
    expect(Object.fromEntries(aliases.map(({ id, name }) => [id, name]))).toEqual(RELEASED_ALIASES);
    expect(aliases.map(({ id }) => id)).toEqual(ids);
    expect(aliases.map(({ icon }) => icon)).toEqual(ids.map((id) => `icon_${id}`));
  });

  it("starts with exactly the standard icon, and every icon opens the app", () => {
    expect(aliases.filter(({ isEnabled }) => isEnabled).map(({ id }) => id)).toEqual([STANDARD_APP_ICON_ID]);
    expect(aliases.every(({ isLauncher }) => isLauncher)).toBe(true);
    expect(activity).not.toContain("android.intent.category.LAUNCHER");
  });

  it("takes shared links through the activity itself, whatever the icon", () => {
    expect(activity).toContain("android.intent.action.SEND");
    expect(aliasTexts.join()).not.toContain("android.intent.action.SEND");
  });

  it("has every picture generated from the drawings", () => {
    const drawn = readFileSync(join(APP, "assets", "icon-source", "icons.mjs"), "utf8").matchAll(/\bid: "(\w+)"/g);
    expect([...drawn].map((match) => match[1])).toEqual(ids);
    const missing = ids
      .flatMap((id) => [
        join(APP, "assets", "app-icons", `${id}.png`),
        join(ANDROID, "res", "mipmap-anydpi", `icon_${id}.xml`),
        join(ANDROID, "res", "mipmap-anydpi-v26", `icon_${id}.xml`),
        join(ANDROID, "res", "drawable", `icon_${id}_foreground.xml`),
        join(ANDROID, "res", "drawable", `${monochromeOf(id)}.xml`),
      ])
      .filter((file) => !existsSync(file));
    expect(missing).toEqual([]);
  });
});
