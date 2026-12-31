import { Pressable, Text, View } from "react-native";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";

/** Two to four short options side by side, one of them always chosen. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** Names the group for screen readers. */
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const isChosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={withFeedback(styles, [styles.segment, isChosen && styles.segmentChosen])}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            aria-checked={isChosen}
          >
            <Text style={[styles.segmentText, isChosen && styles.segmentTextChosen]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
