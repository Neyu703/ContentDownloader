import { View } from "react-native";
import { Pop } from "../motion/Pop";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";

/** The box of a row that can be ticked; the mark pops in. */
export function CheckMark({ checked }: { checked: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
      <Pop isActive={checked} startsStill>
        {checked && <Icon name="checkmark" size={18} color={colors.onAccent} />}
      </Pop>
    </View>
  );
}
