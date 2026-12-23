import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";

const SERVER_HELP_URL = "https://github.com/Neyu703/ContentDownloader#use-it-in-the-browser";
const APK_URL = "https://github.com/Neyu703/ContentDownloader/releases/latest";

/** Tells the user to start the local server while it doesn't answer; renders no text otherwise. */
export function ServerNotice({ checkServer }: { checkServer: () => Promise<boolean> }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [isUnreachable, setIsUnreachable] = useState(false);
  const [isChecking, setIsChecking] = useState(true);

  const check = useCallback(async () => {
    setIsChecking(true);
    setIsUnreachable(!(await checkServer()));
    setIsChecking(false);
  }, [checkServer]);

  useEffect(() => {
    check();
  }, [check]);

  // The status region stays mounted so screen readers announce what appears in it.
  return (
    <View role="status" aria-live="polite">
      {isUnreachable && (
        <View style={styles.serverNotice}>
          <Text style={styles.serverNoticeTitle}>{translate("serverNotice.title")}</Text>
          <Text style={styles.serverNoticeText}>{translate("serverNotice.body")}</Text>
          <Pressable
            style={withFeedback(styles, [styles.button, isChecking && styles.buttonDisabled])}
            onPress={() => void check()}
            disabled={isChecking}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>
              {isChecking ? translate("serverNotice.checking") : translate("serverNotice.checkAgain")}
            </Text>
          </Pressable>
          <Pressable
            style={withFeedback(styles, styles.serverNoticeLink)}
            onPress={() => Linking.openURL(SERVER_HELP_URL)}
            accessibilityRole="link"
          >
            <Text style={styles.linkText}>{translate("serverNotice.howTo")}</Text>
          </Pressable>
          <Pressable
            style={withFeedback(styles, styles.serverNoticeLink)}
            onPress={() => Linking.openURL(APK_URL)}
            accessibilityRole="link"
          >
            <Text style={styles.linkText}>{translate("serverNotice.apk")}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
