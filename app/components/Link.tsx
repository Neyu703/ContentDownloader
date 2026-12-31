import { Linking, Pressable, Text } from "react-native";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";

/** Underlined text that opens a page outside the app. */
export function Link({ label, url }: { label: string; url: string }) {
  const styles = useStyles();
  return (
    <Pressable style={withFeedback(styles, [styles.action, styles.actionPlain])} onPress={() => Linking.openURL(url)} accessibilityRole="link">
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}
