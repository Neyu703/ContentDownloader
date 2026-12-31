import { useEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { useReducedMotion } from "../motion/reducedMotion";
import { NATIVE_DRIVER } from "../motion/tokens";
import { useStyles } from "../styles/useStyles";

/** A little longer than the time between two reports, so the bar never stops in between. */
const FOLLOW_MS = 700;
const SWEEP_MS = 1300;
/** Share of the track that the moving piece covers while there is no percentage. */
const SWEEP_SHARE = 0.35;

/** A determinate bar for a known percentage, a sweeping piece for `null`. */
export function ProgressBar({ percent, label }: { percent: number | null; label: string }) {
  const styles = useStyles();
  const isReduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const filled = useRef(new Animated.Value(percent ?? 0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const isSweeping = percent === null && !isReduced;

  useEffect(() => {
    if (percent === null) return;
    Animated.timing(filled, {
      toValue: percent,
      duration: isReduced ? 0 : FOLLOW_MS,
      easing: Easing.linear,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [percent, isReduced, filled]);

  useEffect(() => {
    if (!isSweeping) return;
    sweep.setValue(0);
    const loop = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER })
    );
    loop.start();
    return () => loop.stop();
  }, [isSweeping, sweep]);

  // Moved rather than resized: that needs no layout, and the round end keeps its shape.
  const translateX =
    percent === null
      ? sweep.interpolate({ inputRange: [0, 1], outputRange: isReduced ? [0, 0] : [-width * SWEEP_SHARE, width] })
      : filled.interpolate({ inputRange: [0, 100], outputRange: [-width, 0] });
  return (
    <View
      style={styles.progressTrack}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent === null ? undefined : Math.round(percent)}
    >
      {width > 0 && (
        <Animated.View
          testID="progress-fill"
          style={[styles.progressFill, { width: percent === null ? width * SWEEP_SHARE : width, transform: [{ translateX }] }]}
        />
      )}
    </View>
  );
}
