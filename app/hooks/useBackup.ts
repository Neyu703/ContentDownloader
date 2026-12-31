import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { BACKUP_FILENAME, hasSettings, parseBackup, readSettings, restoreSettings, serialiseBackup, type Backup } from "../lib/backup";
import { appendHistoryEntries, loadHistory } from "../lib/downloadHistory";
import { saveTextFile } from "../lib/saveTextFile";

export interface BackupMessage {
  text: string;
  isError: boolean;
}

export type BackupPart = "history" | "settings";

/** Export and import of history and settings, with the message to show for the last attempt. */
export function useBackup(onHistoryImported?: () => Promise<void>) {
  const { t: translate } = useTranslation();
  const [message, setMessage] = useState<BackupMessage | null>(null);
  // Holds both parts, so the user is asked which of them to take.
  const [picked, setPicked] = useState<Backup | null>(null);

  async function exportBackup() {
    setMessage(null);
    try {
      const [entries, settings, autoSave] = await Promise.all([loadHistory(), readSettings(), downloader.getAutoSave()]);
      await saveTextFile(BACKUP_FILENAME, serialiseBackup({ entries, settings, autoSave }));
    } catch {
      setMessage({ text: translate("backup.exportFailed"), isError: true });
    }
  }

  async function pickBackup() {
    setMessage(null);
    const result = await DocumentPicker.getDocumentAsync({ type: ["application/json", "text/plain"] });
    const asset = result.assets?.[0];
    if (!asset) return;
    let backup: Backup | null;
    try {
      backup = parseBackup(await (await fetch(asset.uri)).text());
    } catch {
      backup = null;
    }
    if (!backup) setMessage({ text: translate("backup.invalid"), isError: true });
    else if (!hasSettings(backup)) await importBackup(backup, ["history"]);
    else if (backup.entries.length === 0) await importBackup(backup, ["settings"]);
    else setPicked(backup);
  }

  async function importBackup(backup: Backup, parts: BackupPart[]) {
    setPicked(null);
    const done: string[] = [];
    if (parts.includes("history")) {
      const count = await appendHistoryEntries(backup.entries);
      await onHistoryImported?.();
      done.push(count === 0 ? translate("backup.nothingNew") : translate("backup.imported", { count }));
    }
    if (parts.includes("settings")) {
      if (backup.autoSave !== null) await downloader.setAutoSave(backup.autoSave);
      await restoreSettings(backup.settings);
      done.push(translate("backup.settingsImported"));
    }
    setMessage({ text: done.join(" "), isError: false });
  }

  return {
    message,
    clearMessage: () => setMessage(null),
    picked,
    dismissPicked: () => setPicked(null),
    exportBackup,
    pickBackup,
    importBackup,
  };
}
