import { useEffect, useState } from "react";
import { Text, TextInput } from "react-native";
import { useTranslation } from "react-i18next";
import { downloader } from "../downloader";
import { useServerAccess } from "../hooks/useServerAccess";
import { takeCodeFromAddress } from "../lib/addressCode";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Button } from "./Button";
import { Field } from "./Field";
import { Notice } from "./Notice";
import { OverlayModal } from "./OverlayModal";

/** Web only: asks for the code on a device in the home network that the server does not know yet. */
export function PairingSheet() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const access = useServerAccess();
  const [isOpen, setIsOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPairing, setIsPairing] = useState(false);

  async function pair(entered: string) {
    setIsPairing(true);
    setError(null);
    try {
      await downloader.pairDevice!(entered);
      setIsOpen(false);
    } catch (err) {
      setError((err as Error).message);
    }
    setIsPairing(false);
  }

  useEffect(() => {
    if (access === null) return;
    const scanned = takeCodeFromAddress();
    if (access !== "pairingRequired") return;
    setIsOpen(true);
    if (scanned) void pair(scanned);
  }, [access]);

  const isDisabled = isPairing || code.trim() === "";
  return (
    <OverlayModal visible={isOpen} onClose={() => setIsOpen(false)} title={translate("pairing.title")}>
      <Text style={styles.cookieImportStep}>{translate("pairing.body")}</Text>
      <Field>
        {(focusProps) => (
          <TextInput
            {...focusProps}
            style={[styles.fieldInput, styles.pairingInput]}
            value={code}
            onChangeText={setCode}
            onSubmitEditing={() => {
              if (!isDisabled) void pair(code);
            }}
            placeholder="ABCD-EFGH"
            placeholderTextColor={colors.textFaint}
            accessibilityLabel={translate("pairing.code")}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
          />
        )}
      </Field>
      {error && <Notice kind="error" text={error} />}
      <Button label={translate("pairing.connect")} onPress={() => void pair(code)} disabled={isDisabled} isBusy={isPairing} />
    </OverlayModal>
  );
}
