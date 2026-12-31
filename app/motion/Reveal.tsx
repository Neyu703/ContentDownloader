import { usePresence } from "@neyu703/react-lib/native";
import { useRef, useState, type ReactNode } from "react";
import { Animated, View } from "react-native";

/**
 * Folds its content open and shut, so that nothing below it jumps. While it closes it keeps showing
 * the last content, even if the caller has none left. `startsOpen` skips the first opening.
 */
export function Reveal({
  isOpen,
  startsOpen,
  onClosed,
  children,
}: {
  isOpen: boolean;
  startsOpen?: boolean;
  onClosed?: () => void;
  children: ReactNode;
}) {
  // Heights cannot run on the native driver.
  const { isMounted, isSettled, progress } = usePresence(isOpen, { useNativeDriver: false, startsOpen, onClosed });
  const [height, setHeight] = useState(0);
  const lastContent = useRef(children);
  if (isOpen) lastContent.current = children;
  if (!isMounted) return null;

  // Once open, the height is free again: content may grow, and focus rings are not cut off.
  const folding = isSettled
    ? undefined
    : { height: Animated.multiply(progress, height), opacity: progress, overflow: "hidden" as const };
  return (
    <Animated.View style={folding}>
      <View testID="reveal-content" onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
        {lastContent.current}
      </View>
    </Animated.View>
  );
}
