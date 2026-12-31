import { Image, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { HistoryEntry } from "../lib/downloadHistory";
import { displayTitle } from "../lib/title";
import { withFeedback } from "../styles/interactive";
import { useStyles } from "../styles/useStyles";

export function HistoryEntryCard({
  entry,
  isSubmitting,
  isLocked,
  onRedownload,
  onTogglePin,
  onRemove,
}: {
  entry: HistoryEntry;
  /** This entry's download is being started. */
  isSubmitting: boolean;
  /** Any download is being started, so no second one may be. */
  isLocked: boolean;
  onRedownload: () => void;
  onTogglePin: () => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const { t: translate, i18n } = useTranslation();
  const title = displayTitle(entry.title) ?? entry.url;
  const details = [
    entry.pinned ? translate("history.pinned") : null,
    entry.uploader,
    new Date(entry.completedAt).toLocaleDateString(i18n.language),
    (entry.ext ?? "").toUpperCase(),
  ];

  return (
    <View style={styles.jobCard}>
      <View style={styles.jobHeader}>
        {entry.thumbnail && (
          <Image testID="history-thumbnail" source={{ uri: entry.thumbnail }} style={styles.jobThumbnail} />
        )}
        <View style={styles.jobHeaderInfo}>
          <Text style={styles.jobTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.jobDuration}>{details.filter(Boolean).join(" · ")}</Text>
        </View>
      </View>
      <View style={styles.jobActions}>
        <Pressable
          style={withFeedback(styles, [styles.downloadButton, isLocked && styles.buttonDisabled])}
          onPress={onRedownload}
          disabled={isLocked}
          accessibilityRole="button"
          accessibilityLabel={translate("history.reDownloadAccessibilityLabel", { title })}
        >
          <Text style={styles.downloadButtonText}>
            {isSubmitting ? translate("home.downloadButtonSubmitting") : translate("history.reDownloadButton")}
          </Text>
        </Pressable>
        <Pressable
          style={withFeedback(styles, styles.jobSecondaryButton)}
          onPress={onTogglePin}
          accessibilityRole="button"
          accessibilityLabel={translate(entry.pinned ? "history.unpinAccessibilityLabel" : "history.pinAccessibilityLabel", { title })}
        >
          <Text style={styles.jobSecondaryButtonText}>
            {translate(entry.pinned ? "history.unpinButton" : "history.pinButton")}
          </Text>
        </Pressable>
        <Pressable
          style={withFeedback(styles, styles.jobSecondaryButton)}
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={translate("history.removeAccessibilityLabel", { title })}
        >
          <Text style={styles.jobSecondaryButtonText}>{translate("history.removeButton")}</Text>
        </Pressable>
      </View>
    </View>
  );
}
