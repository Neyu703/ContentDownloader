import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { useTranslation } from "react-i18next";
import { appendHistoryEntries, type HistoryEntry } from "../lib/downloadHistory";
import { HISTORY_EXPORT_FILENAME, parseHistoryExport, serialiseHistory } from "../lib/historyTransfer";
import { saveTextFile } from "../lib/saveTextFile";

export interface TransferMessage {
  text: string;
  isError: boolean;
}

/** Export and import of the history, with the message to show for the last attempt. */
export function useHistoryTransfer(entries: HistoryEntry[], onImported: () => Promise<void>) {
  const { t: translate } = useTranslation();
  const [message, setMessage] = useState<TransferMessage | null>(null);

  async function exportHistory() {
    setMessage(null);
    try {
      await saveTextFile(HISTORY_EXPORT_FILENAME, serialiseHistory(entries));
    } catch {
      setMessage({ text: translate("history.exportFailed"), isError: true });
    }
  }

  async function importHistory() {
    setMessage(null);
    const result = await DocumentPicker.getDocumentAsync({ type: ["application/json", "text/plain"] });
    const asset = result.assets?.[0];
    if (!asset) return;
    let imported: HistoryEntry[] | null;
    try {
      imported = parseHistoryExport(await (await fetch(asset.uri)).text());
    } catch {
      imported = null;
    }
    if (!imported) {
      setMessage({ text: translate("history.importInvalid"), isError: true });
      return;
    }
    const count = await appendHistoryEntries(imported);
    await onImported();
    setMessage({
      text: count === 0 ? translate("history.importNothingNew") : translate("history.imported", { count }),
      isError: false,
    });
  }

  return { message, clearMessage: () => setMessage(null), exportHistory, importHistory };
}
