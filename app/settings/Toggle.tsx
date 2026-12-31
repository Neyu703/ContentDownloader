import { useEffect, useRef } from "react";
import { Animated, Platform, View } from "react-native";
import { useStyles } from "../styles/useStyles";

const KNOB_TRAVEL = 20;
const SLIDE_MS = 160;

/** The picture of a switch. The row around it takes the press and carries the state for screen readers. */
export function Toggle({ value }: { value: boolean }) {
  const styles = useStyles();
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(position, {
      toValue: value ? 1 : 0,
      duration: SLIDE_MS,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [value, position]);

  const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [0, KNOB_TRAVEL] });
  return (
    <View style={[styles.toggleTrack, value && styles.toggleTrackOn]}>
      <Animated.View style={[styles.toggleKnob, value && styles.toggleKnobOn, { transform: [{ translateX }] }]} />
    </View>
  );
}
