import { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/** Height of the status bar: Android draws the app behind it, so pages without a header keep clear of it. */
export function useTopInset(): number {
  return useContext(SafeAreaInsetsContext)?.top ?? 0;
}
