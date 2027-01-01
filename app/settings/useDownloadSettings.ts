import { useEffect, useState } from "react";
import { downloader } from "../downloader";
import { useStoredSetting } from "../lib/restoredSettings";

/** What the downloader itself keeps: saving, Wi-Fi, the folder and how many load at once. */
export function useDownloadSettings() {
  const [downloadsFolderName, setDownloadsFolderName] = useState<string | null>(null);
  const [isPickingFolder, setIsPickingFolder] = useState(false);
  /** null while it is not known, and with a server that always runs two. */
  const [parallelCount, setParallelCount] = useState<number | null>(null);
  const [isAutoSaveOn, setIsAutoSaveOn] = useState(false);
  const [isWifiOnly, setIsWifiOnly] = useState(false);

  useStoredSetting(downloader.getAutoSave, setIsAutoSaveOn);

  useEffect(() => {
    downloader.getDownloadsFolderName?.().then(setDownloadsFolderName);
    downloader.getWifiOnly?.().then(setIsWifiOnly);
    downloader.getParallelDownloads().then(setParallelCount, () => {});
  }, []);

  async function pickDownloadsFolder() {
    setIsPickingFolder(true);
    try {
      // Only reachable from the row that is rendered for downloaders with a folder picker.
      const name = await downloader.pickDownloadsFolder!();
      // A null result means the user cancelled the picker — keep showing whatever was picked before.
      if (name !== null) setDownloadsFolderName(name);
    } finally {
      setIsPickingFolder(false);
    }
  }

  async function resetDownloadsFolder() {
    await downloader.resetDownloadsFolder!();
    setDownloadsFolderName(null);
  }

  function changeAutoSave(next: boolean) {
    setIsAutoSaveOn(next);
    downloader.setAutoSave(next);
  }

  function changeWifiOnly(next: boolean) {
    setIsWifiOnly(next);
    // Only reachable from the row that is rendered for downloaders with that setting.
    void downloader.setWifiOnly!(next);
  }

  async function changeParallelCount(count: number) {
    setParallelCount(count);
    // Shows what really applies, should the server be gone.
    await downloader.setParallelDownloads(count).catch(() => setParallelCount(parallelCount));
  }

  return {
    downloadsFolderName,
    isPickingFolder,
    parallelCount,
    isAutoSaveOn,
    isWifiOnly,
    pickDownloadsFolder,
    resetDownloadsFolder,
    changeAutoSave,
    changeWifiOnly,
    changeParallelCount,
  };
}
