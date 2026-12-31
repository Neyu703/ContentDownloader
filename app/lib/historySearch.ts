import type { HistoryEntry } from "./downloadHistory";
import { displayTitle } from "./title";

/** Lower case without accents, so that "beyonce" finds "Beyoncé". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** The entries whose title or channel contain every word of the query, in the given order. */
export function searchHistory(entries: HistoryEntry[], query: string): HistoryEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return entries;
  return entries.filter((entry) => {
    const text = fold(`${displayTitle(entry.title) ?? entry.url} ${entry.uploader ?? ""}`);
    return words.every((word) => text.includes(word));
  });
}
