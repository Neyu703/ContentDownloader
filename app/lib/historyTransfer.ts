import { isHistoryEntry, type HistoryEntry } from "./downloadHistory";

const APP_ID = "contentdownloader";
const FORMAT_VERSION = 1;

export const HISTORY_EXPORT_FILENAME = "contentdownloader-history.json";

/** The export leaves out `result`: a local path or a server link is worthless on another device. */
export function serialiseHistory(entries: HistoryEntry[]): string {
  const portable = entries.map((entry) => ({ ...entry, result: null }));
  return JSON.stringify({ app: APP_ID, version: FORMAT_VERSION, entries: portable }, null, 2);
}

/** The valid entries of an export, or null if the text is no export of this app. */
export function parseHistoryExport(text: string): HistoryEntry[] | null {
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return null;
    const { app, version, entries } = data as Record<string, unknown>;
    if (app !== APP_ID || version !== FORMAT_VERSION || !Array.isArray(entries)) return null;
    return entries.filter(isHistoryEntry).map((entry) => ({ ...entry, result: null }));
  } catch {
    return null;
  }
}
