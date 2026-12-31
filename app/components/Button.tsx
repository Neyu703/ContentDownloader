import { Button as LibraryButton, IconButton as LibraryIconButton } from "@neyu703/react-lib/native";
import type { StyleProp, ViewStyle } from "react-native";
import type { IconName } from "./Icon";

/** The library's button under its former props, for the download form until it uses it directly. */
export function Button({
  label,
  onPress,
  icon,
  disabled,
  isBusy,
  scale,
  style,
}: {
  label: string;
  onPress: () => void;
  icon: IconName;
  disabled: boolean;
  isBusy: boolean;
  scale: number;
  style: StyleProp<ViewStyle>;
}) {
  return (
    <LibraryButton variant="primary" icon={icon} onClick={onPress} disabled={disabled} loading={isBusy} scale={scale} style={style}>
      {label}
    </LibraryButton>
  );
}

export function IconButton({ icon, label, onPress, isTinted }: { icon: IconName; label: string; onPress: () => void; isTinted?: boolean }) {
  return <LibraryIconButton icon={icon} label={label} onClick={onPress} tinted={isTinted} />;
}
