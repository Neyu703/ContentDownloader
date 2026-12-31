import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { dropdownButtonShape, dropdownButtonTextShape } from "../styles/dropdown";
import { withActiveTint, withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";
import { OverlayModal } from "./OverlayModal";

/** A field that names what is chosen and opens the list of options. */
export function Dropdown<T extends string>({
  options,
  value,
  onChange,
  scale = 1,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Size multiplier from the "form size" display preference. */
  scale?: number;
  label: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const chosenLabel = options.find((option) => option.value === value)?.label ?? "";
  const textShape = dropdownButtonTextShape(colors, scale);

  return (
    <>
      <Pressable
        style={withFeedback(styles, dropdownButtonShape(colors, scale))}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosenLabel}`}
        aria-expanded={open}
      >
        <Text style={[textShape, styles.dropdownLabel]}>{label}</Text>
        <Text style={[textShape, styles.dropdownValue]} numberOfLines={1}>
          {chosenLabel}
        </Text>
        <Icon name="chevron-down" size={16 * scale} color={colors.textMuted} />
      </Pressable>
      <OverlayModal visible={open} onClose={() => setOpen(false)} title={label}>
        <View accessibilityRole="menu">
          {options.map((option) => {
            const isChosen = option.value === value;
            return (
              <Pressable
                key={option.value}
                style={withActiveTint(styles.dropdownOption, styles.settingsRowActive)}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                accessibilityRole="menuitem"
                accessibilityLabel={option.label}
                aria-selected={isChosen}
              >
                <Text style={[styles.dropdownOptionText, isChosen && styles.dropdownOptionChosen]}>{option.label}</Text>
                {isChosen && <Icon name="checkmark" size={20} color={colors.accentText} />}
              </Pressable>
            );
          })}
        </View>
      </OverlayModal>
    </>
  );
}
