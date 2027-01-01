import { useEffect, useState } from "react";
import { useStoredSetting } from "./restoredSettings";

/** A stored setting of which every user sees a change at once, before it is written. */
export function createSharedSetting<T>(setting: { load(): Promise<T>; save(value: T): Promise<void> }, initial: T) {
  const listeners = new Set<(value: T) => void>();
  return {
    async save(value: T): Promise<void> {
      listeners.forEach((listener) => listener(value));
      await setting.save(value);
    },
    useValue(): T {
      const [value, setValue] = useState(initial);
      useStoredSetting(setting.load, setValue);
      useEffect(() => {
        listeners.add(setValue);
        return () => void listeners.delete(setValue);
      }, []);
      return value;
    },
  };
}
