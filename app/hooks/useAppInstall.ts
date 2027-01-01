import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/** Only Chrome and Edge have it, and only while the app is not installed. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallPromptEvent | null): void {
  offer = next;
  listeners.forEach((listener) => listener());
}

// It comes once, soon after the page has loaded and before anything shows an offer.
if (Platform.OS === "web") {
  window.addEventListener("beforeinstallprompt", (event) => setOffer(event as InstallPromptEvent));
  window.addEventListener("appinstalled", () => setOffer(null));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Web only: asks the browser to install the page as an app of its own, null where it can't. */
export function useAppInstall(): (() => void) | null {
  const current = useSyncExternalStore(subscribe, () => offer);
  if (!current) return null;
  return () => {
    // It works only once.
    setOffer(null);
    void current.prompt();
  };
}
