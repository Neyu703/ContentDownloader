import { useEffect } from "react";
import { Linking, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@neyu703/react-lib/native";
import { checkOncePerDay, skipVersion, useUpdateCheck } from "../lib/updateCheck";
import { useUpdateDownload } from "../hooks/useUpdateDownload";
import { useStyles } from "../styles/useStyles";

/** More would push the form off a small screen. */
const MAX_NOTES = 4;

/** Says that a new version is out, where the user installs it: on Android and with the Windows setup. */
export function UpdateNotice() {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const { isOn, release, isSkipped } = useUpdateCheck();
  const download = useUpdateDownload();

  useEffect(() => {
    if (download) void checkOncePerDay();
  }, [download]);

  if (!download || !isOn || !release || isSkipped) return null;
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
          {translate(`update.download.${download}`)}
        </Button>
        <Button variant="plain" onClick={() => void skipVersion(release.version)}>
          {translate("update.skip")}
        </Button>
      </View>
    </View>
  );
}
