import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

let isReduced = false;
const listeners = new Set<() => void>();

function update(next: boolean) {
  isReduced = next;
  listeners.forEach((listener) => listener());
}

// One shared subscription instead of one per animated component; a history has hundreds of them.
AccessibilityInfo.isReduceMotionEnabled().then(update);
AccessibilityInfo.addEventListener("reduceMotionChanged", update);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether the system asks for less movement; follows a change while the app runs. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => isReduced);
}
