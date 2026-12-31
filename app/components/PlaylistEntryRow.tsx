import { Image, Pressable, Text, View } from "react-native";
import type { PlaylistEntry } from "../downloader/types";
import { formatDuration, hasPositiveDuration } from "../lib/format";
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
  disabled = false,
}: {
  entry: PlaylistEntry;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      style={withFeedback(styles, styles.playlistEntryRow)}
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={displayTitle(entry.title)}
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
        <Text style={styles.playlistEntryTitle} numberOfLines={2}>
          {displayTitle(entry.title)}
        </Text>
        {hasPositiveDuration(entry.duration) && (
          <Text style={styles.previewMeta}>{formatDuration(entry.duration)}</Text>
        )}
      </View>
    </Pressable>
  );
}
