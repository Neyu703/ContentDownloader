import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { ServerKeyResult } from "../downloader/types";
import { useStyles } from "../styles/useStyles";
import { Reveal } from "../motion/Reveal";

/** Web only: where the key for a server with SERVER_KEY is entered. It stays in this browser. */
export function ServerKeyModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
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
    <Sheet open={visible} onClose={onClose} title={translate("serverKey.title")}>
      <Text style={styles.cookieImportStep}>{translate("serverKey.body")}</Text>
      <Field>
        {(input) => (
          <TextInput
            {...input}
            value={key}
            onChangeText={setKey}
            onSubmitEditing={() => {
              if (!isSaveDisabled) void save(key.trim());
            }}
            placeholder={translate("serverKey.placeholder")}
            accessibilityLabel={translate("serverKey.placeholder")}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
        )}
      </Field>
      <Notice tone="info">{translate(hasSavedKey ? "serverKey.saved" : "serverKey.none")}</Notice>
      <View aria-live="polite">
        <Reveal isOpen={result !== null}>
          {result && <Notice tone={result === "accepted" ? "ok" : "error"}>{translate(`serverKey.${result}`)}</Notice>}
        </Reveal>
      </View>
      <Button variant="primary" onClick={() => void save(key.trim())} disabled={isSaveDisabled} loading={isSaving}>
        {translate("serverKey.save")}
      </Button>
      {hasSavedKey && (
        <Button variant="plain" onClick={() => void save("")} disabled={isSaving}>
          {translate("serverKey.remove")}
        </Button>
      )}
    </Sheet>
  );
}
