import { Button as LibraryButton, IconButton as LibraryIconButton } from "@neyu703/react-lib/native";
import type { StyleProp, ViewStyle } from "react-native";
import type { IconName } from "./Icon";

const VARIANTS = { primary: "primary", tinted: "secondary", plain: "plain" } as const;

/** The library's button under its former props, for Home and History until they use it directly. */
export function Button({
  label,
  onPress,
  kind = "primary",
  icon,
  disabled,
  isBusy,
  accessibilityLabel,
  scale,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: keyof typeof VARIANTS;
  icon?: IconName;
  disabled?: boolean;
  isBusy?: boolean;
  accessibilityLabel?: string;
  scale?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <LibraryButton
      variant={VARIANTS[kind]}
      icon={icon}
      onClick={onPress}
      disabled={disabled}
      loading={isBusy}
      scale={scale}
      style={style}
      aria-label={accessibilityLabel}
    >
      {label}
    </LibraryButton>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  color,
  isTinted,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  isTinted?: boolean;
}) {
  return <LibraryIconButton icon={icon} label={label} onClick={onPress} color={color} tinted={isTinted} />;
}
