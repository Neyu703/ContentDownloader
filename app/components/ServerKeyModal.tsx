import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { ServerKeyResult } from "../downloader/types";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { OverlayModal } from "./OverlayModal";

/** Web only: where the key for a server with SERVER_KEY is entered. It stays in this browser. */
export function ServerKeyModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const [key, setKey] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [result, setResult] = useState<ServerKeyResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setKey("");
    setResult(null);
    downloader.getServerKey?.().then((saved) => setHasSavedKey(saved !== ""));
  }, [visible]);

  async function save(next: string) {
    setIsSaving(true);
    setResult(null);
    const answer = await downloader.setServerKey!(next);
    setHasSavedKey(next !== "");
    setKey("");
    // After removing the key there is nothing to report on it.
    setResult(next === "" ? null : answer);
    setIsSaving(false);
  }

  const isSaveDisabled = isSaving || key.trim() === "";

  return (
    <OverlayModal visible={visible} onClose={onClose}>
      <Pressable style={styles.cookieImportModal} onPress={() => {}} accessibilityRole="none">
        <Text style={styles.cookieImportTitle}>{translate("serverKey.title")}</Text>
        <Text style={styles.cookieImportStep}>{translate("serverKey.body")}</Text>
        <View style={styles.urlRow}>
          <TextInput
            style={styles.urlInput}
            value={key}
            onChangeText={setKey}
            onSubmitEditing={() => {
              if (!isSaveDisabled) void save(key.trim());
            }}
            placeholder={translate("serverKey.placeholder")}
            placeholderTextColor={colors.textFaint}
            accessibilityLabel={translate("serverKey.placeholder")}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
        <Text style={styles.searchMessage}>{translate(hasSavedKey ? "serverKey.saved" : "serverKey.none")}</Text>
        <View aria-live="polite">
          {result && (
            <Text style={result === "accepted" ? styles.cookieImportSuccessText : styles.errorText}>
              {translate(`serverKey.${result}`)}
            </Text>
          )}
        </View>
        <Pressable
          style={withFeedback(styles, [styles.button, isSaveDisabled && styles.buttonDisabled])}
          onPress={() => void save(key.trim())}
          disabled={isSaveDisabled}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{translate("serverKey.save")}</Text>
        </Pressable>
        {hasSavedKey && (
          <Pressable
            style={withFeedback(styles, [styles.linkButton, styles.linkFlushTop])}
            onPress={() => void save("")}
            disabled={isSaving}
            accessibilityRole="button"
          >
            <Text style={styles.linkText}>{translate("serverKey.remove")}</Text>
          </Pressable>
        )}
        <Pressable style={withFeedback(styles, [styles.linkButton, styles.linkFlushTop])} onPress={onClose} accessibilityRole="button">
          <Text style={styles.linkText}>{translate("serverKey.close")}</Text>
        </Pressable>
      </Pressable>
    </OverlayModal>
  );
}
