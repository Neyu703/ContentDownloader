import { createPersistedSetting } from "./persistedSetting";

/** Web only: the key this browser sends to a server that has SERVER_KEY set. */
export const serverKeySetting = createPersistedSetting<string>("contentdownloader.serverKey", {
  fallback: "",
  parse: (raw) => raw,
});
