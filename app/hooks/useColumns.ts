import { useRef } from "react";

/**
 * Spreads the entries of a list over columns. An entry stays in its column for good, and a new one goes
 * where the fewest are: dealt out anew each time, every entry would jump sideways when one comes or goes.
 */
export function useColumns<Entry extends { id: string; isVisible: boolean }>(entries: Entry[], count: number): Entry[][] {
  const placed = useRef({ count, columnOf: new Map<string, number>() });
  if (placed.current.count !== count) placed.current = { count, columnOf: new Map() };
  const { columnOf } = placed.current;

  const visible = Array.from({ length: count }, () => 0);
  const add = (entry: Entry) => {
    if (entry.isVisible) visible[columnOf.get(entry.id) as number] += 1;
  };
  entries.filter(({ id }) => columnOf.has(id)).forEach(add);
  for (const entry of entries) {
    if (columnOf.has(entry.id)) continue;
    columnOf.set(entry.id, visible.indexOf(Math.min(...visible)));
    add(entry);
  }
  return visible.map((_, column) => entries.filter(({ id }) => columnOf.get(id) === column));
}
