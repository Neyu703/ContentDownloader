import { Image, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { PlaylistEntry } from "../downloader/types";
import { formatDuration, hasPositiveDuration } from "../lib/format";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import { displayTitle } from "../lib/title";
import { Pop } from "../motion/Pop";
import { withFeedback } from "../styles/interactive";
import { useTheme } from "../theme/ThemeContext";
import { Icon } from "./Icon";

export function PlaylistEntryRow({
  entry,
  checked,
  onToggle,
  isKnown = false,
  disabled = false,
}: {
  entry: PlaylistEntry;
  checked: boolean;
  onToggle: () => void;
  /** Was downloaded before. */
  isKnown?: boolean;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const lines = useLineLimit();
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const details = [
    hasPositiveDuration(entry.duration) ? formatDuration(entry.duration) : null,
    isKnown ? translate("playlist.known") : null,
  ].filter(Boolean);
  return (
    <Pressable
      style={withFeedback(styles, styles.playlistEntryRow)}
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={isKnown ? `${displayTitle(entry.title)}, ${translate("playlist.known")}` : displayTitle(entry.title)}
      aria-checked={checked}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        <Pop isActive={checked} startsStill>
          {checked && <Icon name="checkmark" size={18} color={colors.onAccent} />}
        </Pop>
      </View>
      {entry.thumbnail && (
        <Image testID="playlist-entry-thumbnail" source={{ uri: entry.thumbnail }} style={styles.playlistEntryThumbnail} />
      )}
      <View style={styles.playlistEntryInfo}>
        <Text style={styles.playlistEntryTitle} numberOfLines={lines(2)}>
          {displayTitle(entry.title)}
        </Text>
        {details.length > 0 && <Text style={styles.previewMeta}>{details.join(" · ")}</Text>}
      </View>
    </Pressable>
  );
}
