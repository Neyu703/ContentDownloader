import { useReducedMotion } from "@neyu703/react-lib/native";
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";
import { EASE_OUT, NATIVE_DRIVER, OPEN_MS } from "./tokens";

/** Lets its content glide in once when it appears. `fromX` and `fromY` say where it comes from. */
export function Enter({
  fromX = 0,
  fromY = 0,
  style,
  children,
}: {
  fromX?: number;
  fromY?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const isReduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: OPEN_MS, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER }).start();
  }, [progress]);

  const slide = (distance: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [isReduced ? 0 : distance, 0] });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateX: slide(fromX) }, { translateY: slide(fromY) }] }]}>
      {children}
    </Animated.View>
  );
}
