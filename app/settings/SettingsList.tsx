import { Children, isValidElement, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon, type IconName } from "../components/Icon";
import { withActiveTint } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Toggle } from "./Toggle";

/** A titled block of rows on one shared surface, separated by hairlines. */
export function SettingsGroup({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.settingsGroup}>
      {title && (
        <Text style={styles.settingsGroupTitle} accessibilityRole="header">
          {title}
        </Text>
      )}
      <View style={styles.settingsGroupBody}>
        {rows.map((row, index) => (
          <View key={row.key}>
            {index > 0 && <View style={styles.settingsSeparator} />}
            {row}
          </View>
        ))}
      </View>
      {footer && <Text style={styles.settingsGroupFooter}>{footer}</Text>}
    </View>
  );
}

function IconTile({ icon, color }: { icon: IconName; color?: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.settingsIconTile, { backgroundColor: color }]}>
      <Icon name={icon} size={18} color="#ffffff" />
    </View>
  );
}

export interface SettingsRowProps {
  label: string;
  /** What is currently chosen, shown at the end of the row. */
  value?: string;
  icon?: IconName;
  /** Fill of the small tile behind the icon. */
  iconColor?: string;
  onPress?: () => void;
  disabled?: boolean;
  /** Marks the row whose page is open next to the list. */
  isCurrent?: boolean;
  /** "page" shows a chevron, "chosen" a tick; an action like "Reset" gets neither. */
  trailing?: "page" | "chosen";
  /** Set for rows that pick one of several values. */
  isRadio?: boolean;
}

export function SettingsRow({ label, value, icon, iconColor, onPress, disabled, isCurrent, trailing, isRadio }: SettingsRowProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const content = (
    <>
      {icon && <IconTile icon={icon} color={iconColor} />}
      <Text style={[styles.settingsRowLabel, onPress && !trailing && !isRadio && styles.settingsRowAction]}>{label}</Text>
      {value !== undefined && (
        <Text style={styles.settingsRowValue} numberOfLines={1}>
          {value}
        </Text>
      )}
      {trailing === "page" && <Icon name="chevron-forward" size={18} color={colors.textMuted} />}
      {trailing === "chosen" && <Icon name="checkmark" size={20} color={colors.accentText} />}
    </>
  );

  if (!onPress) return <View style={styles.settingsRow}>{content}</View>;
  return (
    <Pressable
      style={withActiveTint([styles.settingsRow, isCurrent && styles.settingsRowActive, disabled && styles.settingsRowDisabled], styles.settingsRowActive)}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={isRadio ? "radio" : "button"}
      // Spelled out, or the icon glyphs would be read as part of the name.
      accessibilityLabel={value ? `${label}, ${value}` : label}
      aria-checked={isRadio ? trailing === "chosen" : undefined}
      aria-current={isCurrent ? "page" : undefined}
    >
      {content}
    </Pressable>
  );
}

/** A row that switches something on or off; the whole row is the target. */
export function SettingsSwitchRow({
  label,
  value,
  onChange,
  icon,
  iconColor,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  icon?: IconName;
  iconColor?: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      style={withActiveTint(styles.settingsRow, styles.settingsRowActive)}
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      aria-checked={value}
    >
      {icon && <IconTile icon={icon} color={iconColor} />}
      <Text style={styles.settingsRowLabel}>{label}</Text>
      <Toggle value={value} />
    </Pressable>
  );
}
