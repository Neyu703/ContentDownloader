import { Pressable, Text } from "react-native";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";

/** An active filter; pressing it takes it away. */
export function Chip({ label, removeLabel, onRemove }: { label: string; removeLabel: string; onRemove: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable style={withFeedback(styles, styles.chip)} onPress={onRemove} accessibilityRole="button" accessibilityLabel={removeLabel} hitSlop={6}>
      <Text style={styles.chipText} numberOfLines={1}>
        {label}
      </Text>
      <Icon name="close" size={16} color={colors.accentText} />
    </Pressable>
  );
}
