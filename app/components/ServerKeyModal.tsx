import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import type { ServerKeyResult } from "../downloader/types";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Reveal } from "../motion/Reveal";
import { Button } from "./Button";
import { Field } from "./Field";
import { Notice } from "./Notice";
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
    <OverlayModal visible={visible} onClose={onClose} title={translate("serverKey.title")}>
      <Text style={styles.cookieImportStep}>{translate("serverKey.body")}</Text>
      <Field>
        {(focusProps) => (
          <TextInput
            {...focusProps}
            style={styles.fieldInput}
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
        )}
      </Field>
      <Notice kind="info" text={translate(hasSavedKey ? "serverKey.saved" : "serverKey.none")} />
      <View aria-live="polite">
        <Reveal isOpen={result !== null}>
          {result && <Notice kind={result === "accepted" ? "success" : "error"} text={translate(`serverKey.${result}`)} />}
        </Reveal>
      </View>
      <Button label={translate("serverKey.save")} onPress={() => void save(key.trim())} disabled={isSaveDisabled} isBusy={isSaving} />
      {hasSavedKey && <Button kind="plain" label={translate("serverKey.remove")} onPress={() => void save("")} disabled={isSaving} />}
    </OverlayModal>
  );
}
