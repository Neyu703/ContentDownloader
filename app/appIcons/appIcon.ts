import Ytdlp from "../modules/ytdlp";
import { findAppIcon, type AppIconId } from "./registry";

/** Native: Android itself remembers which icon is active, so there is no second copy to keep in step. */
export async function loadAppIcon(): Promise<AppIconId> {
  return findAppIcon(await Ytdlp.getAppIcon()).id;
}

export async function saveAppIcon(id: AppIconId): Promise<void> {
  await Ytdlp.setAppIcon(id);
}

/** Only the browser has to be told again after a start. */
export async function showSavedAppIcon(): Promise<void> {}
