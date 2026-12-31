import { Pressable, Text, View } from "react-native";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon, type IconName } from "./Icon";

export interface SelectionAction {
  icon: IconName;
  label: string;
  onPress: () => void;
}

/** What can be done with the selected rows, within reach of the thumb. */
export function SelectionBar({ actions, isLocked }: { actions: SelectionAction[]; isLocked: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.selectionBar} accessibilityRole="toolbar">
      {actions.map(({ icon, label, onPress }) => (
        <Pressable
          key={icon}
          style={withFeedback(styles, [styles.selectionAction, isLocked && styles.actionLocked])}
          onPress={onPress}
          disabled={isLocked}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <Icon name={icon} size={22} color={colors.accentText} />
          <Text style={styles.selectionActionText} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
