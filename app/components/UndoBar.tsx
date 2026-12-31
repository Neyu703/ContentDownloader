import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";

/** "3 entries removed · Undo", shown in place of a confirm dialog after a removal. */
export function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  return (
    <View style={styles.undoBar} aria-live="polite">
      <Text style={styles.undoBarText}>{text}</Text>
      <Button kind="plain" label={translate("history.undo")} onPress={onUndo} />
    </View>
  );
}
