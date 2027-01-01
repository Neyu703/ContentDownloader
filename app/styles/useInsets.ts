import { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

function useInset(side: "top" | "bottom"): number {
  return useContext(SafeAreaInsetsContext)?.[side] ?? 0;
}

/** Height of the status bar: Android draws the app behind it, so pages without a header keep clear of it. */
export const useTopInset = (): number => useInset("top");

/** Space the system needs at the bottom, for its gesture bar or buttons. */
export const useBottomInset = (): number => useInset("bottom");
