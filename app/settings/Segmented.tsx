import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { useReducedMotion } from "../motion/reducedMotion";
import { EASE_IN_OUT, NATIVE_DRIVER, OPEN_MS } from "../motion/tokens";
import { useStyles } from "../styles/useStyles";

/** Matches the padding of `segmented`. */
const FRAME = 3;

/** Two to four short options side by side, one of them always chosen; the marker slides to it. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  scale = 1,
}: {
  /** Names the group for screen readers. */
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  scale?: number;
}) {
  const styles = useStyles();
  const isReduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const chosenIndex = options.findIndex((option) => option.value === value);
  const position = useRef(new Animated.Value(chosenIndex)).current;
  const segmentWidth = Math.max(0, width - FRAME * 2) / options.length;

  useEffect(() => {
    Animated.timing(position, {
      toValue: chosenIndex,
      duration: isReduced ? 0 : OPEN_MS,
      easing: EASE_IN_OUT,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [chosenIndex, isReduced, position]);

  return (
    <View
      style={styles.segmented}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {segmentWidth > 0 && (
        <Animated.View
          testID="segment-marker"
          style={[styles.segmentMarker, { width: segmentWidth, transform: [{ translateX: Animated.multiply(position, segmentWidth) }] }]}
        />
      )}
      {options.map((option) => {
        const isChosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={[styles.segment, scale !== 1 && { minHeight: 40 * scale }]}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            aria-checked={isChosen}
          >
            <Text style={[styles.segmentText, isChosen && styles.segmentTextChosen, scale !== 1 && { fontSize: 14 * scale }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
