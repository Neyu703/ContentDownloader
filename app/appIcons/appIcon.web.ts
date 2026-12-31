import type { ImageURISource } from "react-native";
import { createPersistedSetting } from "../lib/persistedSetting";
import { findAppIcon, STANDARD_APP_ICON_ID, type AppIconId } from "./registry";

const appIconSetting = createPersistedSetting<AppIconId>("contentdownloader.appIcon", {
  fallback: STANDARD_APP_ICON_ID,
  parse: (raw) => findAppIcon(raw).id,
});

export const loadAppIcon = appIconSetting.load;

/** Web: puts the icon on the browser tab. */
function showInTab(id: AppIconId): void {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.append(link);
  }
  // In the browser a required picture is its address, not a number as on Android.
  link.href = (findAppIcon(id).picture as ImageURISource).uri!;
}

export async function saveAppIcon(id: AppIconId): Promise<void> {
  await appIconSetting.save(id);
  showInTab(id);
}

/** The page always loads with the standard icon. */
export async function showSavedAppIcon(): Promise<void> {
  const id = await loadAppIcon();
  if (id !== STANDARD_APP_ICON_ID) showInTab(id);
}
