import { Image, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import type { HistoryEntry } from "../lib/downloadHistory";
import { displayTitle } from "../lib/title";
import { Pop } from "../motion/Pop";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Button, IconButton } from "./Button";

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
  const { colors } = useTheme();
  const { preferences } = useDisplayPreferences();
  const { t: translate, i18n } = useTranslation();
  const isPinned = Boolean(entry.pinned);
  const title = displayTitle(entry.title) ?? entry.url;
  const details = [
    isPinned ? translate("history.pinned") : null,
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
          <Text style={styles.jobTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.jobMeta}>{details.filter(Boolean).join(" · ")}</Text>
        </View>
      </View>
      <View style={styles.jobActions}>
        <Button
          kind="tinted"
          icon="refresh"
          label={translate(isSubmitting ? "home.downloadButtonSubmitting" : "history.reDownloadButton")}
          accessibilityLabel={translate("history.reDownloadAccessibilityLabel", { title })}
          onPress={onRedownload}
          disabled={isLocked && !isSubmitting}
          isBusy={isSubmitting}
          scale={SIZE_SCALE_FACTORS[preferences.jobCardSize]}
        />
        <View style={styles.jobIconActions}>
          <Pop isActive={isPinned} startsStill>
            <IconButton
              icon={isPinned ? "star" : "star-outline"}
              color={isPinned ? colors.accentText : undefined}
              label={translate(isPinned ? "history.unpinAccessibilityLabel" : "history.pinAccessibilityLabel", { title })}
              onPress={onTogglePin}
            />
          </Pop>
          <IconButton icon="trash-outline" label={translate("history.removeAccessibilityLabel", { title })} onPress={onRemove} />
        </View>
      </View>
    </View>
  );
}
