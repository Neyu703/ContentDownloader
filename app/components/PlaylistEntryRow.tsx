import { Image, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { withFeedback } from "@neyu703/react-lib/native";
import type { PlaylistEntry } from "../downloader/types";
import { formatDuration, hasPositiveDuration } from "../lib/format";
import { useLineLimit } from "../hooks/useLineLimit";
import { useStyles } from "../styles/useStyles";
import { displayTitle } from "../lib/title";
import { CheckMark } from "./CheckMark";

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
  const { t: translate } = useTranslation();
  const details = [
    hasPositiveDuration(entry.duration) ? formatDuration(entry.duration) : null,
    isKnown ? translate("playlist.known") : null,
  ].filter(Boolean);
  return (
    <Pressable
      style={withFeedback(styles.playlistEntryRow)}
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={isKnown ? `${displayTitle(entry.title)}, ${translate("playlist.known")}` : displayTitle(entry.title)}
      aria-checked={checked}
    >
      <CheckMark checked={checked} />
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
