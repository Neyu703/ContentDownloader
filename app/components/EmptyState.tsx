import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon, type IconName } from "./Icon";

/** What a list shows instead of entries; `children` holds the next step. */
export function EmptyState({ icon, title, hint, children }: { icon: IconName; title: string; hint?: string; children?: ReactNode }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.emptyState}>
      <Icon name={icon} size={36} color={colors.textFaint} />
      <Text style={styles.emptyStateTitle} accessibilityLiveRegion="polite">
        {title}
      </Text>
      {hint && <Text style={styles.emptyStateHint}>{hint}</Text>}
      {children}
    </View>
  );
}
