import { Text, View } from "react-native";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon, type IconName } from "./Icon";

const ICONS = { error: "alert-circle", success: "checkmark-circle", info: "information-circle" } as const satisfies Record<string, IconName>;

/** One line of feedback; the icon carries the colour, the text stays readable. */
export function Notice({ kind, text }: { kind: keyof typeof ICONS; text: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color = { error: colors.danger, success: colors.success, info: colors.textMuted }[kind];
  return (
    <View style={styles.notice}>
      <Icon name={ICONS[kind]} size={18} color={color} />
      <Text style={styles.noticeText} accessibilityRole={kind === "error" ? "alert" : undefined} accessibilityLiveRegion="polite">
        {text}
      </Text>
    </View>
  );
}
