import { useEffect } from "react";
import { Linking, Platform, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { checkOncePerDay, skipVersion, useUpdateCheck } from "../lib/updateCheck";
import { useStyles } from "../styles/useStyles";
import { Button } from "./Button";

/** More would push the form off a small screen. */
const MAX_NOTES = 4;

/** Android: says that a new version is out. Browsers always load the current one from their server. */
export function UpdateNotice() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { isOn, release, isSkipped } = useUpdateCheck();

  useEffect(() => {
    if (Platform.OS === "android") void checkOncePerDay();
  }, []);

  if (!isOn || !release || isSkipped) return null;
  return (
    <View style={[styles.panel, styles.updateNotice]}>
      <Text style={styles.updateNoticeTitle} accessibilityRole="header">
        {translate("update.title", { version: release.version })}
      </Text>
      {release.notes.slice(0, MAX_NOTES).map((note) => (
        <Text key={note} style={styles.changelogLine} numberOfLines={2}>
          • {note}
        </Text>
      ))}
      <View style={styles.jobActions}>
        <Button kind="tinted" icon="download-outline" label={translate("update.download")} onPress={() => void Linking.openURL(release.url)} />
        <Button kind="plain" label={translate("update.skip")} onPress={() => void skipVersion(release.version)} />
      </View>
    </View>
  );
}
