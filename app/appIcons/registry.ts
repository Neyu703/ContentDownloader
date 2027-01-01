import type { ImageSourcePropType } from "react-native";

/** Every motif with its variations, drawn in assets/icon-source/icons.mjs. Each id of a variation also names an alias in AndroidManifest.xml. */
export const APP_ICON_MOTIFS = [
  {
    id: "scythe",
    variations: [
      { id: "scythe_violet", picture: require("../assets/app-icons/scythe_violet.png") as ImageSourcePropType },
      { id: "scythe_blood", picture: require("../assets/app-icons/scythe_blood.png") as ImageSourcePropType },
      { id: "scythe_moon", picture: require("../assets/app-icons/scythe_moon.png") as ImageSourcePropType },
      { id: "scythe_neon", picture: require("../assets/app-icons/scythe_neon.png") as ImageSourcePropType },
    ],
  },
  {
    id: "hood",
    variations: [
      { id: "hood_eyes", picture: require("../assets/app-icons/hood_eyes.png") as ImageSourcePropType },
      { id: "hood_download", picture: require("../assets/app-icons/hood_download.png") as ImageSourcePropType },
      { id: "hood_play", picture: require("../assets/app-icons/hood_play.png") as ImageSourcePropType },
      { id: "hood_sound", picture: require("../assets/app-icons/hood_sound.png") as ImageSourcePropType },
    ],
  },
  {
    id: "skull",
    variations: [
      { id: "skull_toxic", picture: require("../assets/app-icons/skull_toxic.png") as ImageSourcePropType },
      { id: "skull_headphones", picture: require("../assets/app-icons/skull_headphones.png") as ImageSourcePropType },
      { id: "skull_hearts", picture: require("../assets/app-icons/skull_hearts.png") as ImageSourcePropType },
      { id: "skull_rage", picture: require("../assets/app-icons/skull_rage.png") as ImageSourcePropType },
    ],
  },
  {
    id: "ghost",
    variations: [
      { id: "ghost_happy", picture: require("../assets/app-icons/ghost_happy.png") as ImageSourcePropType },
      { id: "ghost_sleepy", picture: require("../assets/app-icons/ghost_sleepy.png") as ImageSourcePropType },
      { id: "ghost_cheeky", picture: require("../assets/app-icons/ghost_cheeky.png") as ImageSourcePropType },
      { id: "ghost_headphones", picture: require("../assets/app-icons/ghost_headphones.png") as ImageSourcePropType },
    ],
  },
  {
    id: "reaper",
    variations: [
      { id: "reaper_cute", picture: require("../assets/app-icons/reaper_cute.png") as ImageSourcePropType },
      { id: "reaper_grim", picture: require("../assets/app-icons/reaper_grim.png") as ImageSourcePropType },
      { id: "reaper_hearts", picture: require("../assets/app-icons/reaper_hearts.png") as ImageSourcePropType },
      { id: "reaper_wink", picture: require("../assets/app-icons/reaper_wink.png") as ImageSourcePropType },
    ],
  },
  {
    id: "cat",
    variations: [
      { id: "cat_black", picture: require("../assets/app-icons/cat_black.png") as ImageSourcePropType },
      { id: "cat_skull", picture: require("../assets/app-icons/cat_skull.png") as ImageSourcePropType },
      { id: "cat_happy", picture: require("../assets/app-icons/cat_happy.png") as ImageSourcePropType },
      { id: "cat_grumpy", picture: require("../assets/app-icons/cat_grumpy.png") as ImageSourcePropType },
    ],
  },
  {
    id: "raven",
    variations: [
      { id: "raven_dusk", picture: require("../assets/app-icons/raven_dusk.png") as ImageSourcePropType },
      { id: "raven_moon", picture: require("../assets/app-icons/raven_moon.png") as ImageSourcePropType },
      { id: "raven_white", picture: require("../assets/app-icons/raven_white.png") as ImageSourcePropType },
      { id: "raven_headphones", picture: require("../assets/app-icons/raven_headphones.png") as ImageSourcePropType },
    ],
  },
  {
    id: "letter",
    variations: [
      { id: "letter_violet", picture: require("../assets/app-icons/letter_violet.png") as ImageSourcePropType },
      { id: "letter_blood", picture: require("../assets/app-icons/letter_blood.png") as ImageSourcePropType },
      { id: "letter_lime", picture: require("../assets/app-icons/letter_lime.png") as ImageSourcePropType },
      { id: "letter_line", picture: require("../assets/app-icons/letter_line.png") as ImageSourcePropType },
    ],
  },
] as const;

export type AppIconMotif = (typeof APP_ICON_MOTIFS)[number];
export type AppIcon = AppIconMotif["variations"][number];
export type AppIconId = AppIcon["id"];

export const STANDARD_APP_ICON_ID: AppIconId = "scythe_violet";

const APP_ICONS = APP_ICON_MOTIFS.flatMap<AppIcon>((motif) => motif.variations);

/** What became of the nine icons before v1.33, which a browser may still have saved. Android's aliases carry the new ids themselves. */
const SUCCESSORS: Partial<Record<string, AppIconId>> = {
  scythe: "scythe_violet",
  hood: "hood_eyes",
  skull: "skull_toxic",
  soul: "ghost_happy",
  hourglass: "hood_sound",
  raven: "raven_dusk",
  moon: "scythe_moon",
  harvest: "reaper_wink",
  classic: "hood_download",
};

/** The icon with this id, or the standard one if there is none. */
export function findAppIcon(id: string): AppIcon {
  return APP_ICONS.find((icon) => icon.id === (SUCCESSORS[id] ?? id)) ?? APP_ICONS[0];
}

export function findMotif(id: AppIconId): AppIconMotif {
  return APP_ICON_MOTIFS.find((motif) => motif.variations.some((icon) => icon.id === id))!;
}
