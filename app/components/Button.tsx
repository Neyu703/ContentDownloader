import { ActivityIndicator, Pressable, Text, type StyleProp, type ViewStyle } from "react-native";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon, type IconName } from "./Icon";

/** "primary" for the one main action, "tinted" for others, "plain" for text-only ones. */
type ButtonKind = "primary" | "tinted" | "plain";

export function Button({
  label,
  onPress,
  kind = "primary",
  icon,
  disabled = false,
  isBusy = false,
  accessibilityLabel,
  scale = 1,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  /** Locks the button and shows a spinner in the icon's place. */
  isBusy?: boolean;
  accessibilityLabel?: string;
  scale?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const isLocked = disabled || isBusy;
  const color = kind === "primary" ? colors.onAccent : colors.accentText;
  const shape = { primary: styles.actionPrimary, tinted: styles.actionTinted, plain: styles.actionPlain }[kind];
  const lockedShape = kind === "primary" ? styles.buttonDisabled : styles.actionLocked;
  return (
    <Pressable
      style={withFeedback(styles, [
        styles.action,
        shape,
        scale !== 1 && { minHeight: 44 * scale, paddingHorizontal: 16 * scale },
        isLocked && lockedShape,
        style,
      ])}
      onPress={onPress}
      disabled={isLocked}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      aria-busy={isBusy}
    >
      {isBusy ? <ActivityIndicator size={18 * scale} color={color} /> : icon && <Icon name={icon} size={18 * scale} color={color} />}
      <Text style={[styles.actionText, { color, fontSize: 15 * scale }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A round 44 px target with only an icon; `label` names it for screen readers and as a tooltip. */
export function IconButton({
  icon,
  label,
  onPress,
  color,
  isTinted = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  isTinted?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      style={withFeedback(styles, [styles.iconButton, isTinted && styles.actionTinted])}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name={icon} size={22} color={color ?? (isTinted ? colors.accentText : colors.textSecondary)} />
    </Pressable>
  );
}
