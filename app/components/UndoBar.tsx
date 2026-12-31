import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useStyles } from "../styles/useStyles";
import { withFeedback } from "../styles/interactive";

/** "N entries removed · Undo", shown in place of a confirm dialog after a removal. */
export function UndoBar({ count, onUndo }: { count: number; onUndo: () => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  return (
    <View style={styles.undoBar} aria-live="polite">
      <Text style={styles.undoBarText}>{translate("history.removed", { count })}</Text>
      <Pressable style={withFeedback(styles, styles.undoBarButton)} onPress={onUndo} accessibilityRole="button">
        <Text style={styles.undoBarButtonText}>{translate("history.undo")}</Text>
      </Pressable>
    </View>
  );
}
