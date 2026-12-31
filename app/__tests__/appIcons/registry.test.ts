import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ICONS, findAppIcon, STANDARD_APP_ICON_ID } from "../../appIcons/registry";

const APP = join(__dirname, "..", "..");
const ANDROID = join(APP, "android", "app", "src", "main");
const ids = APP_ICONS.map((icon) => icon.id);

/** Released names: a home screen or Android itself may point to each of them, so none may ever go. */
const RELEASED_ALIASES = {
  scythe: ".MainActivity",
  hood: ".HoodIcon",
  skull: ".SkullIcon",
  soul: ".SoulIcon",
  hourglass: ".HourglassIcon",
  raven: ".RavenIcon",
  moon: ".MoonIcon",
  harvest: ".HarvestIcon",
  classic: ".ClassicIcon",
};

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
    expect(findAppIcon("raven").id).toBe("raven");
    expect(findAppIcon("gone").id).toBe(STANDARD_APP_ICON_ID);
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
        join(ANDROID, "res", "drawable", `icon_${id}_monochrome.xml`),
      ])
      .filter((file) => !existsSync(file));
    expect(missing).toEqual([]);
  });
});
