import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { downloader } from "../downloader";

/**
 * What a new version comes as: the APK on Android, the setup in a browser on the computer it was installed
 * on, null where the user has nothing to install.
 */
export function useUpdateDownload(): "apk" | "setup" | null {
  const [isInstalled, setIsInstalled] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    downloader.getEngineStatus().then(
      (status) => setIsInstalled(Boolean(status.isInstalled)),
      // No server, or one that is just starting: the next page load asks again.
      () => {}
    );
  }, []);
  if (Platform.OS === "android") return "apk";
  return isInstalled ? "setup" : null;
}
