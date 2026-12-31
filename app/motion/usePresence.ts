import { useEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import { useReducedMotion } from "./reducedMotion";
import { CLOSE_MS, EASE_OUT, OPEN_MS } from "./tokens";

/**
 * Keeps something mounted until its closing animation has ended. `progress` runs from 0 (closed) to
 * 1 (open) and turns round from wherever it is when `isOpen` changes half-way.
 */
export function usePresence(
  isOpen: boolean,
  { useNativeDriver, startsOpen = false, onClosed }: { useNativeDriver: boolean; startsOpen?: boolean; onClosed?: () => void }
) {
  const isReduced = useReducedMotion();
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isSettled, setIsSettled] = useState(startsOpen && isOpen);
  const progress = useRef(new Animated.Value(startsOpen && isOpen ? 1 : 0)).current;
  const target = useRef(startsOpen && isOpen);
  const handleClosed = useRef(onClosed);
  handleClosed.current = onClosed;

  // Set while rendering, so that the content is there in the same frame.
  if (isOpen && !isMounted) setIsMounted(true);

  useEffect(() => {
    if (target.current === isOpen) return;
    target.current = isOpen;
    setIsSettled(false);
    const animation = Animated.timing(progress, {
      toValue: isOpen ? 1 : 0,
      duration: isReduced ? 0 : isOpen ? OPEN_MS : CLOSE_MS,
      easing: EASE_OUT,
      useNativeDriver,
    });
    // An interrupted run reports `finished: false`; the run that replaced it does the rest.
    animation.start(({ finished }) => {
      if (!finished) return;
      if (isOpen) {
        setIsSettled(true);
        return;
      }
      setIsMounted(false);
      handleClosed.current?.();
    });
  }, [isOpen, isReduced, progress, useNativeDriver]);

  return { isMounted, isSettled, progress };
}
