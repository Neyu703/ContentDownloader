import { useEffect } from "react";
import { Linking, Platform, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@neyu703/react-lib/native";
import { checkOncePerDay, skipVersion, useUpdateCheck } from "../lib/updateCheck";
import { useStyles } from "../styles/useStyles";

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
        <Button icon="download-outline" onClick={() => void Linking.openURL(release.url)}>
          {translate("update.download")}
        </Button>
        <Button variant="plain" onClick={() => void skipVersion(release.version)}>
          {translate("update.skip")}
        </Button>
      </View>
    </View>
  );
}
