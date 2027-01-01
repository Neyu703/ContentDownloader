import { fold } from "../lib/historySearch";

export interface SearchEntry {
  id: string;
  label: string;
  /** Other words people would type for it. */
  keywords: string[];
}

/** Shorter words would match almost anything with one letter changed. */
const TYPO_MIN_LENGTH = 4;

/** Shorter words count in keywords only at the start of a word, or "ton" would find "cotton". */
const INSIDE_MIN_LENGTH = 4;

const normalise = (text: string): string => fold(text).replace(/ß/g, "ss");

/** As typed without accents, and with umlauts written out, so that "loschen" and "loeschen" both find "löschen". */
function spellings(text: string): string[] {
  const writtenOut = text.normalize("NFC").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue");
  return [normalise(text), normalise(writtenOut)];
}

const wordsOf = (text: string): string[] => text.split(/[^a-z0-9]+/).filter(Boolean);

/** Whether one inserted, deleted or replaced letter, or one swapped pair, turns one into the other. */
function isOneEditApart(first: string, second: string): boolean {
  const [short, long] = first.length <= second.length ? [first, second] : [second, first];
  if (long.length - short.length > 1) return false;
  let index = 0;
  while (index < short.length && short[index] === long[index]) index++;
  if (short.length < long.length) return short.slice(index) === long.slice(index + 1);
  const isReplaced = short.slice(index + 1) === long.slice(index + 1);
  const isSwapped = short[index] === long[index + 1] && short[index + 1] === long[index] && short.slice(index + 2) === long.slice(index + 2);
  return isReplaced || isSwapped;
}

const startsAlmostWith = (word: string, typed: string): boolean =>
  [typed.length - 1, typed.length, typed.length + 1].some((length) => isOneEditApart(word.slice(0, length), typed));

/** Lower is better: label start, start of a word in it, inside it, only a keyword; null for no match. */
function wordRank(word: string, labels: string[], keywords: string[]): number | null {
  if (labels.some((label) => label.startsWith(word))) return 0;
  if (labels.some((label) => wordsOf(label).some((part) => part.startsWith(word)))) return 1;
  if (labels.some((label) => label.includes(word))) return 2;
  const isKeyword = keywords.some((keyword) => (word.length >= INSIDE_MIN_LENGTH ? keyword.includes(word) : wordsOf(keyword).some((part) => part.startsWith(word))));
  return isKeyword ? 3 : null;
}

/** The entries that match every word of the query, best first; with one typo only if nothing matches as typed. */
export function searchSettings<Entry extends SearchEntry>(entries: readonly Entry[], query: string): Entry[] {
  const typed = normalise(query).split(/\s+/).filter(Boolean);
  if (typed.length === 0) return [];
  const texts = entries.map((entry) => ({ entry, labels: spellings(entry.label), keywords: spellings(entry.keywords.join(" ")) }));

  const exact = texts.flatMap(({ entry, labels, keywords }) => {
    const ranks = typed.map((word) => wordRank(word, labels, keywords));
    if (!ranks.every((rank) => rank !== null)) return [];
    const isLabelStart = labels.some((label) => label.startsWith(typed.join(" ")));
    return [{ entry, rank: isLabelStart ? 0 : Math.max(...ranks) }];
  });
  // Sorting is stable: equally good hits keep the order of the list.
  if (exact.length > 0) return exact.sort((a, b) => a.rank - b.rank).map((hit) => hit.entry);

  return texts
    .filter(({ labels, keywords }) => {
      const words = [...labels, ...keywords].flatMap(wordsOf);
      return typed.every(
        (word) => wordRank(word, labels, keywords) !== null || (word.length >= TYPO_MIN_LENGTH && words.some((part) => startsAlmostWith(part, word)))
      );
    })
    .map(({ entry }) => entry);
}
