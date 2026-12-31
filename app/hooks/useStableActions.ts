import { useRef, useState } from "react";

// `never` parameters accept every function; the real types come from T.
type Actions = Record<string, (...args: never[]) => unknown>;

/**
 * The given functions wrapped in one object that stays the same between renders but always calls the
 * latest ones, so that memoised list rows are not rendered again only because of new closures.
 */
export function useStableActions<T extends Actions>(actions: T): T {
  const latest = useRef(actions);
  latest.current = actions;
  const [stable] = useState(() => {
    const names = Object.keys(actions) as (keyof T)[];
    return Object.fromEntries(names.map((name) => [name, (...args: never[]) => latest.current[name](...args)])) as T;
  });
  return stable;
}
