import { useReducedMotion } from "@neyu703/react-lib/native";
import { useEffect, useRef, type ReactNode } from "react";
import { Animated } from "react-native";
import { NATIVE_DRIVER } from "./tokens";

const SMALL = 0.7;

/** Its content grows into place each time `isActive` turns true. */
export function Pop({ isActive, startsStill, children }: { isActive: boolean; startsStill?: boolean; children: ReactNode }) {
  const isReduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const wasActive = useRef(Boolean(startsStill) && isActive);

  useEffect(() => {
    const isStarting = isActive && !wasActive.current;
    wasActive.current = isActive;
    if (!isStarting || isReduced) return;
    scale.setValue(SMALL);
    Animated.spring(scale, { toValue: 1, speed: 24, bounciness: 6, useNativeDriver: NATIVE_DRIVER }).start();
  }, [isActive, isReduced, scale]);

  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}
