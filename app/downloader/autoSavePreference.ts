import { createPersistedSetting } from "../lib/persistedSetting";

/** Web only, Android keeps its own: whether finished files are saved without a tap. */
export const autoSaveSetting = createPersistedSetting<boolean>("contentdownloader.autoSave", {
  fallback: false,
  parse: (raw) => raw === "true",
});
