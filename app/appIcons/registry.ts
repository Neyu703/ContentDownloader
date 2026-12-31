import type { ImageSourcePropType } from "react-native";

/** Every icon to choose from, drawn in assets/icon-source/icons.mjs. Each id also names an alias in AndroidManifest.xml. */
export const APP_ICONS = [
  { id: "scythe", picture: require("../assets/app-icons/scythe.png") as ImageSourcePropType },
  { id: "hood", picture: require("../assets/app-icons/hood.png") as ImageSourcePropType },
  { id: "skull", picture: require("../assets/app-icons/skull.png") as ImageSourcePropType },
  { id: "soul", picture: require("../assets/app-icons/soul.png") as ImageSourcePropType },
  { id: "hourglass", picture: require("../assets/app-icons/hourglass.png") as ImageSourcePropType },
  { id: "raven", picture: require("../assets/app-icons/raven.png") as ImageSourcePropType },
  { id: "moon", picture: require("../assets/app-icons/moon.png") as ImageSourcePropType },
  { id: "harvest", picture: require("../assets/app-icons/harvest.png") as ImageSourcePropType },
  { id: "classic", picture: require("../assets/app-icons/classic.png") as ImageSourcePropType },
] as const;

export type AppIconId = (typeof APP_ICONS)[number]["id"];

export const STANDARD_APP_ICON_ID: AppIconId = "scythe";

/** The icon with this id, or the standard one if there is none. */
export function findAppIcon(id: string): (typeof APP_ICONS)[number] {
  return APP_ICONS.find((icon) => icon.id === id) ?? APP_ICONS[0];
}
