import { useEffect } from "react";
import { useStableActions } from "../hooks/useStableActions";

const listeners = new Set<() => void>();

/** Tells everything that shows a stored setting to read it again. */
export function announceRestoredSettings(): void {
  listeners.forEach((listener) => listener());
}

/** Hands over a stored setting at the start and again whenever a backup has replaced it. */
export function useStoredSetting<T>(load: () => Promise<T>, apply: (value: T) => void): void {
  const actions = useStableActions({ read: () => void load().then(apply) });
  useEffect(() => {
    actions.read();
    listeners.add(actions.read);
    return () => void listeners.delete(actions.read);
  }, [actions]);
}
