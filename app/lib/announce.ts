import { AccessibilityInfo } from "react-native";

/** Has the screen reader say something that changed out of its sight. */
export function announce(text: string): void {
  AccessibilityInfo.announceForAccessibility(text);
}

/** Only the web has something to prepare. */
export function prepareAnnouncements(): void {}
