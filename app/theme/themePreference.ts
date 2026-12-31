import { createPersistedSetting } from "../lib/persistedSetting";
import { DEFAULT_PALETTE_ID } from "./palettes";

export type ThemeSetting = "system" | "light" | "dark";

const themeSetting = createPersistedSetting<ThemeSetting>("contentdownloader.themeSetting", {
  fallback: "system",
  parse: (raw) => (raw === "system" || raw === "light" || raw === "dark" ? raw : null),
});

/** Reads the user's saved theme preference, defaulting to "system" if none was ever saved. */
export const loadThemeSetting = themeSetting.load;

/** Persists the user's theme preference for future launches. */
export const saveThemeSetting = themeSetting.save;

const paletteSetting = createPersistedSetting<string>("contentdownloader.palette", {
  fallback: DEFAULT_PALETTE_ID,
  parse: (raw) => raw,
});

/** Reads the id of the chosen colour palette; findPalette() copes with ids that no longer exist. */
export const loadPaletteId = paletteSetting.load;

/** Persists the chosen colour palette for future launches. */
export const savePaletteId = paletteSetting.save;
