import { useEffect, useRef, type ReactNode } from "react";
import { Animated } from "react-native";
import { useReducedMotion } from "@neyu703/react-lib/native";
import { EASE_OUT, NATIVE_DRIVER, OPEN_MS } from "./tokens";

/** Rotates its content by `angle` while `isTurned`, such as the chevron of something that opens. */
export function Turn({ isTurned, angle, children }: { isTurned: boolean; angle: string; children: ReactNode }) {
  const isReduced = useReducedMotion();
  const progress = useRef(new Animated.Value(isTurned ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, { toValue: isTurned ? 1 : 0, duration: isReduced ? 0 : OPEN_MS, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER }).start();
  }, [isTurned, isReduced, progress]);

  return (
    <Animated.View style={{ transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", angle] }) }] }}>
      {children}
    </Animated.View>
  );
}
