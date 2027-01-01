import { Platform, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";

const STEPS = [
  { icon: "link", textKey: Platform.select({ web: "firstSteps.linkWeb", default: "firstSteps.link" }) },
  { icon: "options-outline", textKey: "firstSteps.choose" },
  { icon: "download-outline", textKey: "firstSteps.save" },
] as const;

/** How it works, in place of the empty list until something was downloaded. */
export function FirstSteps() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  return (
    <View style={styles.firstSteps} role="list">
      {STEPS.map(({ icon, textKey }) => (
        <View key={textKey} style={styles.firstStep} role="listitem">
          <Ionicons name={icon} size={20} color={colors.accent} />
          <Text style={styles.firstStepText}>{translate(textKey)}</Text>
        </View>
      ))}
    </View>
  );
}
