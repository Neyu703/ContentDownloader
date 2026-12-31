import type { InputHTMLAttributes } from "react";
import { Text, View } from "react-native";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";

// Only ever imported (transitively, via registry.web.ts) into the web bundle, so a raw DOM
// <input type="range"> is safe here without a .web.tsx split or a native slider dependency.
export function SliderControl({
  testID,
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  testID: string;
  /** Names the slider for screen readers; the visible text above it is not tied to it. */
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const inputProps: InputHTMLAttributes<HTMLInputElement> & { testID?: string } = {
    testID,
    type: "range",
    "aria-label": label,
    min,
    max,
    step,
    value,
    onChange: (event) => onChange(Number(event.target.value)),
    style: { flex: 1, minWidth: 0, height: 28, accentColor: colors.accent },
  };
  return (
    <View style={styles.backgroundSettingsSliderRow}>
      <input {...inputProps} />
      <Text style={styles.backgroundSettingsSliderValue}>{value.toFixed(1)}</Text>
    </View>
  );
}
