import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Reveal } from "../motion/Reveal";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";
import { Link } from "./Link";
import { Notice } from "./Notice";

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
            <Notice kind="error" text={translate("serverNotice.title")} />
            <Text style={styles.serverNoticeText}>{translate("serverNotice.body")}</Text>
            <View style={styles.serverNoticeActions}>
              <Button
                kind="tinted"
                label={translate(isChecking ? "serverNotice.checking" : "serverNotice.checkAgain")}
                onPress={() => void check()}
                isBusy={isChecking}
              />
              <Link label={translate("serverNotice.howTo")} url={SERVER_HELP_URL} />
              <Link label={translate("serverNotice.apk")} url={APK_URL} />
            </View>
          </View>
        </View>
      </Reveal>
    </View>
  );
}
