import { Image, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "@neyu703/react-lib/native";
import { SIZE_SCALE_FACTORS } from "../display/displayPreferences";
import { useDisplayPreferences } from "../display/DisplayPreferencesContext";
import type { HistoryEntry } from "../lib/downloadHistory";
import { displayTitle } from "../lib/title";
import { Pop } from "../motion/Pop";
import { withFeedback } from "../styles/interactive";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";

export function HistoryEntryCard({
  entry,
  isSubmitting,
  isLocked,
  selection,
  onRedownload,
  onTogglePin,
  onRemove,
  onOpenActions,
  onSelect,
}: {
  entry: HistoryEntry;
  /** This entry's download is being started. */
  isSubmitting: boolean;
  /** Any download is being started, so no second one may be. */
  isLocked: boolean;
  /** Set while entries are being selected: the card is a checkbox then, without its own buttons. */
  selection?: "selected" | "unselected";
  onRedownload: () => void;
  onTogglePin: () => void;
  onRemove: () => void;
  onOpenActions: () => void;
  /** Turns this entry's selection on or off and starts selecting if need be. */
  onSelect: () => void;
}) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { colors } = useTheme();
  const { preferences } = useDisplayPreferences();
  const { t: translate, i18n } = useTranslation();
  const isPinned = Boolean(entry.pinned);
  const isSelected = selection === "selected";
  const title = displayTitle(entry.title) ?? entry.url;
  const details = [
    isPinned ? translate("history.pinned") : null,
    entry.uploader,
    new Date(entry.completedAt).toLocaleDateString(i18n.language),
    (entry.ext ?? "").toUpperCase(),
  ];
  const header = (
    <>
      {entry.thumbnail && <Image testID="history-thumbnail" source={{ uri: entry.thumbnail }} style={styles.jobThumbnail} />}
      <View style={styles.jobHeaderInfo}>
        <Text style={styles.jobTitle} numberOfLines={lines(2)}>
          {title}
        </Text>
        <Text style={styles.jobMeta}>{details.filter(Boolean).join(" · ")}</Text>
      </View>
    </>
  );

  if (selection) {
    return (
      <Pressable
        style={[styles.jobCard, styles.historySelectable, isSelected && styles.historySelected]}
        onPress={onSelect}
        accessibilityRole="checkbox"
        accessibilityLabel={title}
        aria-checked={isSelected}
      >
        <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
          <Pop isActive={isSelected} startsStill>
            {isSelected && <Icon name="checkmark" size={18} color={colors.onAccent} />}
          </Pop>
        </View>
        {header}
      </Pressable>
    );
  }

  return (
    <View style={styles.jobCard}>
      <Pressable
        style={withFeedback(styles, styles.jobHeader)}
        onPress={onOpenActions}
        onLongPress={onSelect}
        accessibilityRole="button"
        accessibilityLabel={translate("history.entryActionsAccessibilityLabel", { title })}
      >
        {header}
        <Icon name="ellipsis-horizontal" size={22} color={colors.textSecondary} />
      </Pressable>
      <View style={styles.jobActions}>
        <Button
          icon="refresh"
          aria-label={translate("history.reDownloadAccessibilityLabel", { title })}
          onClick={onRedownload}
          disabled={isLocked && !isSubmitting}
          loading={isSubmitting}
          scale={SIZE_SCALE_FACTORS[preferences.jobCardSize]}
        >
          {translate(isSubmitting ? "home.downloadButtonSubmitting" : "history.reDownloadButton")}
        </Button>
        <View style={styles.jobIconActions}>
          <Pop isActive={isPinned} startsStill>
            <IconButton
              icon={isPinned ? "star" : "star-outline"}
              color={isPinned ? colors.accentText : undefined}
              label={translate(isPinned ? "history.unpinAccessibilityLabel" : "history.pinAccessibilityLabel", { title })}
              onClick={onTogglePin}
            />
          </Pop>
          <IconButton icon="trash-outline" label={translate("history.removeAccessibilityLabel", { title })} onClick={onRemove} />
        </View>
      </View>
    </View>
  );
}
