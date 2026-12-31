import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, ExternalLink, Notice } from "@neyu703/react-lib/native";
import { Reveal } from "../motion/Reveal";
import { useStyles } from "../styles/useStyles";

const SERVER_HELP_URL = "https://github.com/Neyu703/Reaper#use-it-in-the-browser";
const APK_URL = "https://github.com/Neyu703/Reaper/releases/latest";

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
      <Reveal isOpen={isUnreachable}>
        <View style={styles.foldedAbove}>
          <View style={styles.serverNotice}>
            <Notice tone="error">{translate("serverNotice.title")}</Notice>
            <Text style={styles.serverNoticeText}>{translate("serverNotice.body")}</Text>
            <View style={styles.serverNoticeActions}>
              <Button onClick={() => void check()} loading={isChecking}>
                {translate(isChecking ? "serverNotice.checking" : "serverNotice.checkAgain")}
              </Button>
              <ExternalLink href={SERVER_HELP_URL}>{translate("serverNotice.howTo")}</ExternalLink>
              <ExternalLink href={APK_URL}>{translate("serverNotice.apk")}</ExternalLink>
            </View>
          </View>
        </View>
      </Reveal>
    </View>
  );
}
