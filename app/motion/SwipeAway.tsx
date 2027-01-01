import { useReducedMotion } from "@neyu703/react-lib/native";
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, PanResponder, Platform, useWindowDimensions, type GestureResponderEvent, type PanResponderGestureState } from "react-native";
import { EASE_OUT, NATIVE_DRIVER, OPEN_MS } from "./tokens";

/** Sideways before it counts as a swipe, so that scrolling and tapping stay what they are. */
const START_PX = 14;
/** Share of the width, or speed in px per ms, from which on letting go means "away". */
const AWAY_SHARE = 0.35;
const AWAY_SPEED = 0.6;

/** With a mouse the same movement selects text; the web passes both through here. */
function isTouch({ nativeEvent }: GestureResponderEvent): boolean {
  return Platform.OS !== "web" || (nativeEvent as unknown as { type: string }).type.startsWith("touch");
}

const isSideways = (event: GestureResponderEvent, { dx, dy }: PanResponderGestureState) =>
  isTouch(event) && Math.abs(dx) > START_PX && Math.abs(dx) > 2 * Math.abs(dy);

/** Its content follows the finger to either side and can be thrown off the screen. */
export function SwipeAway({
  isEnabled,
  isAway,
  onAway,
  children,
}: {
  isEnabled: boolean;
  /** Whether the owner takes it as gone; when that is taken back, the content returns to its place. */
  isAway: boolean;
  onAway: () => void;
  children: ReactNode;
}) {
  const isReduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const offset = useRef(new Animated.Value(0)).current;

  function glideTo(toValue: number, onEnd?: () => void) {
    const duration = isReduced ? 0 : OPEN_MS;
    Animated.timing(offset, { toValue, duration, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER }).start(onEnd);
  }

  const latest = useRef({ isEnabled, width, onAway, glideTo });
  latest.current = { isEnabled, width, onAway, glideTo };

  const responder = useRef(
    PanResponder.create({
      // Also taken from a button or a text field inside that the finger has started on.
      onMoveShouldSetPanResponderCapture: (event, gesture) => latest.current.isEnabled && isSideways(event, gesture),
      onPanResponderMove: (_, { dx }) => offset.setValue(dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, { dx, vx }) => {
        const { width: fullWidth, glideTo: glide, onAway: finish } = latest.current;
        const isThrown = Math.abs(vx) > AWAY_SPEED && vx * dx > 0;
        if (isThrown || Math.abs(dx) > fullWidth * AWAY_SHARE) glide(Math.sign(dx) * fullWidth, finish);
        else glide(0);
      },
      onPanResponderTerminate: () => latest.current.glideTo(0),
    })
  ).current;

  useEffect(() => {
    if (!isAway) offset.setValue(0);
  }, [isAway, offset]);

  const fade = offset.interpolate({ inputRange: [-width, 0, width], outputRange: [0, 1, 0] });
  return (
    <Animated.View
      {...responder.panHandlers}
      // The browser keeps scrolling up and down and leaves the rest to this.
      style={[Platform.OS === "web" && ({ touchAction: isEnabled ? "pan-y" : "auto" } as object), { opacity: fade, transform: [{ translateX: offset }] }]}
    >
      {children}
    </Animated.View>
  );
}
